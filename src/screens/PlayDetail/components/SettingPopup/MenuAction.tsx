import { Pressable, StyleSheet } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { getSP } from '@/theme/spotify/tokens'

const paths = {
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
  comment: 'M7 18H6a3.5 3.5 0 0 1-3.5-3.5v-7A3.5 3.5 0 0 1 6 4h12a3.5 3.5 0 0 1 3.5 3.5v7A3.5 3.5 0 0 1 18 18h-6l-5 3.5V18ZM7.5 9H16.5M7.5 13H13',
  timer: 'M20.5 13a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0ZM10 2h4m-2 0v2.5M19 6l1.5-1.5M12 8v5l3 2',
}

interface Props {
  icon: keyof typeof paths
  label: string
  onPress: () => void
  disabled?: boolean
}

export default function MenuAction({ icon, label, onPress, disabled = false }: Props) {
  const { colors } = getSP(useTheme().isDark)
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, disabled && styles.disabled, pressed && { backgroundColor: colors.interactive }]}
    >
      <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
        <Path d={paths[icon]} stroke={colors.text} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <Text color={colors.text} size={13} style={styles.label}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { flex: 1, minHeight: 72, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 14 },
  disabled: { opacity: 0.38 },
  label: { fontWeight: '500', textAlign: 'center' },
})
