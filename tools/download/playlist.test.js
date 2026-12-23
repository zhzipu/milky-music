// Run with node tools/download/playlist.test.js
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { EventEmitter } = require('node:events')

const events = new EventEmitter()
const state = { tasks: [] }
const files = new Set(['/songs/one.m4a', '/songs/two.flac'])
let reads = 0
let songs, cleanup, onAppState
const mocks = {
  './state': { default: state },
  react: {
    useState: initial => [initial, value => { songs = value }],
    useEffect: effect => { cleanup = effect() },
  },
  'react-native': { AppState: {
    addEventListener(_, fn) { onAppState = fn; return { remove() { onAppState = null } } },
  } },
  '@/utils/fs': {
    extname: name => name.split('.').pop(),
    existsFile: async file => { reads++; return files.has(file) },
  },
  '@/config/constant': { storageDataPrefix: {} },
}
function load(file) {
  const source = fs.readFileSync(path.join(__dirname, '../../src', file + '.ts'), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  })
  const exports = {}
  new Function('exports', 'require', 'global', outputText)(exports, key => mocks[key] ?? {}, { app_event: events })
  return exports
}
mocks['./fs'] = mocks['@/utils/fs']
mocks['@/utils/music'] = load('utils/music')
mocks['./playlist'] = mocks['@/store/download/playlist'] = load('store/download/playlist')
const { normalizeDownloadTasks, normalizeRemoteSyncedDownloadTasks } = load('utils/data/download')
const { useDownloadedSongs } = load('store/download/hook')
const tick = () => new Promise(resolve => setImmediate(resolve))
function task(id, filePath, status = 'completed') {
  return { id, filePath, status, musicInfo: { source: 'tx', name: id, singer: 'Singer', interval: '3:00', meta: { albumName: 'Album' } } }
}
async function test() {
  const one = task('one', '/songs/one.m4a')
  const two = task('two', '/songs/two.flac', 'downloading')
  const oldUpload = { ...one, target: 'remote' }
  assert.equal(normalizeRemoteSyncedDownloadTasks([oldUpload]).length, 0)
  state.tasks = [...normalizeDownloadTasks([
    { ...one, target: 'local' }, task('duplicate', one.filePath),
    { ...task('synced', two.filePath), isRemoteSynced: true }, oldUpload,
    task('missing', '/deleted'), task('failed', two.filePath, 'error'),
  ]), two]
  useDownloadedSongs()
  await tick()
  assert.deepEqual(songs.map(s => s.name), ['one'])
  assert.equal(songs[0].source, 'local')
  assert.equal(songs[0].meta.ext, 'm4a')
  assert.equal(await mocks['@/utils/music'].getLocalFilePath(songs[0]), one.filePath)
  assert.equal(one.musicInfo.source, 'tx')
  const count = reads
  const change = () => events.emit('download_list_changed')
  change()
  await tick()
  assert.equal(reads, count, 'progress alone should not rescan files')
  two.status = 'completed'
  change()
  await tick()
  assert.equal(songs.length, 2)
  files.delete(one.filePath)
  onAppState('active')
  await tick()
  assert.deepEqual(songs.map(s => s.name), ['two'])
  state.tasks = []
  change()
  await tick()
  assert.deepEqual(songs, [])
  cleanup()
  assert.equal(events.listenerCount('download_list_changed'), 0)
  assert.equal(onAppState, null)
  console.log('PASS: downloaded playlist, local playback paths, legacy tasks, file changes and cleanup')
}
test().catch(error => { console.error(error); process.exitCode = 1 })
