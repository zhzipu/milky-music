import { useImperativeHandle, forwardRef, useRef, useState, type Ref } from 'react'
import { View, ScrollView, useWindowDimensions } from 'react-native'
import { useStatusbarHeight } from '@/store/common/hook'
import Modal, { type ModalType } from './Modal'
import { MenuHeader, MenuRow, MenuStage, MenuSurface, menuScrim, menuStyles, useMenuColors } from './MenuSurface'

export interface Position {
  w: number
  h: number
  x: number
  y: number
  menuWidth?: number
  menuHeight?: number
}
export interface MenuSize {
  width?: number
  height?: number
}
export type Menus = Readonly<Array<{ action: string; label: string; disabled?: boolean }>>

function Menu({ menus, buttonPosition: button, menuSize, width, height, activeId, onPress, onHide, fontSize, center, song, title }:
  MenuProps & { buttonPosition: Position, menuSize: MenuSize, onHide: () => void }) {
  const window = useWindowDimensions()
  const status = useStatusbarHeight()
  const colors = useMenuColors()
  const sheet = !!song || !!title || menus.length > 5
  const rowHeight = Math.max(48, height ?? menuSize.height ?? 48)
  const rows = (
    <ScrollView keyboardShouldPersistTaps="always" bounces={false} style={{ flexGrow: 0 }}
      contentContainerStyle={[menuStyles.list, { paddingTop: 7 }]}>
      {menus.map(menu => {
        const selected = activeId != null ? menu.action === activeId : undefined
        return (
          <View key={menu.action}>
            {(menu.action === 'remove' || menu.action === 'delete') && (
              <View style={[menuStyles.separator, { backgroundColor: colors.divider }]} />
            )}
            <MenuRow action={menu.action} label={menu.label} disabled={menu.disabled} selected={selected}
              center={center} height={rowHeight} fontSize={fontSize}
              onPress={() => {
                if (selected || menu.disabled) return
                onPress(menu)
                onHide()
              }} />
          </View>
        )
      })}
    </ScrollView>
  )
  if (sheet) return (
    <MenuStage>
      <MenuSurface>
        <MenuHeader song={song} title={title} close={onHide} />
        <View style={[menuStyles.separator, { backgroundColor: colors.divider, marginVertical: 0, marginHorizontal: 21 }]} />
        {rows}
      </MenuSurface>
    </MenuStage>
  )

  // Measure against the modal window. Pin the near edge even when labels wrap.
  const edge = 10
  const menuWidth = Math.min(window.width - edge * 2, Math.max(218, width ?? menuSize.width ?? 0))
  const left = Math.max(edge, Math.min(button.x, window.width - edge - menuWidth))
  const top = Math.max(status + edge, button.y + button.h + 5)
  const bottom = Math.max(edge, window.height - button.y + 5)
  const below = window.height - top - edge
  const above = window.height - bottom - status - edge
  const down = below >= menus.length * rowHeight + 18 || below >= above
  if (Math.max(above, below) < 100) return <MenuStage centered><MenuSurface compact>{rows}</MenuSurface></MenuStage>
  return (
    <MenuSurface compact style={{
      position: 'absolute', left, width: menuWidth, maxWidth: menuWidth, borderRadius: 21,
      ...(down ? { top, maxHeight: below } : { bottom, maxHeight: above }),
    }}>
      {rows}
    </MenuSurface>
  )
}

export interface MenuProps<M extends Menus = Menus> {
  menus: M
  song?: LX.Music.MusicInfo | null
  title?: string
  onPress: (menu: M[number]) => void
  onHide?: () => void
  width?: number
  height?: number
  fontSize?: number
  center?: boolean
  activeId?: M[number]['action'] | null
}

export interface MenuType {
  show: (position: Position, menuSize?: MenuSize) => void
  hide: () => void
}

const Component = <M extends Menus>(
  { song, title, menus, width, height, activeId, onHide, onPress, fontSize, center }: MenuProps<M>,
  ref: Ref<MenuType>
) => {
  const modalRef = useRef<ModalType>(null)
  const [position, setPosition] = useState<Position>({ w: 0, h: 0, x: 0, y: 0 })
  const [menuSize, setMenuSize] = useState<MenuSize>({})
  const hide = () => {
    modalRef.current?.setVisible(false)
  }
  useImperativeHandle(ref, () => ({
    show(newPosition, menuSize) {
      setPosition(newPosition)
      setMenuSize(menuSize ?? {})
      modalRef.current?.setVisible(true)
    },
    hide() {
      hide()
    },
  }))

  return (
    <Modal bgColor={menuScrim} onHide={onHide} ref={modalRef}>
      <Menu
        song={song}
        title={title}
        menus={menus}
        width={width}
        height={height}
        activeId={activeId}
        buttonPosition={position}
        menuSize={menuSize}
        onPress={onPress}
        onHide={hide}
        fontSize={fontSize}
        center={center}
      />
    </Modal>
  )
}

export default forwardRef(Component) as <M extends Menus>(
  p: MenuProps<M> & { ref?: Ref<MenuType> }
) => JSX.Element | null
