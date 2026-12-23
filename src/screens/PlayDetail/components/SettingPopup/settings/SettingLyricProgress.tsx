import { StyleSheet, Switch, View } from 'react-native'
import Text from '@/components/common/Text'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { getSP } from '@/theme/spotify/tokens'

export default function SettingLyricProgress() {
  const t = useI18n()
  const { colors } = getSP(useTheme().isDark)
  const enabled = useSettingValue('playDetail.isShowLyricProgressSetting')
  const label = t('play_detail_setting_show_lyric_progress_setting')
  return (
    <View style={styles.row}>
      <Text color={colors.text} style={styles.label}>{label}</Text>
      <Switch
        accessibilityLabel={label} value={enabled}
        trackColor={{ true: colors.text, false: colors.track }}
        thumbColor={enabled ? colors.bg : colors.textSecondary}
        onValueChange={value => updateSetting({ 'playDetail.isShowLyricProgressSetting': value })}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, gap: 12 },
  label: { flexShrink: 1, fontWeight: '500' },
})
