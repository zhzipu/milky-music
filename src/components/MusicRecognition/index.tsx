import { useState } from 'react'
import { TouchableOpacity } from 'react-native'

import { SvgIcon } from '@/components/common/SvgIcon'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import { useI18n } from '@/lang'
import Panel from './Panel'
import PlaybackPicker from './PlaybackPicker'
import { supportsPlayback } from '@/core/musicRecognition/playback'

/** 搜索页头部的「听歌识曲」入口，点击展开识别面板 */
export default () => {
  const t = useI18n()
  const theme = useTheme()
  const [mode, setMode] = useState<'picker' | 'microphone' | null>(null)

  return (
    <>
      <TouchableOpacity
        style={styles.btn}
        accessibilityLabel={t('music_recognition')}
        onPress={() => setMode(supportsPlayback ? 'picker' : 'microphone')}
      >
        <SvgIcon name="recognize" size={19} color={theme['c-font']} />
      </TouchableOpacity>
      {mode === 'picker' && (
        <PlaybackPicker onClose={() => setMode(null)} onMicrophone={() => setMode('microphone')} />
      )}
      {mode === 'microphone' && <Panel onClose={() => setMode(null)} />}
    </>
  )
}

const styles = createStyle({
  btn: {
    flexGrow: 0,
    flexShrink: 0,
    width: 30,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
