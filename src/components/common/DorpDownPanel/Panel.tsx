import { useRef, useImperativeHandle, forwardRef, useState } from 'react'
import { useWindowDimensions } from 'react-native'
import Modal, { type ModalType } from '@/components/common/Modal'
import { MenuSurface, menuScrim } from '../MenuSurface'
import type { Position } from '../Menu'

export interface PanelProps {
  onHide?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  title?: string
  children: React.ReactNode | React.ReactNode[]
}

export interface PanelType {
  show: (position: Position) => void
  hide: () => void
}

export default forwardRef<PanelType, PanelProps>(({ onHide, keyHide, bgHide, children }, ref) => {
  const modalRef = useRef<ModalType>(null)
  const [position, setPosition] = useState<Position>({ w: 0, h: 0, x: 0, y: 0 })

  useImperativeHandle(ref, () => ({
    show(newPosition) {
      setPosition(newPosition)
      modalRef.current?.setVisible(true)
    },
    hide() {
      modalRef.current?.setVisible(false)
    },
  }))

  const window = useWindowDimensions()
  const width = Math.min(520, window.width - 20)
  const above = position.y > window.height / 2
  const anchor = Math.max(10, above ? window.height - position.y + 6 : position.y + position.h + 6)
  return (
    <Modal
      ref={modalRef}
      onHide={onHide}
      bgColor={menuScrim}
      keyHide={keyHide}
      bgHide={bgHide}
    >
      <MenuSurface compact style={{
        position: 'absolute', left: (window.width - width) / 2, width, borderRadius: 21,
        maxHeight: Math.max(80, window.height - anchor - 32),
        ...(above ? { bottom: anchor } : { top: anchor }),
      }}>
        {children}
      </MenuSurface>
    </Modal>
  )
})
