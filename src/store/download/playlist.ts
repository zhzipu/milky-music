import { extname } from '@/utils/fs'

// 下载记录按新到旧排列。不同音质有时会写入同一路径，只显示一份文件。
export function localDownloads(tasks: LX.Download.DownloadTask[]) {
  const files = new Map<string, LX.Download.DownloadTask>()
  for (const task of tasks) {
    if (task.status !== 'completed' || task.isRemoteSynced || !task.filePath || files.has(task.filePath)) continue
    files.set(task.filePath, task)
  }
  return files
}

export function downloadedSong(task: LX.Download.DownloadTask): LX.Music.MusicInfoLocal {
  const { musicInfo, filePath } = task
  return {
    id: filePath,
    source: 'local',
    name: musicInfo.name,
    singer: musicInfo.singer,
    alias: musicInfo.alias,
    interval: musicInfo.interval,
    meta: {
      songId: filePath,
      filePath,
      ext: extname(filePath),
      albumName: musicInfo.meta.albumName,
      picUrl: musicInfo.meta.picUrl,
    },
  }
}
