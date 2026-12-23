import { AppRegistry, DeviceEventEmitter, NativeModules, Platform } from 'react-native'
import { setNavActiveId } from '@/core/common'
import { setSearchText } from '@/core/search/search'
import { ensureRecordPermission } from './capture'
import { AFP_WINDOW_SECONDS } from './afp'
import { recognizeByNetease } from './engines/netease'
import { recognizeByKugou } from './engines/kugou'
import { matchShazamSegment, shazamTail } from './engines/shazam'
import { buildSearchKeyword } from './search'
import { bytesToInt16 } from './utils'
import { base64ToBytes, bytesToBase64 } from './vendor/base64'
import type { RecognitionResult, RecognitionEngine } from './types'

interface SongRow { title: string, artist: string, keyword: string, sources: string }
interface Hit { song: RecognitionResult, sources: Set<RecognitionEngine>, votes: number, rank: number }

interface PlaybackBridge {
  enable: () => Promise<boolean>
  disable: () => void
  isEnabled: () => Promise<boolean>
  fingerprint: (id: string, pcm: string) => Promise<string>
  results: (id: string, songs: SongRow[], done: boolean, confirmed: boolean) => void
  finish: (id: string, title: string, detail: string) => void
}

const bridge: PlaybackBridge | undefined = NativeModules.PlaybackRecognition
export const supportsPlayback = Platform.OS === 'android' && Number(Platform.Version) >= 29 && !!bridge
let registered = false
interface PlaybackSession {
  id: string
  controller: AbortController
  rounds: Set<number>
  hits: Map<string, Hit>
  pending: Set<Promise<void[]>>
  settle?: ReturnType<typeof setTimeout>
  failed: boolean
  audible: boolean
}
let active: PlaybackSession | undefined
let lastMatch: RecognitionResult | undefined

export const getPlaybackMatch = () => lastMatch
export const isPlaybackEnabled = async () => (await bridge?.isEnabled()) ?? false
export const disablePlayback = () => bridge?.disable()

export const openPlaybackMatch = (keyword: string) => {
  setSearchText(keyword)
  setNavActiveId('nav_search')
  global.app_event.triggerSearch(keyword)
}

const hasSound = (samples: Int16Array) => {
  let audible = 0
  for (const sample of samples) {
    if (Math.abs(sample) > 4 && ++audible >= 1600) return true
  }
  return false
}

interface Snapshot { id: string, pcm: string, round: number, last: boolean }

const names: Record<RecognitionEngine, string> = { netease: '网易云', kugou: '酷狗', shazam: 'Shazam' }
const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')')

const collect = (session: PlaybackSession, results: RecognitionResult[]) => {
  results.forEach((song, index) => {
    // Keep live versions and covers separate. Only each probe's first choice gets a vote.
    const key = song.artist && song.title !== '未知歌曲'
      ? JSON.stringify([normalize(song.title), normalize(song.artist)]) : song.providerTrackId
    let entry = session.hits.get(key)
    if (!entry) {
      entry = { song, sources: new Set(), votes: 0, rank: index }
      session.hits.set(key, entry)
    }
    entry.sources.add(song.engine)
    entry.rank = Math.min(entry.rank, index)
    if (index === 0) entry.votes++
  })
}

const ranked = (session: PlaybackSession) => Array.from(session.hits.values())
  .sort((a, b) => b.votes - a.votes || b.sources.size - a.sources.size || a.rank - b.rank)
  .slice(0, 8)

const cancel = (session?: PlaybackSession) => {
  if (!session) return
  clearTimeout(session.settle)
  session.controller.abort()
}

const publish = (session: PlaybackSession, done: boolean) => {
  if (!bridge || session.controller.signal.aborted) return
  const entries = ranked(session)
  if (!entries.length) return
  const confirmed = entries[0].votes >= 2
  if (done) {
    if (confirmed) lastMatch = entries[0].song
    cancel(session)
  }
  bridge.results(session.id, entries.map(({ song, sources }) => ({
    title: song.title,
    artist: song.artist,
    sources: Array.from(sources).map(engine => names[engine]).join(' · '),
    keyword: buildSearchKeyword(song),
  })), done, confirmed)
  // Give the other in-flight providers a short chance to add alternatives.
  if (!done && confirmed && session.rounds.has(1) && !session.settle) {
    session.settle = setTimeout(() => publish(session, true), 1200)
  }
}

