import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react'
import { ScrollView } from 'react-native'

import { MenuRow, menuStyles } from '@/components/common/MenuSurface'
import Popup, { type PopupType } from '@/components/common/Popup'
import LyricMatchModal, { type LyricMatchModalType } from '@/components/LyricMatchModal'
import LyricAutoAlign, { type LyricAutoAlignType } from '@/components/LyricAutoAlign'

export interface LyricMenuType {
  show: () => void
}

export interface LyricMenuProps {
  /** 选择「调节歌词」：由歌词组件自己进入调节模式 */
  onAdjust: () => void
}

/**
 * 长按歌词呼出的操作面板：匹配歌词 / 自动识别 / 调节歌词。
 */
export default forwardRef<LyricMenuType, LyricMenuProps>(({ onAdjust }, ref) => {
  const popupRef = useRef<PopupType>(null)
  const matchModalRef = useRef<LyricMatchModalType>(null)
  const autoAlignRef = useRef<LyricAutoAlignType>(null)
  const [visible, setVisible] = useState(false)

  useImperativeHandle(ref, () => ({
    show() {
      if (visible) {
        popupRef.current?.setVisible(true)
        return
      }
      setVisible(true)
      requestAnimationFrame(() => {
        popupRef.current?.setVisible(true)
      })
    },
  }))

  const handleHide = useCallback(() => {
    setVisible(false)
  }, [])

  // 先收面板再干活，避免两个 Modal 同帧切换在部分机型上显示为空
  const closeMenuThen = useCallback((open: () => void) => {
    popupRef.current?.setVisible(false)
    setVisible(false)
    setTimeout(open, 180)
  }, [])

  const handleMatch = useCallback(() => {
    closeMenuThen(() => {
      matchModalRef.current?.show()
    })
  }, [closeMenuThen])

  const handleAutoAlign = useCallback(() => {
    closeMenuThen(() => {
      autoAlignRef.current?.show()
    })
  }, [closeMenuThen])

  const handleAdjust = useCallback(() => {
    closeMenuThen(onAdjust)
  }, [closeMenuThen, onAdjust])

  return (
    <>
      {visible ? (
        <Popup
          ref={popupRef}
          title="歌词"
          onHide={handleHide}
        >
          <ScrollView contentContainerStyle={menuStyles.list}>
            <MenuRow action="search" label="匹配歌词" detail="从其他音源搜索并替换歌词" onPress={handleMatch} />
            <MenuRow action="similarSongs" label="自动识别" detail="听一遍当前歌曲，自动生成歌词时间轴" onPress={handleAutoAlign} />
            <MenuRow action="adjust" label="调节歌词" detail="上下拖动歌词，对齐播放进度" onPress={handleAdjust} />
          </ScrollView>
        </Popup>
      ) : null}
      <LyricMatchModal ref={matchModalRef} />
      <LyricAutoAlign ref={autoAlignRef} />
    </>
  )
})
