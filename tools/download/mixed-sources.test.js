// Run with node tools/download/mixed-sources.test.js. Uses the real queue and source routing with mocked SDKs and native I/O.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const tasks = []
const requests = []
const notices = []
const setting = { 'download.fileName': '歌名 - 歌手', 'player.playQuality': '128k' }
const mocks = {
  '@/store/setting/state': { default: { setting } },
  '@/store/user/state': { default: { wy_vip_type: 0 } },
  '@/store/download/state': { default: { tasks } },
  '@/store/download/action': { default: {
    addTask: task => tasks.push(task),
    updateTask: (id, fields) => Object.assign(tasks.find(task => task.id === id), fields),
  } },
  '@/utils/tools': {
    toMD5: id => id, toast: text => notices.push(text), requestStoragePermission: async () => true,
  },
  '@/utils': { filterFileName: name => name, toOldMusicInfo: song => song },
  '@/utils/data': { getMusicUrl: async () => null, saveMusicUrl: async () => {} },
  '@/utils/fs': { unlink: async () => {} },
  '@/core/bilibili/api': { getAudioStream: async bvid => ({ url: bvid }) },
  '@/core/bilibili/auth': { getBiliCookie: () => '' },
  'rn-fetch-blob': { default: {
    fs: {
      dirs: { CacheDir: '/cache', MusicDir: '/music' }, scanFile: async () => {},
      slice: async () => {}, exists: async () => false, mv: async () => {},
      readFile: async () => requests.at(-1).url === 'bili' ? [0, 0, 0, 24, 102, 116, 121, 112] : [],
    },
    config: ({ path }) => ({
      fetch(method, url, headers) {
        requests.push({ url, headers, path })
        const status = url === 'kg_error' ? 403 : 200
        const headersOut = { 'content-type': url === 'html' ? 'text/html' : 'audio/mpeg' }
        return Object.assign(Promise.resolve({ info: () => ({ status, headers: headersOut }) }), { progress() {} })
      },
    }),
  } },
}

function load(file) {
  const source = fs.readFileSync(path.join(__dirname, '../../src', file + '.ts'), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  })
  const exports = {}
  vm.runInNewContext(outputText, {
    exports, require: name => mocks[name] ?? {}, setTimeout: setImmediate,
    global: { lx: { apiInitPromise: [Promise.resolve(true)] } },
    console: { log() {}, warn() {}, error() {} },
  })
  return exports
}

const platforms = ['wy', 'kw', 'kg', 'tx', 'mg', 'git', 'bili']
const sdk = {}
for (const source of platforms.slice(0, -1)) {
  sdk[source] = { getMusicUrl: (song, type) => ({ promise: Promise.resolve({ url: song.id, type }) }) }
}
mocks['@/utils/musicSdk'] = { default: sdk }
mocks['./utils'] = mocks['@/core/music/utils'] = load('core/music/utils')
mocks['./online'] = load('core/music/online')
mocks['./bili'] = load('core/music/bili')
mocks['@/core/music'] = load('core/music/index')
for (const file of ['lrcTool', 'utils']) {
  const name = 'screens/Home/Views/Mylist/MusicList/download/' + file
  mocks['@/' + name] = load(name)
}
const { batchDownload, addTask } = load('core/download')

function song(source, id = source, quality = '320k') {
  return {
    source, id, name: '同名', singer: '歌手',
    meta: { _full: true, _qualitys: { [quality]: {} }, bvid: id, cid: 1 },
  }
}
async function drain() {
  for (let i = 0; i < 100; i++) {
    if (tasks.every(t => ['completed', 'error'].includes(t.status))) return
    await new Promise(resolve => setImmediate(resolve))
  }
  assert.fail('queue did not drain')
}

async function test() {
  await batchDownload([], '128k')
  await batchDownload([song('local')], '128k')
  assert.equal(tasks.length, 0)
  await batchDownload(platforms.map(source => song(source)), 'flac')
  await drain()
  assert.deepEqual(requests.map(r => r.url), platforms)
  assert.ok(tasks.every(t => t.status === 'completed'))
  assert.equal(new Set(requests.map(r => r.path)).size, platforms.length)
  assert.equal(tasks[1].quality, '320k')
  assert.match(requests[0].headers.Referer, /music\.163\.com/)
  assert.equal(requests[1].headers.Referer, undefined)
  assert.match(requests.at(-1).headers.Referer, /bilibili/)
  assert.match(tasks.at(-1).filePath, /\.m4a$/)
  assert.ok(!notices.some(text => /Cookie|网易云/.test(text)))

  setting['common.wy_cookie'] = 'configured'
  setting['download.writePicture'] = true
  setting['download.writeEmbedLyric'] = true
  mocks['@/core/music'].getPicPath = async () => ''
  mocks['@/core/music'].getLyricInfo = async () => ({ lyric: '' })
  await batchDownload([song('kg', 'kg_error'), song('git', 'git_file', 'flac')], '128k')
  await drain()
  assert.match(tasks.at(-2).errorMsg, /403/)
  assert.equal(tasks.at(-1).status, 'completed')
  assert.equal(tasks.at(-1).metadataStatus.cover, 'fail')
  assert.equal(tasks.at(-1).metadataStatus.lyric, 'fail')
  assert.match(tasks.at(-1).filePath, /\.flac$/)
  await batchDownload([song('local'), song('tx')], '320k')
  await drain()
  assert.equal(tasks.length, platforms.length + 2)
  addTask(song('mg', 'html'), '320k')
  await drain()
  assert.equal(tasks.at(-1).status, 'error')
  console.log('PASS: mixed sources, local downloads, quality, duplicate paths, failed requests and missing metadata')
}
test().catch(error => { console.error(error); process.exitCode = 1 })
