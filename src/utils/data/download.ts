import { getData, saveData } from '@/plugins/storage';
import { storageDataPrefix } from '@/config/constant';
import { isSupportedTrack } from '@/utils/music';
import { downloadedSong } from '@/store/download/playlist';

const DOWNLOAD_TASKS_KEY = storageDataPrefix.downloadList;

// 旧版上传任务的 filePath 指向已清理的临时文件，不能作为本地下载恢复。
const localTasks = (tasks: LX.Download.DownloadTask[]) => {
  const result: LX.Download.DownloadTask[] = [];
  for (const task of tasks) {
    if ('target' in task && task.target != null && task.target !== 'local') continue;
    if (isSupportedTrack(task.musicInfo)) result.push(task);
    else if (task.status === 'completed' && task.filePath && !task.isRemoteSynced) {
      // 旧版云盘歌曲已经保存到本机的副本仍可播放，不保留原来的临时链接。
      const musicInfo = downloadedSong(task);
      musicInfo.meta.picUrl = null;
      result.push({ ...task, musicInfo });
    }
  }
  return result;
};

export const normalizeDownloadTasks = (tasks: LX.Download.DownloadTask[]): LX.Download.DownloadTask[] =>
  localTasks(tasks).map(task => {
    if (task.status === 'downloading' || task.status === 'waiting') {
      return { ...task, status: 'paused' };
    }
    return task;
  });

export const normalizeDownloadTasksForSync = (tasks: LX.Download.DownloadTask[]): LX.Download.DownloadTask[] =>
  localTasks(tasks).map(task => ({
    ...task,
    status: 'paused',
    errorMsg: '',
    isRemoteSynced: false,
    progress: {
      ...task.progress,
      percent: 0,
      speed: '',
      downloaded: 0,
    },
    metadataStatus: {
      cover: 'pending',
      lyric: 'pending',
      tags: 'pending',
    },
  }));

export const normalizeRemoteSyncedDownloadTasks = (tasks: LX.Download.DownloadTask[]): LX.Download.DownloadTask[] =>
  normalizeDownloadTasksForSync(tasks).map(task => ({
    ...task,
    isRemoteSynced: true,
  }));

export const getDownloadTasks = async (): Promise<LX.Download.DownloadTask[]> => {
  const tasks = await getData<LX.Download.DownloadTask[]>(DOWNLOAD_TASKS_KEY);
  return normalizeDownloadTasks(tasks || []);
};

export const saveDownloadTasks = async (tasks: LX.Download.DownloadTask[]) => {
  await saveData(DOWNLOAD_TASKS_KEY, tasks);
};
