import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import Text from '@/components/common/Text'
import { MenuRow } from '@/components/common/MenuSurface'
import { batchDownload } from '@/core/download'
import { getLastSelectQuality, saveLastSelectQuality } from '@/utils/data'

export interface BatchDownloadModalType {
  show: (list: LX.Music.MusicInfo[]) => void
}

const qualityList: Array<{ id: LX.Quality; name: string }> = [
  { id: '128k', name: '128k' },
  { id: '320k', name: '320k' },
  { id: 'flac', name: 'FLAC' },
  { id: 'hires', name: 'Hi-Res' },
  { id: 'atmos', name: 'Atmos' },
  { id: 'atmos_plus', name: 'Atmos Plus' },
  { id: 'master', name: 'Master' },
]

export default forwardRef<BatchDownloadModalType, { onConfirm?: () => void }>(
  ({ onConfirm }, ref) => {
    const alertRef = useRef<ConfirmAlertType>(null)
    const selectedListRef = useRef<LX.Music.MusicInfo[]>([])
    const [visible, setVisible] = useState(false)
    const [selectedQuality, setSelectedQuality] = useState<LX.Quality>('128k')

    useImperativeHandle(ref, () => ({
      show(list) {
        selectedListRef.current = list
        void getLastSelectQuality().then(quality => {
          if (qualityList.some(item => item.id === quality)) setSelectedQuality(quality)
        })
        if (visible) alertRef.current?.setVisible(true)
        else setVisible(true)
      },
    }))

    useEffect(() => {
      if (visible) alertRef.current?.setVisible(true)
    }, [visible])

    const title = useMemo(() => {
      return `批量下载 ${selectedListRef.current.length} 首歌曲`
    }, [visible])

    const handleConfirm = async() => {
      alertRef.current?.setVisible(false)
      void saveLastSelectQuality(selectedQuality)
      void batchDownload(selectedListRef.current, selectedQuality)
      onConfirm?.()
    }

    return visible ? (
      <ConfirmAlert
        ref={alertRef}
        onConfirm={handleConfirm}
        onHide={() => setVisible(false)}
      >
        <Text size={18} style={{ fontWeight: '700', marginBottom: 6 }}>{title}</Text>
        <Text size={13} style={{ marginBottom: 12 }}>优先使用所选音质，实际音质以各音源可用版本为准。</Text>
        {qualityList.map(item => (
          <MenuRow key={item.id} selected={selectedQuality === item.id} label={item.name} onPress={() => setSelectedQuality(item.id)} />
        ))}
      </ConfirmAlert>
    ) : null
  }
)
