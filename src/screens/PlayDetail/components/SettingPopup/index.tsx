import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { usePlayMusicInfo, usePlayerMusicInfo } from '@/store/player/hook'
import commonState from '@/store/common/state'
import { navigations } from '@/navigation'
import { getSP } from '@/theme/spotify/tokens'
import { MenuHeader, MenuStage, MenuSurface, menuScrim } from '@/components/common/MenuSurface'
import MusicDownloadModal, { type MusicDownloadModalType } from '@/screens/Home/Views/Mylist/MusicList/MusicDownloadModal'
import MenuAction from './MenuAction'
import SettingLyricProgress from './settings/SettingLyricProgress'
import SettingVolume from './settings/SettingVolume'
import SettingLrcFontSize from './settings/SettingLrcFontSize'
import SettingLrcAlign from './settings/SettingLrcAlign'
import SettingTimeoutExit from './settings/SettingTimeoutExit'

export interface SettingPopupProps {
  direction: 'vertical' | 'horizontal'
}

export interface SettingPopupType {
  show: () => void
}

const TrackHeader = ({ song, close }: { song: LX.Music.MusicInfo | null, close: () => void }) => {
  const t = useI18n()
  const current = usePlayerMusicInfo()
  const cover = current.id === song?.id ? current.pic : undefined
  return <MenuHeader title={t('play_detail_setting_title')} song={song} cover={cover} close={close} />
}

export default forwardRef<SettingPopupType, SettingPopupProps>(({ direction }, ref) => {
  const [visible, setVisible] = useState(false)
  const downloadRef = useRef<MusicDownloadModalType>(null)
  const t = useI18n()
  const { isDark } = useTheme()
  const { colors } = getSP(isDark)
  const { musicInfo } = usePlayMusicInfo()
  const song = musicInfo && 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo
  const canDownload = !!song && song.source !== 'local'
  const canComment = !!song && song.source !== 'local' && song.source !== 'git'

  useImperativeHandle(ref, () => ({ show: () => setVisible(true) }), [])
  const close = () => setVisible(false)
  const download = () => {
    if (!song || !canDownload) return
    close()
    // 先卸载菜单窗口，避免 Android 同时打开两个弹窗。
    requestAnimationFrame(() => downloadRef.current?.show(song))
  }
  const comment = () => {
    const ids = commonState.componentIds
    const id = ids[ids.length - 1]?.id
    if (!id || !canComment) return
    close()
    navigations.pushCommentScreen(id)
  }

  return (
    <>
      {visible && (
        <Modal transparent statusBarTranslucent animationType="fade" onRequestClose={close}>
          <Pressable accessible={false} style={[StyleSheet.absoluteFill, { backgroundColor: menuScrim }]} onPress={close} />
          <MenuStage>
            <MenuSurface style={{ maxWidth: 464 }}>
              <TrackHeader song={song} close={close} />
              <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
                <View style={styles.actions}>
                  <MenuAction icon="download" label={t('download')} onPress={download} disabled={!canDownload} />
                  <MenuAction icon="comment" label={t('play_detail_comments')} onPress={comment} disabled={!canComment} />
                  <SettingTimeoutExit />
                </View>
                <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                <SettingVolume />
                <SettingLrcFontSize direction={direction} />
                <SettingLrcAlign />
                <SettingLyricProgress />
              </ScrollView>
            </MenuSurface>
          </MenuStage>
        </Modal>
      )}
      <MusicDownloadModal ref={downloadRef} onDownloadInfo={() => {}} />
    </>
  )
})

const styles = StyleSheet.create({
  content: { paddingHorizontal: 22, paddingBottom: 14 },
  actions: { flexDirection: 'row', marginHorizontal: -10, marginBottom: 13 },
  divider: { height: StyleSheet.hairlineWidth, marginBottom: 17 },
})
