import { existsFile } from './fs'

// 旧版云盘条目也标为 local，但 filePath 并非设备上的文件。
export const isSupportedTrack = (music: LX.Music.MusicInfo) =>
  !!music?.meta && (music.source !== 'local' || !('oneDrive' in music.meta))

export const getLocalFilePath = async (musicInfo: LX.Music.MusicInfoLocal): Promise<string> => {
  if (await existsFile(musicInfo.meta.filePath)) return musicInfo.meta.filePath
  // 直接从应用外 intent 调用打开的文件，ogg等类型无法判断文件是否存在，但这类文件路径为纯数字
  return /\/\d+$/.test(musicInfo.meta.filePath) ? musicInfo.meta.filePath : ''
}
