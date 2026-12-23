import { useRef } from 'react'
import TimeoutExitEditModal, { type TimeoutExitEditModalType, useTimeInfo } from '@/components/TimeoutExitEditModal'
import { useTimeoutExitTimeInfo } from '@/core/player/timeoutExit'
import { useI18n } from '@/lang'
import MenuAction from '../MenuAction'

export default function SettingTimeoutExit() {
  const t = useI18n()
  const modalRef = useRef<TimeoutExitEditModalType>(null)
  const timeInfo = useTimeInfo()
  const { time } = useTimeoutExitTimeInfo()
  const label = timeInfo.active && time > 0
    ? `${Math.ceil(time / 60)} ${t('timeout_exit_min')}`
    : t('play_detail_setting_timeout_exit')

  return (
    <>
      <MenuAction icon="timer" label={label} onPress={() => modalRef.current?.show()} />
      <TimeoutExitEditModal ref={modalRef} timeInfo={timeInfo} />
    </>
  )
}
