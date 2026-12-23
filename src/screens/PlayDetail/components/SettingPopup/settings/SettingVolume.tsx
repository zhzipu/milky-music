import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { setVolume } from '@/plugins/player'
import SettingSlider from './SettingSlider'

export default function SettingVolume() {
  const volume = useSettingValue('player.volume')
  const t = useI18n()
  return (
    <SettingSlider
      label={t('play_detail_setting_volume')} value={Math.round(volume * 100)} min={0} max={100} step={1}
      onPreview={value => { void setVolume(value / 100) }}
      onCommit={value => updateSetting({ 'player.volume': value / 100 })}
    />
  )
}
