import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { existsFile } from '@/utils/fs';
import { downloadedSong, localDownloads } from './playlist';
import state from './state';

export const useDownloadTasks = () => {
  const [tasks, setTasks] = useState([...state.tasks]);

  useEffect(() => {
    const handleUpdate = () => {
      setTasks([...state.tasks]);
    };
    global.app_event.on('download_list_changed', handleUpdate);
    return () => {
      global.app_event.off('download_list_changed', handleUpdate);
    };
  }, []);

  return tasks;
};

export const useDownloadedSongs = () => {
  const [songs, setSongs] = useState<LX.Music.MusicInfoLocal[]>([]);
  useEffect(() => {
    let previous = new Map<string, LX.Download.DownloadTask>();
    let verified = new Set<string>();
    let revision = 0;
    const refresh = async (checkAll = false) => {
      const files = localDownloads(state.tasks);
      // 进度变化也会触发 download_list_changed，不重复读盘。
      if (!checkAll && files.size === previous.size &&
          [...files].every(([path, task]) => previous.get(path) === task)) return;
      previous = files;
      const current = ++revision;
      const paths = [...files.keys()];
      const found = new Set<string>();
      for (let i = 0; i < paths.length; i += 32) {
        await Promise.all(paths.slice(i, i + 32).map(async path => {
          if ((!checkAll && verified.has(path)) || await existsFile(path).catch(() => false)) found.add(path);
        }));
        if (current !== revision) return;
      }
      verified = found;
      setSongs(paths.filter(path => found.has(path)).map(path => downloadedSong(files.get(path)!)));
    };
    const update = () => { void refresh(); };
    global.app_event.on('download_list_changed', update);
    const sub = AppState.addEventListener('change', status => {
      if (status === 'active') void refresh(true);
    });
    update();
    return () => {
      revision++;
      sub.remove();
      global.app_event.off('download_list_changed', update);
    };
  }, []);
  return songs;
};
