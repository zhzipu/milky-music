import { useEffect, useRef, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { getSP } from '@/theme/spotify/tokens'
import { useI18n } from '@/lang'
import Text from './Text'
import Image from './Image'
import { MenuGlyph } from './MenuGlyph'

export const dialogMaxWidth = 520
export const menuScrim = 'rgba(6,7,10,0.48)'

export function useMenuColors() {
  const { isDark } = useTheme()
  return {
    ...getSP(isDark).colors,
    paper: isDark ? '#202024' : '#FCFCFD',
    danger: isDark ? '#FF8F91' : '#BB2939',
    inset: isDark ? '#323237' : '#EDEDF1',
  }
}

export function MenuStage({ children, centered }: { children: ReactNode, centered?: boolean }) {
  const { width } = useWindowDimensions()
  const center = centered || width >= 600
  return (
    <View pointerEvents="box-none" style={[styles.stage, { justifyContent: center ? 'center' : 'flex-end', paddingBottom: center ? 0 : 12 }]}>
      {children}
    </View>
  )
}

export function MenuSurface({ children, style, compact = false }: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  compact?: boolean
}) {
  const colors = useMenuColors()
  const offset = useRef(new Animated.Value(0)).current
  useEffect(() => {
    let mounted = true
    const started = Date.now()
    // The native modal handles opacity. Add a small lift only when motion is enabled.
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!mounted || reduced || Date.now() - started > 80) return
      offset.setValue(compact ? 5 : 14)
      Animated.timing(offset, { toValue: 0, duration: 205, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start()
    }).catch(() => {})
    return () => { mounted = false; offset.stopAnimation() }
  }, [compact, offset])
  return (
    <Animated.View accessibilityViewIsModal onStartShouldSetResponder={() => true}
      style={[styles.surface, { backgroundColor: colors.paper, transform: [{ translateY: offset }] }, style]}>
      {children}
    </Animated.View>
  )
}

export function CloseMenu({ onPress }: { onPress: () => void }) {
  const t = useI18n()
  const colors = useMenuColors()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('close')} onPress={onPress} style={styles.close}>
      {({ pressed }) => (
        <View style={[styles.circle, { backgroundColor: pressed ? colors.interactivePressed : colors.inset }]}>
          <MenuGlyph action="close" color={colors.textSecondary} size={19} />
        </View>
      )}
    </Pressable>
  )
}

export function RecordCover({ url }: { url?: string | null }) {
  return (
    <View style={styles.sleeve} accessible={false}>
      <View style={styles.record}>
        <View style={styles.groove} />
        <View style={[styles.groove, styles.innerGroove]} />
        <View style={styles.center} />
      </View>
      <Image url={url} style={styles.cover} />
    </View>
  )
}

export function MenuHeader({ title, song, cover, close }: { title?: ReactNode, cover?: string | null, song?: LX.Music.MusicInfo | null, close?: () => void }) {
  const colors = useMenuColors()
  if (!title && !song && !close) return null
  return (
    <View style={[styles.header, song && styles.trackHeader, !song && !title && styles.untitled]}>
      {song && <RecordCover url={cover || song.meta.picUrl} />}
      <View style={styles.info}>
        {!!(title || song) && <Text size={18} style={styles.title} color={colors.text} numberOfLines={song ? 1 : 2}>{song?.name || title}</Text>}
        {!!song?.singer && <Text size={13} numberOfLines={1} color={colors.textSecondary}>{song.singer}</Text>}
      </View>
      {close && <CloseMenu onPress={close} />}
    </View>
  )
}

interface RowProps {
  label: string
  action?: string
  detail?: string
  disabled?: boolean
  selected?: boolean
  onPress: () => void
  fontSize?: number
  height?: number
  center?: boolean
}

export function ChoiceMark({ selected }: { selected: boolean }) {
  const colors = useMenuColors()
  return (
    <View style={[styles.mark, { borderColor: selected ? colors.text : colors.textTertiary, backgroundColor: selected ? colors.text : 'transparent' }]}>
      {selected && <MenuGlyph action="check" color={colors.paper} size={16} />}
    </View>
  )
}

export function MenuRow({ action, label, detail, selected, disabled, onPress, fontSize = 16, height = 50, center }: RowProps) {
  const colors = useMenuColors()
  const danger = action === 'delete' || action === 'remove'
  return (
    <Pressable accessibilityRole={selected == null ? 'button' : 'radio'} accessibilityLabel={label}
      accessibilityHint={detail} accessibilityState={{ disabled, checked: selected }}
      disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.row, {
        minHeight: height, opacity: disabled ? 0.4 : 1,
        backgroundColor: pressed ? colors.interactivePressed : selected ? colors.inset : 'transparent',
      }]}>
      {action && <MenuGlyph action={action} color={danger ? colors.danger : colors.text} />}
      <View style={styles.info}>
        <Text size={fontSize} numberOfLines={2} style={{ textAlign: center ? 'center' : 'left', fontWeight: selected ? '700' : '500' }}
          color={danger ? colors.danger : colors.text}>{label}</Text>
        {!!detail && <Text size={13} color={colors.textSecondary}>{detail}</Text>}
      </View>
      {selected != null && <ChoiceMark selected={selected} />}
    </Pressable>
  )
}

export const menuStyles = StyleSheet.create({
  list: { paddingHorizontal: 9, paddingBottom: 10 },
  separator: { height: StyleSheet.hairlineWidth, marginVertical: 5, marginHorizontal: 12 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingBottom: 18, paddingTop: 10 },
  button: { flex: 1, minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 9, overflow: 'hidden' },
})

const styles = StyleSheet.create({
  stage: { flex: 1, alignItems: 'center', paddingHorizontal: 10 },
  surface: { width: '100%', maxWidth: dialogMaxWidth, maxHeight: '86%', borderRadius: 27, overflow: 'hidden', elevation: 12 },
  header: { paddingHorizontal: 21, paddingTop: 10, paddingBottom: 6, flexDirection: 'row', gap: 14, alignItems: 'center', minHeight: 60 },
  trackHeader: { paddingVertical: 18 },
  untitled: { minHeight: 44, paddingTop: 5, paddingBottom: 0 },
  info: { flex: 1, gap: 3 },
  title: { fontWeight: '700' },
  close: { width: 44, height: 44, marginRight: -9, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 31, height: 31, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sleeve: { width: 72, height: 56, justifyContent: 'center' },
  record: { position: 'absolute', right: 0, width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#101013', borderColor: '#535357', borderWidth: 1 },
  groove: { position: 'absolute', width: 44, height: 44, borderRadius: 22, borderColor: '#3C3C40', borderWidth: 1 },
  innerGroove: { width: 36, height: 36, borderRadius: 18 },
  center: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#D8D8DB' },
  cover: { width: 56, height: 56, borderRadius: 9 },
  row: { paddingHorizontal: 13, paddingVertical: 10, gap: 16, flexDirection: 'row', alignItems: 'center', borderRadius: 15 },
  mark: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
})
