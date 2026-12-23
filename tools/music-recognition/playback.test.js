// Run with node tools/music-recognition/playback.test.js. Synthetic PCM only, no network.
const assert = require('node:assert/strict')
const ts = require('typescript')
const path = require('node:path')
const fs = require('node:fs')
const { EventEmitter } = require('node:events')

const events = new EventEmitter()
const responses = []
const candidates = []
const navigation = []
const requests = []
let task
let enabled = false
let permission = false
const native = {
  enable: async () => { enabled = true },
  disable: () => { enabled = false; events.emit('PlaybackRecognitionStopped') },
  isEnabled: async () => enabled,
  candidate: (...args) => candidates.push(args),
  results: (...args) => (args[2] ? responses : candidates).push(args),
  finish: (...args) => responses.push(args),
}
const rn = {
  DeviceEventEmitter: events,
  NativeModules: { PlaybackRecognition: native },
  Platform: { OS: 'android', Version: 34 },
  PermissionsAndroid: {
    PERMISSIONS: { RECORD_AUDIO: 'record' }, RESULTS: { GRANTED: 'ok' },
    check: async () => permission, request: async () => 'denied',
  },
  AppRegistry: {
    registerHeadlessTask(name, provider) {
      assert.equal(name, 'IdentifyPlayback')
      assert.equal(task, undefined)
      task = provider()
    },
  },
}
const dependencies = {
  'react-native': rn,
  '@/core/common': { setNavActiveId: id => navigation.push(id) },
  '@/core/search/search': { setSearchText: text => navigation.push(text) },
  '@/utils/nativeModules/audioRecorder': { startRecording() { assert.fail('unexpected microphone') } },
}
global.app_event = { triggerSearch: text => navigation.push(text) }
const modules = new Map()
function load(name, base = path.resolve(__dirname, '../../src/core/musicRecognition')) {
  if (name in dependencies) return dependencies[name]
  const file = path.resolve(base, name + '.ts')
  if (modules.has(file)) return modules.get(file)
  const exports = {}
  modules.set(file, exports)
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  }).outputText
  Function('exports', 'require', code)(exports, key => load(key, path.dirname(file)))
  return exports
}