const identify = async ({ id, pcm, round, last }: Snapshot) => {
  if (!bridge) return
  if (round === 0 && active?.id !== id) {
    cancel(active)
    active = {
      id, controller: new AbortController(), rounds: new Set(), hits: new Map(),
      pending: new Set(), failed: false, audible: false,
    }
  }
  const session = active
  if (!session || session.id !== id || session.rounds.has(round) || session.controller.signal.aborted) return
  session.rounds.add(round)
  const { pending, controller: { signal } } = session
  const probe = async (run: () => Promise<RecognitionResult[]>) => {
    try {
      const matches = await run()
      if (signal.aborted || !matches.length) return
      collect(session, matches)
      publish(session, false)
    } catch {
      session.failed = true
    }
  }
  const fingerprint = async (bytes: Uint8Array) => bridge.fingerprint(id, bytesToBase64(bytes))
  const shazam = async (clip: Int16Array) => {
    const song = await matchShazamSegment(clip, signal)
    return song ? [song] : []
  }
  const fail = (title: string, detail: string) => {
    if (signal.aborted) return
    cancel(session)
    bridge.finish(id, title, detail)
  }
  try {
    const samples = bytesToInt16(base64ToBytes(pcm))
    // At 10s use the latest six seconds for the fingerprint engines.
    const clip = last ? shazamTail(samples) : samples
    const tasks: Array<Promise<void>> = []
    if (hasSound(samples)) {
      session.audible = true
      tasks.push(probe(async () => recognizeByKugou(samples, { signal })))
      if (hasSound(clip)) {
        if (clip.length === AFP_WINDOW_SECONDS * 16000) {
          tasks.push(probe(async () => recognizeByNetease(clip, { signal, fingerprint })))
        }
        tasks.push(probe(async () => shazam(clip)).then(async () => {
          if (last && !signal.aborted && session.hits.size && ranked(session)[0].votes < 2) {
            await probe(async () => shazam(samples))
          }
        }))
      }
    }
    const batch = Promise.all(tasks)
    pending.add(batch)
    // If the first two engines agreed at 3s, allow the 6s AFP probe to finish too.
    if (round === 1 && session.hits.size) publish(session, false)
    await batch
    pending.delete(batch)
    if (last) await Promise.all(Array.from(pending))
    if (signal.aborted) return
    if (session.hits.size) {
      if (last || (session.rounds.has(1) && !pending.size && ranked(session)[0].votes >= 2)) publish(session, true)
    } else if (last) {
      if (!session.audible) fail('未采到系统声音', '请播放音乐，或检查应用是否允许内录')
      else if (session.failed) fail('未匹配到歌曲', '部分请求失败，请检查网络后重试')
      else fail('未匹配到歌曲', '换一段音乐，点按重试')
    }
  } catch {
    fail('识别请求失败', '检查网络后点按重试')
  }
}

export const enablePlayback = async () => {
  if (!supportsPlayback || !bridge) throw new Error('悬浮识曲需要 Android 10 或更高版本')
  await ensureRecordPermission(true)
  // Register once for the lifetime of this JS runtime, independent of the search screen's lifecycle.
  if (!registered) {
    AppRegistry.registerHeadlessTask('IdentifyPlayback', () => identify)
    DeviceEventEmitter.addListener('PlaybackRecognitionCancel', (id: string) => {
      if (active?.id === id) cancel(active)
    })
    DeviceEventEmitter.addListener('PlaybackRecognitionStopped', () => cancel(active))
    DeviceEventEmitter.addListener('PlaybackRecognitionSearch', (keyword: string) => {
      const picked = active && ranked(active).find(hit => buildSearchKeyword(hit.song) === keyword)
      if (picked) lastMatch = picked.song
      openPlaybackMatch(keyword)
    })
    registered = true
  }
  await bridge.enable()
}
