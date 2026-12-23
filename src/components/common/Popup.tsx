import { useImperativeHandle, forwardRef, useRef } from 'react'
import { View, useWindowDimensions } from 'react-native'
import Modal, { type ModalType } from './Modal'
import { MenuHeader, MenuSurface, menuScrim } from './MenuSurface'
import { useKeyboard } from '@/utils/hooks'
import { useStatusbarHeight } from '@/store/common/hook'

export interface PopupProps {
  onHide?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  position?: 'top' | 'left' | 'right' | 'bottom'
  title?: string
  panelBackgroundColor?: string
  children: React.ReactNode
}

export interface PopupType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<PopupType, PopupProps>(
  (
    {
      onHide = () => {},
      keyHide = true,
      bgHide = true,
      closeBtn = true,
      position = 'bottom',
      title = '',
      panelBackgroundColor,
      children,
    }: PopupProps,
    ref
  ) => {
    const { keyboardShown, keyboardHeight } = useKeyboard()
    const status = useStatusbarHeight()
    const { width } = useWindowDimensions()
    const modalRef = useRef<ModalType>(null)
    const close = () => modalRef.current?.setVisible(false)
    useImperativeHandle(ref, () => ({
      setVisible: visible => modalRef.current?.setVisible(visible),
    }))
    const side = position === 'left' || position === 'right'
    const start = position === 'left' || position === 'top'

    return (
      <Modal ref={modalRef} onHide={onHide} keyHide={keyHide} bgHide={bgHide} bgColor={menuScrim}>
        <View style={{
          flex: 1, alignItems: 'center', paddingTop: status,
          paddingBottom: keyboardShown ? keyboardHeight : 0,
          flexDirection: side ? 'row' : 'column', justifyContent: !side && width >= 600 ? 'center' : start ? 'flex-start' : 'flex-end',
          paddingHorizontal: 10,
        }}>
          <MenuSurface style={[
            { maxWidth: 620, marginVertical: 12 },
            side && { width: '78%', height: '94%', maxHeight: '94%' },
            panelBackgroundColor ? { backgroundColor: panelBackgroundColor } : null,
          ]}>
            <MenuHeader title={title} close={closeBtn ? close : undefined} />
            {children}
          </MenuSurface>
        </View>
      </Modal>
    )
  }
)
