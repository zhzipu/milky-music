/**
 * 「自动识别」：长按歌词 → 云端 Qwen-Audio-3.1-ASR-Flash 听一遍整首歌 → 生成整首歌词和时间轴。
 *
 * 任务做成模块级单例而不是组件内的状态，是因为一次识别要下载音频 + 上传识别，
 * 用户很可能中途关掉面板去干别的：关面板不取消任务，完成时直接落盘 + toast。
 * 再打开面板看到的是实时状态，而不是又从头开始。
 *
 * 仅当整首文字一致时沿用参考歌词的分行和译文，避免旧歌词混进识别结果。
 */
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { temporaryDirectoryPath } from '@/utils/fs'
import {
  getLyricAdjust,
  resolveLyric,
  setLyricOffset,
  setLyricOverride,
  setLyricSpeed,
} from '@/core/lyricAdjust'
import { toast } from '@/utils/tools'
import { log } from '@/utils/log'
import { setLyric as rebuildPlayerLyric } from '@/core/lyric'
import { getCurrentLines } from '@/plugins/lyric'
import { isConfigured, MAX_AUDIO_SECONDS, transcribeByQwen, type AsrResult } from './index'
import { alignByWordAxis, alignLyric, isRefUsable, norm, parseRefLyric, retimeAuxLyric, type AlignReport } from './align'
import { hasTranslateKey, isChineseLyric, translateLyricToChinese } from './translate'
import { releaseAudio, resolveAudio, type AudioSource } from './audio'

export type AlignStage = 'idle' | 'audio' | 'recognize' | 'align' | 'done' | 'error'

/** 写进歌词覆盖记录的来源标记：重新识别时靠它认出「这是我自己的产物」 */
export const AUTO_PROVIDER = '自动识别'

export interface AlignState {
  stage: AlignStage
  /** 当前阶段的进度 0~1；null 表示估不出来（转写阶段就是这样） */
  ratio: number | null
  /** 附加说明：下载百分比 / 已识别秒数 */
  detail: string
  /** 完成后的结果摘要 */
  summary: string
  /** 失败原因 */
  error: string
  /** 有任务在跑（面板关掉也还是 true） */
  running: boolean
  /** 这次结果属于哪首歌：切歌后再打开面板要能重新开始，而不是显示上一首的结果 */
  musicId: string
}

const INITIAL: AlignState = {
  stage: 'idle',
  ratio: null,
  detail: '',
  summary: '',
  error: '',
  running: false,
  musicId: '',
}

let state: AlignState = INITIAL
const listeners = new Set<() => void>()

