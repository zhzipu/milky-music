const listeners = new Set<() => void>()
const locateCurrentSongListeners = new Set<(listId: string, musicId: string) => void>()

export const clearSearchHighlight = () => { listeners.forEach(listener => listener()) }
export const subscribeSearchInteraction = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const locateCurrentSongInMusicList = (listId: string, musicId: string) => {
  locateCurrentSongListeners.forEach(listener => listener(listId, musicId))
}

export const subscribeCurrentSongLocation = (listener: (listId: string, musicId: string) => void) => {
  locateCurrentSongListeners.add(listener)
  return () => { locateCurrentSongListeners.delete(listener) }
}
