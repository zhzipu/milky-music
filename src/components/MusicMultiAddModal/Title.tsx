import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'

export default ({
  selectedList,
  isMove,
}: {
  selectedList: LX.Music.MusicInfo[]
  isMove: boolean
}) => {
  const theme = useTheme()
  const t = useI18n()
  return (
    <Text style={{ fontWeight: '700' }} size={17}>
      {t(isMove ? 'list_multi_add_title_first_move' : 'list_multi_add_title_first_add')}{' '}
      <Text color={theme['c-primary-font']} size={16}>
        {selectedList.length}
      </Text>{' '}
      {t('list_multi_add_title_last')}
    </Text>
  )
}