const emit = (patch: Partial<AlignState>) => {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

export const getAlignState = () => state

export const subscribeAlign = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const resetAlign = () => emit({ ...INITIAL })

export interface RecognizedLyricInfo {
  /** 识别出的歌词句数，0 表示这首歌还没识别过 */
  lines: number
  /** 歌词本身是不是中文（是就不用翻译） */
  chinese: boolean
  /** 是否已经有译文（识别时顺手翻的，或后来补翻的） */
  translated: boolean
}

/**
 * 这首歌的识别结果概况。
 *
 * 有识别结果时不该再自动跑一遍识别 —— 识别要下载音频、把整首上传云端、还要花钱，
 * 而结果早就落盘了，播放时 `resolveLyric` 会把它排在音源歌词前面。
 */
export const recognizedLyricInfo = (id?: string | null): RecognizedLyricInfo => {
  const item = getLyricAdjust(id)
  if (item?.provider !== AUTO_PROVIDER || !item.lrc) {
    return { lines: 0, chinese: true, translated: false }
  }
  let lines = 0
  for (const line of item.lrc.split('\n')) if (line.trim()) lines++
  return { lines, chinese: isChineseLyric(item.lrc), translated: !!item.tlrc?.trim() }
}

export const recognizedLyricLines = (id?: string | null): number => recognizedLyricInfo(id).lines

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback

const fail = (message: string) => {
  emit({ stage: 'error', ratio: null, detail: '', error: message, running: false })
  toast(message)
}

/** `03:05` → 185。元信息没给时长时返回 0（就当作不知道，不做上限拦截） */
const intervalSeconds = (interval?: string | null): number => {
  if (!interval) return 0
  const parts = interval.split(':').map((item) => Number(item))
  if (!parts.length || parts.some((item) => !Number.isFinite(item))) return 0
  return parts.reduce((sum, item) => sum * 60 + item, 0)
}

const summarize = (report: AlignReport, costSeconds: number, hasRef: boolean) => {
  if (!hasRef) return `识别出 ${report.total} 句歌词（用时 ${costSeconds} 秒）`
  return `对齐 ${report.hit}/${report.total} 句（用时 ${costSeconds} 秒）`
}

/**
 * 要不要顺手翻一份中文：用户开着「显示歌词翻译」，而识别出来的歌词不是中文。
 * 没填密钥就不翻，只提醒一句——识别本身不该因为这个失败。
 */
const shouldTranslate = (lrc: string): boolean => {
  if (!settingState.setting['player.isShowLyricTranslation']) return false
  if (isChineseLyric(lrc)) return false
  if (!hasTranslateKey()) {
    log.warn('歌词不是中文，但没配好百度翻译的 APPID / 密钥，跳过翻译')
    toast('歌词不是中文，配好百度翻译的 APPID 与密钥后可以自动翻译（设置 → 基础设置）')
    return false
  }
  return true
}

// 不能只看整首的命中比例。前一段文本错了而副歌正确时，全局对齐仍会输出旧的主歌。
const recognizeFullSong = (reference: string, result: AsrResult) => {
  const recognized = alignLyric('', result)
  if (!reference || !recognized.texts.length) return recognized
  const referenceText = parseRefLyric(reference).map(line => line.text).join('')
  if (norm(referenceText) !== norm(recognized.texts.join(''))) return recognized
  return alignByWordAxis(reference, result)
}

// 对比每一行及其时间，包含已播放的部分。解析器会合并同一时间戳的多行。
const isApplied = (texts: string[], times: number[]): boolean => {
  const lines = getCurrentLines()
  if (!lines.length) return false
  let index = -1
  let extra = 0
  for (let i = 0; i < texts.length; i++) {
    const time = Math.max(0, Math.round(times[i] * 1000))
    if (index >= 0 && lines[index].time === time) {
      if (lines[index].extendedLyrics[extra++] !== texts[i]) return false
    } else {
      extra = 0
      const line = lines[++index]
      if (!line || line.time !== time || line.text !== texts[i]) return false
    }
  }
  return index + 1 === lines.length
}

const run = async () => {
  // 两个对象别混用：
  //   playerState.musicInfo 是「播放态」，只有 id/name/歌词，没有 source/meta；
  //   playerState.playMusicInfo.musicInfo 才是音源那份完整结构，取音频要走它。
  // 之前把前者强转成 LX.Music.MusicInfo 交给 resolveAudio，`getMusicUrl` 读
  // `meta._full` 时直接炸在「准备音频」这一步。
  const musicInfo = { ...playerState.musicInfo }
  if (!musicInfo.id || !musicInfo.name) {
    fail('当前没有正在播放的歌曲')
    return
  }
  const playingRaw = playerState.playMusicInfo.musicInfo
  const playing = (playingRaw && 'progress' in playingRaw
    ? playingRaw.metadata.musicInfo
    : playingRaw) as LX.Music.MusicInfo | null
  if (!playing) {
    fail('当前没有正在播放的歌曲')
    return
  }

  const apiKey = settingState.setting['common.asrApiKey']
  if (!isConfigured(apiKey)) {
    fail('还没填 DashScope API Key：设置 → 基础设置 → 歌词识别')
    return
  }

  const totalSeconds = intervalSeconds((playing as { interval?: string | null }).interval ?? (musicInfo as { interval?: string | null }).interval)
  if (totalSeconds > MAX_AUDIO_SECONDS) {
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = Math.round(totalSeconds % 60)
    fail(`这首歌 ${minutes} 分 ${seconds} 秒，超过云端单次识别的 5 分钟上限`)
    return
  }

  // 参考歌词：手动匹配过的优先（resolveLyric 已经处理），没有就只能拿 ASR 文本凑
  //
  // 上一次由本功能生成的歌词**不能**当参考：它本身就是 ASR 文本，
  // 再拿去做 DTW 只会把上次的同音字错误原样复刻一遍，用户点第二次会以为「识别没反应」。
  const previous = getLyricAdjust(musicInfo.id)
  const isOwnResult = previous?.provider === AUTO_PROVIDER && !!previous?.lrc
  const resolved = resolveLyric(musicInfo)
  const sourceLyric = isOwnResult ? '' : resolved.lyric
  // 音源给的「歌词」有时整块都是词/曲/编曲署名，或者只有寥寥几行 ——
  // 拿去对齐出来的东西跟原样一模一样，看起来就是「识别完了没替换」。这种直接弃用，
  // 改用识别文本成行；翻译/音译也跟着一起丢（行数对不上，留着只会错位）。
  const refOk = isRefUsable(sourceLyric, totalSeconds)
  const refLyric = refOk ? sourceLyric : ''
  const tlrc = refOk ? resolved.tlrc : ''
  const rlrc = refOk ? resolved.rlrc : ''
  const hasRef = !!refLyric.trim()
  if (!hasRef) {
    toast(
      sourceLyric.trim() ? '现有歌词只有制作信息，改用识别出的文本' : '将从音频识别歌词，没有现成文本可对齐'
    )
  }

  // 1) 音频落盘
  emit({ stage: 'audio', ratio: 0, detail: '' })
  let audio: AudioSource | null = null
  try {
    audio = await resolveAudio(playing, (progress) => {
      emit({
        ratio: progress.ratio,
        detail: progress.note ?? (progress.ratio >= 1 ? '' : '正在下载音频'),
      })
    })
  } catch (err) {
    fail(errorText(err, '音频准备失败'))
    return
  }

  let succeeded = false
  try {
    // 2) 上传识别（云端逐句推流回来，进度能实时显示）
    emit({ stage: 'recognize', ratio: totalSeconds ? 0 : null, detail: '0 秒' })
    const beganAt = Date.now()
    let result: AsrResult
    try {
      result = await transcribeByQwen(audio.path, {
        apiKey,
        // 参考歌词当前 400 字作为上下文，能压掉一批同音字
        context: hasRef ? refLyric : '',
        onProgress: (seconds) => {
          emit({
            ratio: totalSeconds ? Math.min(1, seconds / totalSeconds) : null,
            detail: `已识别 ${Math.round(seconds)} 秒`,
          })
        },
        dumpPath: `${temporaryDirectoryPath}/asr-last.json`,
      })
    } catch (err) {
      fail(errorText(err, '识别失败'))
      return
    }
    const cost = Math.max(1, Math.round((Date.now() - beganAt) / 1000))

    // 4) 对齐
    emit({ stage: 'align', ratio: null, detail: '' })
    // 词级时间戳直接摊成字符轴再逐行定位，不依赖云端 VAD 的断句
    const { lrc, report, times, texts, fromAsr } = recognizeFullSong(refLyric, result)
    if (!lrc.trim()) {
      fail('没有识别到可用的人声，换一首试试')
      return
    }

    // 4.5) 歌词不是中文、用户又开着「显示歌词翻译」时，顺手翻一份中文
    let translated = ''
    if (shouldTranslate(lrc)) {
      emit({ stage: 'align', ratio: null, detail: '正在翻译歌词' })
      try {
        translated = await translateLyricToChinese(lrc)
      } catch (err: any) {
        // 翻译失败不能拖累识别本身：歌词已经打好了时间轴，照常落盘
        log.warn(`歌词翻译失败: ${err?.message ?? err}`)
        toast(`歌词已生成，但翻译失败：${errorText(err, '未知错误')}`)
      }
    }

    // 5) 落盘
    //
    // 顺序很关键：setLyricOverride 会触发 lyricUpdated 重建歌词，
    // 旧的偏移/倍速必须在那之前清掉 —— 时间轴是重新算的，接着用旧值只会整体偏。
    // 只有整首文字一致时才沿用旧译文和音译；即使句数相同，也不能混入被替换的内容。
    // 识别结果自己翻出来的译文按同一批时间轴走，直接用它盖掉音源那份翻译。
    setLyricOffset(musicInfo.id, 0)
    setLyricSpeed(musicInfo.id, 1)
    setLyricOverride(musicInfo.id, {
      lrc,
      tlrc: translated || (fromAsr ? '' : retimeAuxLyric(tlrc, times)),
      rlrc: fromAsr ? '' : retimeAuxLyric(rlrc, times),
      provider: AUTO_PROVIDER,
      source: musicInfo.name,
    })

    if (getLyricAdjust(musicInfo.id)?.lrc !== lrc) {
      fail('歌词未能保存，请重试')
      return
    }
    if (playerState.musicInfo.id === musicInfo.id) {
      await rebuildPlayerLyric().catch(err => log.warn(`歌词重建失败: ${err?.message ?? err}`))
      if (playerState.musicInfo.id === musicInfo.id && !isApplied(texts, times)) {
        await rebuildPlayerLyric(true).catch(() => {})
        if (playerState.musicInfo.id === musicInfo.id && !isApplied(texts, times)) {
          fail('歌词已保存，但播放器未能加载完整歌词，请重新打开这首歌')
          return
        }
      }
    }

    const usedRef = hasRef && !fromAsr
    const summary = `${usedRef ? summarize(report, cost, true) : summarize(report, cost, false)}${
      translated ? '，已翻译成中文' : ''
    }`
    emit({ stage: 'done', ratio: 1, detail: '', summary, error: '', running: false })
    toast(playerState.musicInfo.id === musicInfo.id ? '已更新整首歌词' : '已识别并保存，回到这首歌时会用新歌词')
    succeeded = true
  } finally {
    // 成功就删掉临时音频；失败则留着 —— 重试时不用再下一遍整首
    // （缓存目录在下次下载别的歌时会被清空，不会长期堆积）
    if (succeeded) await releaseAudio(audio)
  }
}

/** 开始一次识别。重复点击会被忽略（同一时间只跑一个任务） */
export const startAutoAlign = () => {
  if (state.running) return
  const id = String(playerState.musicInfo.id ?? '')
  emit({ ...INITIAL, running: true, stage: 'audio', musicId: id })
  void run()
    .catch((err) => {
      fail(errorText(err, '识别失败'))
    })
    .finally(() => {
      if (state.running) emit({ running: false })
    })
}

/**
 * 给已经识别过的歌词补一份中文翻译（面板上的「生成翻译」）。
 *
 * 只补翻译，不动歌词本体和时间轴：译文用同一批时间戳，逐行对应原文，
 * 所以不用重跑识别、也不花识别的钱。
 */
export const translateRecognizedLyric = () => {
  if (state.running) return
  const musicId = String(playerState.musicInfo.id ?? '')
  const item = getLyricAdjust(musicId)
  if (item?.provider !== AUTO_PROVIDER || !item.lrc) {
    toast('这首歌还没有识别结果')
    return
  }
  if (!hasTranslateKey()) {
    toast('还没配好百度翻译的 APPID / 密钥：设置 → 基础设置')
    return
  }
  const lrc = item.lrc
  emit({ ...INITIAL, running: true, stage: 'align', musicId, detail: '正在翻译歌词' })
  void translateLyricToChinese(lrc)
    .then((tlrc) => {
      if (!tlrc.trim()) throw new Error('翻译结果为空')
      setLyricOverride(musicId, {
        lrc,
        tlrc,
        provider: AUTO_PROVIDER,
        source: item.source,
      })
      emit({ stage: 'done', ratio: 1, detail: '', summary: '已生成中文翻译', error: '', running: false })
      toast('已生成中文翻译')
    })
    .catch((err) => {
      fail(`翻译失败：${errorText(err, '未知错误')}`)
    })
}
