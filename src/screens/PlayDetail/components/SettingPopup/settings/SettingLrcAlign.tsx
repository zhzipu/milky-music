import { Pressable, StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import Text from '@/components/common/Text'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { getSP } from '@/theme/spotify/tokens'

const positions = ['left', 'center', 'right'] as const

export default function SettingLrcAlign() {
  const t = useI18n()
  const { colors } = getSP(useTheme().isDark)
  const align = useSettingValue('playDetail.style.align')
  return (
    <View style={styles.row}>
      <Text style={styles.label} color={colors.text}>{t('play_detail_setting_lrc_align')}</Text>
      <View style={[styles.track, { backgroundColor: colors.interactive }]}>
        {positions.map((id, index) => {
          const selected = align === id
          const start = 3 + index * 3
          return (
            <Pressable
              key={id} accessibilityRole="radio" accessibilityState={{ checked: selected }}
              accessibilityLabel={t(`play_detail_setting_lrc_align_${id}`)}
              onPress={() => { if (!selected) updateSetting({ 'playDetail.style.align': id }) }}
              style={[styles.segment, selected && { backgroundColor: colors.text }]}
            >
              <Svg width={21} height={21} viewBox="0 0 24 24">
                <Path d={`M3 5h18 M${start} 10h12 M3 15h18 M${start} 20h12`} stroke={selected ? colors.bg : colors.textSecondary} strokeWidth={1.8} strokeLinecap="round" />
              </Svg>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  label: { flexShrink: 1, fontWeight: '500' },
  track: { padding: 3, borderRadius: 14, flexDirection: 'row' },
  segment: { width: 46, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
})
