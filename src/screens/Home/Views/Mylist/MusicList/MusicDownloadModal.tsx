import { useState, useEffect, useRef, useImperativeHandle, forwardRef } from 'react'
import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import Text from '@/components/common/Text'
import { MenuRow } from '@/components/common/MenuSurface'
import { getLastSelectQuality, saveLastSelectQuality } from '@/utils/data'
import { addTask as addDownloadTask } from '@/core/download';
import {fetchAndApplyDetailedQuality} from "@/utils/musicSdk/wy/musicDetail.js";

interface PositionInputType {
  getText: () => string
  setText: (text: string) => void
  focus: () => void
}

export interface SelectInfo {
  musicInfo: LX.Music.MusicInfo
  selectedList: LX.Music.MusicInfo[]
  index: number
  listId: string
  single: boolean
}
const initSelectInfo = {}

interface MusicDownloadModalProps {
  onDownloadInfo: (info: LX.Music.MusicInfo) => void
}

export interface MusicDownloadModalType {
  show: (info: LX.Music.MusicInfo) => void
}


export default forwardRef<MusicDownloadModalType, MusicDownloadModalProps>(
  ({ onDownloadInfo }, ref) => {
    const alertRef = useRef<ConfirmAlertType>(null)
    const [title, setTitle] = useState('')
    const selectedInfo = useRef<LX.Music.MusicInfo>(initSelectInfo as LX.Music.MusicInfo)
    const [selectedQuality, setSelectedQuality] = useState<LX.Quality>('128k')
    const [playQualityList, setPlayQualityList] = useState<MusicOption[]>([])
    const [visible, setVisible] = useState(false)

    interface QualityMap {
      [key: string]: MusicOption
    }

    // 新增 useEffect 来处理音质选择逻辑
    useEffect(() => {
      if (!visible || !playQualityList.length) return

      const applyLastQuality = async() => {
        const lastQuality = await getLastSelectQuality()
        const qualityExists = playQualityList.some(q => q.id === lastQuality)
        if (qualityExists) {
          setSelectedQuality(lastQuality)
        } else {
          setSelectedQuality(playQualityList[0].id) // 降级到第一个可用音质
        }
      }

      void applyLastQuality()
    }, [visible, playQualityList]) // 依赖于弹窗可见性和音质列表

    const calcQualitys = (musicInfo: LX.Music.MusicInfo) => {
      const map = new Map()

      map.set('128k', global.i18n.t('128k'))
      map.set('320k', global.i18n.t('320k'))
      map.set('flac', global.i18n.t('flac'))
      map.set('hires', global.i18n.t('hires'))
      map.set('atmos', global.i18n.t('atmos'))
      map.set('atmos_plus', global.i18n.t('atmos_plus'))
      map.set('master', global.i18n.t('master'))

      const qualitys = musicInfo.source === 'local' ? [] : musicInfo.meta.qualitys
      if (!qualitys?.length) {
        setPlayQualityList([{ id: '128k', key: 'default', name: '音源默认音质' }])
        return
      }

      const qualityMap: QualityMap = {}
      for (const element of qualitys) {
        const temp: MusicOption = {
          id: element.type,
          name: map.has(element.type) ? map.get(element.type) : '未知',
          size: element.size,
          key: element.type,
        }
        qualityMap[element.type] = temp
      }
      setPlayQualityList(Object.values(qualityMap))
    }

    useImperativeHandle(ref, () => ({
      async show(info) {
        selectedInfo.current = info
        setTitle(global.i18n.t('download_music_title', { name: info.name, artist: info.singer }))
        // 先计算并触发音质列表状态更新
        calcQualitys(info)

        // 然后显示弹窗
        if (visible) {
          alertRef.current?.setVisible(true)
        } else {
          setVisible(true)
        }

        if (info.source === 'wy' && !info.meta._full) {
          const detailedInfo = await fetchAndApplyDetailedQuality(info as LX.Music.MusicInfoOnline);

          if (selectedInfo.current === info && detailedInfo.meta._full) {
            selectedInfo.current = detailedInfo;
            calcQualitys(detailedInfo);
          }
        }
      },
    }))

    // 当弹窗组件首次挂载或重新变为可见时，显示内部Dialog
    useEffect(() => {
      if (visible) {
        alertRef.current?.setVisible(true)
      }
    }, [visible])

    const handleDownloadMusic = async() => {
      void saveLastSelectQuality(selectedQuality)
      alertRef.current?.setVisible(false)
      addDownloadTask(selectedInfo.current, selectedQuality)
    }

    interface MusicOption {
      id: LX.Quality
      name: string
      size?: string | null
      key?: string
    }

    return visible ? (
      <ConfirmAlert
        ref={alertRef}
        onConfirm={handleDownloadMusic}
        onHide={() => setVisible(false) } // 隐藏时卸载组件
      >
        <Text size={17} style={{ fontWeight: '700', marginBottom: 12 }} numberOfLines={2}>{title}</Text>
        {playQualityList.map(item => (
          <MenuRow key={item.key} label={item.name} detail={item.size || undefined}
            selected={selectedQuality === item.id} onPress={() => setSelectedQuality(item.id)} />
        ))}
      </ConfirmAlert>
    ) : null
  }
)
