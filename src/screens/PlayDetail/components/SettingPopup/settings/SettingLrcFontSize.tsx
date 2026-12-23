import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import SettingSlider from './SettingSlider'

export default function SettingLrcFontSize({ direction }: { direction: 'horizontal' | 'vertical' }) {
  const key = direction === 'horizontal' ? 'playDetail.horizontal.style.lrcFontSize' : 'playDetail.vertical.style.lrcFontSize'
  const size = useSettingValue(key)
  const t = useI18n()
  return (
    <SettingSlider
      label={t('play_detail_setting_lrc_font_size')} value={size} min={100} max={300} step={2}
      onCommit={value => updateSetting({ [key]: value })}
    />
  )
}
