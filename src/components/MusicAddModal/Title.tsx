import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'

export default ({ musicInfo, isMove }: { musicInfo: LX.Music.MusicInfo; isMove: boolean }) => {
  const theme = useTheme()
  const t = useI18n()
  return (
    <Text style={{ fontWeight: '700' }} size={17}>
      {t(isMove ? 'list_add_title_first_move' : 'list_add_title_first_add')}{' '}
      <Text color={theme['c-primary-font']}>{musicInfo.name}</Text> {t('list_add_title_last')}
    </Text>
  )
}
