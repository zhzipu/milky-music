import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Slider from '@react-native-community/slider'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { getSP } from '@/theme/spotify/tokens'

interface Props {
  label: string
  value: number
  min: number
  max: number
  step: number
  onPreview?: (value: number) => void
  onCommit: (value: number) => void
}

export default function SettingSlider({ label, value, min, max, step, onPreview, onCommit }: Props) {
  const { colors } = getSP(useTheme().isDark)
  const [preview, setPreview] = useState<number | null>(null)
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Text color={colors.text} style={styles.title}>{label}</Text>
        <Text color={colors.textSecondary} size={13} style={styles.value}>{preview ?? value}%</Text>
      </View>
      <Slider
        accessibilityLabel={label} minimumValue={min} maximumValue={max} value={value} step={step}
        minimumTrackTintColor={colors.trackFill} maximumTrackTintColor={colors.track}
        thumbTintColor={colors.trackThumb} style={styles.slider}
        onValueChange={raw => {
          const next = Math.max(min, Math.round(raw))
          setPreview(next)
          onPreview?.(next)
        }}
        onSlidingComplete={raw => {
          const next = Math.max(min, Math.round(raw))
          setPreview(null)
          if (next !== value) onCommit(next)
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { marginBottom: 7 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { flexShrink: 1, fontWeight: '500' },
  value: { fontVariant: ['tabular-nums'] },
  slider: { height: 44, marginHorizontal: -14 },
})
