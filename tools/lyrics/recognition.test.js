// Run with node tools/lyrics/recognition.test.js. No network or device required.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const root = path.resolve(__dirname, '../../src')
const player = { isPlay: false }
let position = 0
let transcript
let active
let positionReads = 0
const disk = new Map()
let onWrite
const mocks = {
  '@/store/player/state': player,
  '@/store/setting/state': { setting: { 'common.asrApiKey': 'fixture' } },
  '@/plugins/player': { getPosition: async () => { positionReads++; return position } },
  '@/core/desktopLyric': { setDesktopLyric: async () => {}, playDesktopLyric() {} },
  '@/plugins/storage': {
    getData: async key => disk.has(key) ? JSON.parse(disk.get(key)) : null,
    saveData: async (key, value) => {
      disk.set(key, JSON.stringify(value))
      onWrite?.()
    },
  },
  '@/utils/log': { log: console },
  '@/utils/fs': { temporaryDirectoryPath: '', stat: async () => ({ size: 1 }), readFile: async () => 'AA==' },
  '@/utils/tools': { toast() {} },
  './audio': { resolveAudio: async () => ({ path: 'fixture.mp3' }), releaseAudio: async () => {} },
  './index': { isConfigured: () => true, MAX_AUDIO_SECONDS: 300, transcribeByQwen: async () => transcript() },
  './translate': { isChineseLyric: () => true },
}
const cache = new Map()
function load(name, base = root) {
  if (name in mocks) return mocks[name]
  if (!/^[.@]/.test(name)) return require(name)
  const file = path.resolve(name.startsWith('@/') ? root : base, name.replace(/^@\//, '') + '.ts')
  if (cache.has(file)) return cache.get(file)
  const exports = {}
  cache.set(file, exports)
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText
  Function('exports', 'require', code)(exports, id => load(id, path.dirname(file)))
  return exports
}

// Simulate chunked SSE responses without making requests or sending real audio.
async function checkStream() {
  const { transcribeByQwen } = load('@/core/asr/qwen')
  const word = (text, start) => ({ text, begin_time: start, end_time: start + 1500 })
  const first = word('开始', 500)
  const early = word('旧的一句', 4100)
  const fixed = word('新的一句', 4100)
  const last = word('最后一句', 8400)
  async function stream(batches) {
    const saved = global.XMLHttpRequest
    global.XMLHttpRequest = class {
      status = 200
      responseText = ''
      open() {}
      setRequestHeader() {}
      send() {
        for (const [sentence_id, words] of batches.entries()) {
          const sentence = { sentence_id, words, text: words.map(w => w.text).join('') }
          const line = 'data: ' + JSON.stringify({ output: { sentence } }) + '\n'
          this.responseText += line.slice(0, 11)
          this.onprogress()
          this.responseText += line.slice(11)
          this.onprogress()
        }
        this.onload()
      }
    }
    try {
      const { segments } = await transcribeByQwen('fixture.mp3', { apiKey: 'test' })
      return segments.map(s => [s.text, s.t0])
    } finally {
      global.XMLHttpRequest = saved
    }
  }
  const expected = [['开始', 0.5], ['新的一句', 4.1], ['最后一句', 8.4]]
  assert.deepEqual(await stream([[first], [first, fixed], [first, fixed, last]]), expected)
  assert.deepEqual(await stream([[first], [first, early], [first, fixed, last]]), expected)
  assert.deepEqual(await stream([[first], [word('开始', 4100)], [last]]), [['开始', 0.5], ['开始', 4.1], ['最后一句', 8.4]])
}

async function main() {
  await checkStream()
  const { default: Parser } = await import('lrc-file-parser')
  mocks['lrc-file-parser'] = class extends Parser {
    constructor(options) {
      super({ ...options, onPlay(index, text) { active = { index, text }; options.onPlay(index, text) } })
    }
  }
  global.window = { requestAnimationFrame: setImmediate, cancelAnimationFrame: clearImmediate, clearTimeout }
  const plugin = load('@/plugins/lyric')
  const lyrics = load('@/core/lyric')
  const adjust = load('@/core/lyricAdjust')
  const asr = load('@/core/asr/autoAlign')
  const { formatTimestamp } = load('@/core/asr/align')
  global.app_event = { lyricUpdated: () => { void lyrics.setLyric() } }
  await lyrics.init()
  const words = ['相同的开场', '新的主歌第一句', '新的主歌第二句', '夜空出现星光', '远山依旧明亮', '回声穿过森林', '听到这段旋律', '还有最后一句']
  const old = words.map((line, i) => i === 1 || i === 2 ? '旧词' + i : line)
  const asLrc = texts => texts.map((text, i) => formatTimestamp(i * 4 + 0.5) + text).join('\n')
  const response = rows => ({ segments: rows.map((text, i) => ({
    t0: i * 4 + 0.5, t1: i * 4 + 3, text, tokens: [{ t: i * 4 + 0.5, s: text }],
  })) })
  const result = response(words)
  const open = async (id, text = old) => {
    player.musicInfo = { id, name: id, lrc: asLrc(text), tlrc: asLrc(text), rlrc: asLrc(text) }
    player.playMusicInfo = { musicInfo: { id, interval: '00:32', source: 'local' } }
    await lyrics.setLyric()
  }
  function recognize() {
    return new Promise(resolve => {
      const unsubscribe = asr.subscribeAlign(() => {
        const state = asr.getAlignState()
        if (!state.running) { unsubscribe(); resolve(state) }
      })
      asr.startAutoAlign()
    })
  }
  try {
    assert.equal(formatTimestamp(59.9999), '[01:00.000]')
    for (const [start, finish, playing] of [[0, 0, false], [18, 22, true], [22, 22, false], [31, 31, false]]) {
      const id = 'song-' + start
      position = start
      player.isPlay = playing
      await open(id)
      assert.deepEqual(plugin.getCurrentLines().map(row => row.text), old)
      transcript = () => { position = finish; return result }
      const state = await recognize()
      assert.equal(state.stage, 'done', state.error)
      assert.deepEqual(plugin.getCurrentLines().map(row => row.text), words)
      assert.deepEqual(plugin.getCurrentLines().map(row => row.time), words.map((_, i) => i * 4000 + 500))
      assert.equal(active.index, Math.floor(finish / 4))
      assert.equal(position, finish)
      assert.equal(player.isPlay, playing)
      const saved = adjust.resolveLyric(player.musicInfo)
      assert.equal(saved.lyric, asLrc(words))
      assert.equal(saved.tlrc, '')
      assert.equal(saved.rlrc, '')
      plugin.play(4700)
      plugin.pause()
      assert.equal(active.text, words[1])
    }
    player.isPlay = false
    await open('same', words)
    assert.equal((await recognize()).stage, 'done')
    assert.ok(adjust.resolveLyric(player.musicInfo).tlrc)
    await open('failure')
    transcript = () => ({ segments: [] })
    assert.equal((await recognize()).stage, 'error')
    assert.equal(adjust.resolveLyric(player.musicInfo).lyric, asLrc(old))
    await open('original')
    transcript = async () => { await open('next'); return result }
    assert.equal((await recognize()).stage, 'done')
    assert.equal(adjust.getLyricAdjust('original').lrc, asLrc(words))
    assert.equal(adjust.resolveLyric(player.musicInfo).lyric, asLrc(old))
    assert.deepEqual(plugin.getCurrentLines().map(row => row.text), old)
    assert.ok(positionReads)
    // Only the already-played verse changes. First/last line, count, timing and active row stay identical.
    position = 23
    await open('original')
    assert.deepEqual(plugin.getCurrentLines().map(row => row.text), words)
    const updated = [...words]
    updated[1] = '第二次识别的新主歌'
    updated[3] = '夜空浮现星光'
    transcript = () => response(updated)
    const written = new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('lyrics were not persisted')), 2000)
      onWrite = () => { clearTimeout(deadline); resolve() }
    })
    assert.equal((await recognize()).stage, 'done')
    assert.equal(active.index, 5)
    assert.deepEqual(plugin.getCurrentLines().map(row => row.text), updated)
    await written
    await open('next')
    await open('original')
    assert.deepEqual(plugin.getCurrentLines().map(row => row.text), updated)
    // Recreate every store and the actual parser; only serialized storage survives.
    cache.clear()
    const fresh = load('@/core/lyric')
    const parser = load('@/plugins/lyric')
    await fresh.init()
    await fresh.setLyric()
    assert.equal(active.index, 5)
    assert.deepEqual(parser.getCurrentLines().map(row => row.text), updated)
    position = 5
    await fresh.setLyric()
    assert.equal(active.text, updated[1])
    console.log('PASS full lyrics, timing, pause, backward seek, failure, track switch, re-recognition, cold reload')
  } finally {
    plugin.pause()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
