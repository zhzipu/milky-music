import { MenuHeader, MenuRow, MenuStage, MenuSurface, menuScrim, menuStyles } from '@/components/common/MenuSurface'
import { forwardRef, type Ref, useImperativeHandle, useMemo, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'

import DorpDownMenu, {
  type DorpDownMenuProps as _DorpDownMenuProps,
} from '@/components/common/DorpDownMenu'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useI18n } from '@/lang'

import { useSettingValue } from '@/store/setting/hook'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { getSP } from '@/theme/spotify/tokens'

type Sources = Readonly<Array<LX.OnlineSource | 'all'>>

export interface SourceSelectorProps<S extends Sources> {
  fontSize?: number
  center?: _DorpDownMenuProps<any>['center']
  /** 触发区显示成图标（例如搜索框左侧的放大镜），不传则显示平台名文字 */
  icon?: string
  iconSize?: number
  iconColor?: string
  onSourceChange: (source: S[number]) => void
}

export interface SourceSelectorType<S extends Sources> {
  setSourceList: (list: S, activeSource: S[number]) => void
}

export const useSourceListI18n = (list: Sources) => {
  const sourceNameType = useSettingValue('common.sourceNameType')
  const t = useI18n()
  return useMemo(() => {
    return list.map((s) => ({ label: t(`source_${sourceNameType}_${s}` as any), action: s }))
  }, [list, sourceNameType, t])
}

const Component = <S extends Sources>(
  { fontSize = 15, center, icon, iconSize = 18, iconColor, onSourceChange }: SourceSelectorProps<S>,
  ref: Ref<SourceSelectorType<S>>
) => {
  const sourceNameType = useSettingValue('common.sourceNameType')
  const [list, setList] = useState([] as unknown as S)
  const [source, setSource] = useState<S[number]>('kw')
  const [pickerVisible, setPickerVisible] = useState(false)
  const t = useI18n()
  const theme = useTheme()
  const sp = getSP(theme.isDark)

  useImperativeHandle(
    ref,
    () => ({
      setSourceList(list, activeSource) {
        setList(list)
        setSource(activeSource)
      },
    }),
    []
  )

  const sourceList_t = useSourceListI18n(list)

  type DorpDownMenuProps = _DorpDownMenuProps<typeof sourceList_t>

  const handleChangeSource: DorpDownMenuProps['onPress'] = ({ action }) => {
    onSourceChange(action)
    setSource(action)
  }

  if (icon) {
    return (
      <>
        <TouchableOpacity
          style={styles.sourceMenuIcon}
          accessibilityLabel={t('search_source_title' as any)}
          onPress={() => { setPickerVisible(true) }}
        >
          <Icon name={icon} size={iconSize} color={iconColor ?? sp.colors.textSecondary} />
        </TouchableOpacity>
        <Modal visible={pickerVisible} transparent statusBarTranslucent animationType="fade" onRequestClose={() => setPickerVisible(false)}>
          <Pressable accessible={false} style={[StyleSheet.absoluteFill, { backgroundColor: menuScrim }]} onPress={() => setPickerVisible(false)} />
          <MenuStage>
            <MenuSurface>
              <MenuHeader title={t('search_source_title' as any)} close={() => setPickerVisible(false)} />
              <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={menuStyles.list}>
                {sourceList_t.map(item => (
                  <MenuRow key={item.action} label={item.label} selected={item.action === source}
                    onPress={() => {
                      handleChangeSource(item)
                      setPickerVisible(false)
                    }} />
                ))}
              </ScrollView>
            </MenuSurface>
          </MenuStage>
        </Modal>
      </>
    )
  }

  return (
    <DorpDownMenu
      menus={sourceList_t}
      title={sourceList_t.length > 5 ? t('search_source_title' as any) : undefined}
      center={center}
      onPress={handleChangeSource}
      fontSize={fontSize}
      activeId={source}
    >
      <View style={styles.sourceMenu}>
        <Text style={{ textAlign: center ? 'center' : 'left' }} numberOfLines={1} size={fontSize}>
          {t(`source_${sourceNameType}_${source}` as any)}
        </Text>
      </View>
    </DorpDownMenu>
  )
}

export default forwardRef(Component) as <S extends Sources>(
  p: SourceSelectorProps<S> & { ref?: Ref<SourceSelectorType<S>> }
) => JSX.Element | null

const styles = createStyle({
  sourceMenu: {
    height: '100%',
    justifyContent: 'center',
    // paddingTop: 12,
    // paddingBottom: 12,
    paddingLeft: 15,
    paddingRight: 15,
    // backgroundColor: '#ccc',
  },
  sourceMenuIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