async function main() {
  const api = load('./playback')
  await assert.rejects(api.enablePlayback, /录音/)
  assert.equal(enabled, false)
  permission = true
  await api.enablePlayback()
  assert.equal(await api.isPlaybackEnabled(), true)
  assert.equal(requests.length, 0)
  const buffer = Buffer.alloc(10 * 16000 * 2)
  const submit = (id, round) => task({
    id, round, last: round === 2, pcm: buffer.toString('base64', 0, [3, 6, 10][round] * 32000),
  })
  const allRounds = async id => {
    for (const round of [0, 1, 2]) await submit(id, round)
  }
  let state = 'match'
  let release
  let holdStarted
  const hold = new Promise(resolve => { holdStarted = resolve })
  const fingerprints = []
  native.fingerprint = async (id, data) => {
    fingerprints.push(Buffer.from(data, 'base64'))
    return 'local+/fingerprint'
  }
  global.fetch = async (url, options) => {
    const host = new URL(url).hostname
    const current = state
    requests.push({ host, url, body: options.body })
    if (current === 'offline') throw Error('offline')
    if (current === 'cancel') {
      return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(Error('cancel')))
        events.emit('PlaybackRecognitionCancel', 'cancel')
      })
    }
    let data
    if (host === 'gateway.kugou.com') {
      if (current === 'hold') await new Promise(resolve => { release = resolve; holdStarted() })
      if (current === 'partial') throw Error('offline')
      data = { status: 1, data: ['match', 'conflict', 'hold'].includes(current) ? [
        { songid: 1, songname: '晚风 (Live)', singername: '歌手' },
        { songid: 2, songname: '晚风', singername: '翻唱' },
      ] : [] }
    } else if (host === 'interface.music.163.com') {
      data = { code: 200, data: { result: ['match', 'partial', 'only'].includes(current) ? [
        { song: { id: 12, name: '晚风（Live）', artists: [{ name: '歌手' }] } },
      ] : [] } }
    } else {
      data = ['match', 'partial', 'solo', 'conflict', 'hold'].includes(current) ? {
        matches: [{}], track: { key: '4', title: '晚风 (Live)', subtitle: current === 'conflict' ? '另一个人' : '歌手' },
      } : {}
    }
    return { ok: true, json: async () => data }
  }
  await submit('quiet', 0)
  assert.equal(responses.length, 0)
  await submit('quiet', 1)
  await submit('quiet', 2)
  assert.match(responses.at(-1)[1], /未采到/)
  assert.equal(requests.length, 0)
  await submit('lateMusic', 0)
  for (let i = 0; i < buffer.length / 2; i++) {
    buffer.writeInt16LE(Math.round(Math.sin(i / 6) * 9000 + Math.sin(i * i / 200000) * 3000), i * 2)
  }
  state = 'solo'
  await submit('lateMusic', 1)
  assert.equal(responses.length, 1)
  await submit('lateMusic', 2)
  assert.equal(responses.at(-1)[0], 'lateMusic')
  assert.equal(responses.at(-1)[1][0].title, '晚风 (Live)')
  assert.notDeepEqual(fingerprints[0], fingerprints[1])
  const count = requests.length
  state = 'match'
  await submit('match', 0)
  assert.equal(candidates.at(-1)[0], 'match')
  assert.equal(candidates.at(-1)[1].length, 2)
  assert.deepEqual(requests.slice(count).map(req => req.host).sort(), ['amp.shazam.com', 'gateway.kugou.com'])
  await submit('match', 0)
  assert.equal(responses.length, 2)
  await submit('match', 1)
  await submit('match', 2)
  assert.equal(requests.length - count, 5)
  assert.deepEqual(requests.slice(count + 2).map(req => req.host).sort(),
    ['amp.shazam.com', 'gateway.kugou.com', 'interface.music.163.com'])
  const [id, rows, done, confirmed] = responses.at(-1)
  assert.equal(id, 'match')
  assert.ok(done && confirmed)
  assert.equal(rows.length, 2)
  assert.deepEqual(rows[0].sources.split(' · ').sort(), ['Shazam', '网易云', '酷狗'].sort())
  assert.equal(rows[0].keyword, '晚风 歌手')
  assert.equal(api.getPlaybackMatch().artist, '歌手')
  events.emit('PlaybackRecognitionSearch', rows[1].keyword)
  assert.deepEqual(navigation, ['晚风 翻唱', 'nav_search', '晚风 翻唱'])
  assert.equal(api.getPlaybackMatch().artist, '翻唱')
  for (state of ['miss', 'offline', 'cancel']) await allRounds(state)
  assert.deepEqual(responses.map(row => row[0]), ['quiet', 'lateMusic', 'match', 'miss', 'offline'])
  assert.match(responses.at(-2)[1], /未匹配/)
  assert.match(responses.at(-1)[2], /失败/)
  state = 'conflict'
  await submit('conflict', 0)
  state = 'miss'
  await submit('conflict', 1)
  await submit('conflict', 2)
  assert.equal(responses.at(-1)[3], false)
  assert.equal(responses.at(-1)[1].length, 3)
  assert.equal(JSON.parse(requests.at(-1).body).signature.samplems, 10000)
  state = 'partial'
  await allRounds('partial')
  assert.ok(responses.at(-1)[3])
  assert.match(responses.at(-1)[1][0].sources, /网易云/)
  state = 'only'
  await allRounds('only')
  assert.equal(responses.at(-1)[1][0].sources, '网易云')
  assert.ok(responses.at(-1)[3])
  state = 'hold'
  const early = submit('held', 0)
  await hold
  state = 'match'
  await submit('held', 1)
  assert.equal(candidates.at(-1)[0], 'held')
  release()
  await early
  assert.equal(responses.at(-1)[0], 'held')
  assert.equal(responses.filter(row => row[0] === 'held').length, 1)
  for (const { host, url, body } of requests) {
    if (host === 'gateway.kugou.com') {
      assert.ok(body instanceof Uint8Array)
      assert.ok([48000, 96000, 160000].includes(body.byteLength))
    } else if (host === 'interface.music.163.com') {
      assert.equal(new URL(url).searchParams.get('rawdata'), 'local+/fingerprint')
      assert.equal(body, undefined)
    } else {
      assert.equal(host, 'amp.shazam.com')
      assert.match(JSON.parse(body).signature.uri, /^data:audio\/vnd\.shazam\.sig;base64,/)
    }
  }
  assert.ok(fingerprints.every(data => data.length === 96000))
  api.disablePlayback()
  assert.equal(await api.isPlaybackEnabled(), false)
  await api.enablePlayback()
  assert.equal(events.listenerCount('PlaybackRecognitionSearch'), 1)
  console.log('PASS staged parallel providers, candidate updates, merge, search, late replies, partial failures, cancellation, silence and payload formats')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
