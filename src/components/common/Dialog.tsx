import { useImperativeHandle, forwardRef, useRef } from 'react'
import { View } from 'react-native'
import Modal, { type ModalType } from './Modal'
import { MenuHeader, MenuSurface, menuScrim } from './MenuSurface'
import { useKeyboard } from '@/utils/hooks'
import { useStatusbarHeight } from '@/store/common/hook'

export interface DialogProps {
  onHide?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  title?: React.ReactNode
  children: React.ReactNode | React.ReactNode[]
  height?: number | `${number}%`
}

export interface DialogType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<DialogType, DialogProps>(
  (
    {
      onHide,
      keyHide = true,
      bgHide = true,
      closeBtn = true,
      title = '',
      children,
      height,
    }: DialogProps,
    ref
  ) => {
    const { keyboardShown, keyboardHeight } = useKeyboard()
    const status = useStatusbarHeight()
    const modalRef = useRef<ModalType>(null)
    const close = () => modalRef.current?.setVisible(false)
    useImperativeHandle(ref, () => ({
      setVisible: visible => modalRef.current?.setVisible(visible),
    }))

    return (
      <Modal ref={modalRef} onHide={onHide} keyHide={keyHide} bgHide={bgHide} bgColor={menuScrim}>
        <View style={{
          flex: 1, alignItems: 'center', paddingTop: status,
          paddingBottom: keyboardShown ? keyboardHeight : 0,
          justifyContent: 'center',
        }}>
          <MenuSurface style={{ width: '90%', height }}>
            <MenuHeader title={title} close={closeBtn ? close : undefined} />
            {children}
          </MenuSurface>
        </View>
      </Modal>
    )
  }
)
