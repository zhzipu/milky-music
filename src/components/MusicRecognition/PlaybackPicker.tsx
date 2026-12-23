import { useEffect, useState } from 'react'
import { DeviceEventEmitter, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'
import { MenuHeader, MenuRow, MenuStage, MenuSurface, menuScrim, menuStyles, useMenuColors } from '@/components/common/MenuSurface'
import { MenuGlyph } from '@/components/common/MenuGlyph'
import { buildSearchKeyword } from '@/core/musicRecognition/search'
import { disablePlayback, enablePlayback, getPlaybackMatch, isPlaybackEnabled, openPlaybackMatch } from '@/core/musicRecognition/playback'

export default function PlaybackPicker({ onClose, onMicrophone }: { onClose: () => void, onMicrophone: () => void }) {
  const t = useI18n()
  const colors = useMenuColors()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')
  const result = getPlaybackMatch()

  useEffect(() => {
    let mounted = true
    void isPlaybackEnabled().then(value => { if (mounted) setEnabled(value) })
      .catch(() => { if (mounted) setEnabled(false) })
    const stopped = DeviceEventEmitter.addListener('PlaybackRecognitionStopped', () => setEnabled(false))
    return () => { mounted = false; stopped.remove() }
  }, [])

  const toggle = async () => {
    if (enabled) {
      disablePlayback()
      onClose()
      return
    }
    setError('')
    setWaiting(true)
    try {
      await enablePlayback()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '未能开启悬浮识曲')
      setWaiting(false)
    }
  }

  return (
    <Modal transparent statusBarTranslucent animationType="fade" onRequestClose={() => { if (!waiting) onClose() }}>
      <Pressable accessible={false} disabled={waiting} onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: menuScrim }]} />
      <MenuStage>
        <MenuSurface>
          <MenuHeader title={t('music_recognition')} close={waiting ? undefined : onClose} />
          <ScrollView contentContainerStyle={menuStyles.list}>
            <View style={styles.copy}>
              <View style={styles.title}>
                <MenuGlyph action="similarSongs" color={colors.text} />
                <Text size={17} color={colors.text} style={{ fontWeight: '700' }}>系统声音</Text>
              </View>
              <Text size={14} color={colors.textSecondary}>
                在其他应用播放音乐时点浮窗，3 秒后开始分段匹配。有候选时列表自动展开，点歌名搜索，点标题收起，点声波重新识别。
              </Text>
              {!enabled && <Text size={13} color={colors.textSecondary}>
                需要录音、悬浮窗和系统投屏授权。仅在点按识曲后采集允许内录的系统声音，不录屏、不用麦克风。酷狗接收原始音频片段，网易云和 Shazam 只接收音频指纹。
              </Text>}
              {!!error && <Text accessibilityLiveRegion="polite" size={14} color={colors.danger}>{error}</Text>}
              <Pressable accessibilityRole="button" disabled={waiting || enabled == null} onPress={() => { void toggle() }}
                style={({ pressed }) => [styles.button, { backgroundColor: enabled ? colors.inset : colors.text, opacity: pressed || waiting ? 0.65 : 1 }]}>
                <Text size={15} style={{ fontWeight: '700' }} color={enabled ? colors.text : colors.paper}>
                  {waiting ? '等待系统授权…' : enabled ? '关闭悬浮识曲' : '开启悬浮识曲'}
                </Text>
              </Pressable>
            </View>
            <View style={[menuStyles.separator, { backgroundColor: colors.divider }]} />
            <MenuRow action="microphone" label="麦克风识曲" detail="识别周围正在播放的音乐" disabled={waiting} onPress={onMicrophone} />
            {result && (
              <MenuRow action="search" label={result.title} detail={'上次悬浮识曲 · ' + (result.artist || '点按搜索')}
                disabled={waiting} onPress={() => { onClose(); openPlaybackMatch(buildSearchKeyword(result)) }} />
            )}
          </ScrollView>
        </MenuSurface>
      </MenuStage>
    </Modal>
  )
}

const styles = StyleSheet.create({
  copy: { paddingHorizontal: 13, paddingTop: 8, paddingBottom: 9, gap: 10 },
  title: { flexDirection: 'row', gap: 15, alignItems: 'center' },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 24, marginTop: 5 },
})
