import Svg, { Path } from 'react-native-svg'

// One 24-unit stroke grid for the actions shared by songs and playlists.
const paths = {
  play: 'M7 4l13 8-13 8z',
  playLater: 'M3 5h15M3 10h9M3 15h6M14 13l7 4-7 4z',
  playMv: 'M3 5h18v14H3zM10 9l5 3-5 3z',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  add: 'M3 5h15M3 10h10M3 15h6M16 12v9m-4.5-4.5h9',
  move: 'M3 17V7h6l2-3h6v3M7 14h14m-4-4 4 4-4 4',
  changePosition: 'M7 20V4L3 8m4-4 4 4m6-4v16l4-4m-4 4-4-4',
  sort: 'M3 5h11M3 11h8M3 17h5M17 5v15l4-4m-4 4-4-4',
  toggleSource: 'M3 7h17l-4-4m5 14H4l4 4',
  copyName: 'M9 8h11v13H9zM5 16H4V3h11v1',
  artistDetail: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  albumDetail: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  similarSongs: 'M3 10v4m4.5-8v12M12 3v18m4.5-13v8M21 10v4',
  microphone: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v3m-3 0h6',
  musicSourceDetail: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.4',
  dislike: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M5.7 5.7l12.6 12.6',
  like: 'M12 20S2 14 2 8.5a5.4 5.4 0 0 1 10-2.6 5.4 5.4 0 0 1 10 2.6C22 14 12 20 12 20Z',
  remove: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  new: 'M3 7h7l2-3h8v16H3zM12 10v7m-3.5-3.5h7',
  edit: 'M4 16L16 4l4 4-12 12H4zM13 7l4 4',
  local: 'M3 6h7l2 2h9v12H3z',
  online: 'M7 18a5 5 0 0 1-1-10 6 6 0 0 1 11.6 1A4.5 4.5 0 1 1 18 18H7Z',
  sync: 'M20 10a8 8 0 0 0-14-3L4 9m0-5v5h5M4 14a8 8 0 0 0 14 3l2-2m0 5v-5h-5',
  import: 'M11 4h9v16h-9M3 12h12m-4-4 4 4-4 4',
  export: 'M12 16V3L7 8m5-5 5 5M4 14v6h16v-6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  adjust: 'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  close: 'M6 6l12 12M6 18 18 6',
  check: 'M5 12l5 5 9-10',
}
const actions: Record<string, string> = {
  ...paths,
  delete: paths.remove, rename: paths.edit, editMetadata: paths.edit,
  selectFile: paths.local, local_file: paths.local, duplicateMusic: paths.copyName,
  collect: paths.like, subscribe: paths.like, download_song: paths.download, download_pic: paths.download,
}

export function MenuGlyph({ action, color, size = 21 }: { action: string, color: string, size?: number }) {
  const path = actions[action]
  if (typeof path !== 'string') return null
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Path d={path} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  )
}
