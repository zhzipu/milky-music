import { View } from 'react-native'
import Button from '@/components/common/Button'
import Text from '@/components/common/Text'
import { createStyle, toast } from '@/utils/tools'
import { useMenuColors } from '@/components/common/MenuSurface'
import { useMusicExistsList } from '@/store/list/hook'

export default ({
  listInfo,
  onPress,
  musicInfo,
  width,
}: {
  listInfo: LX.List.MyListInfo
  onPress: (listInfo: LX.List.MyListInfo) => void
  musicInfo: LX.Music.MusicInfo
  width: number
}) => {
  const colors = useMenuColors()
  const isExists = useMusicExistsList(listInfo, musicInfo)

  const handlePress = () => {
    if (isExists) {
      toast(global.i18n.t('list_add_tip_exists'))
      return
    }
    onPress(listInfo)
  }

  return (
    <View style={{ ...styles.listItem, width }}>
      <Button
        style={{
          ...styles.button,
          backgroundColor: colors.inset,
          opacity: isExists ? 0.4 : 1,
        }}
        onPress={handlePress}
      >
        <Text numberOfLines={1} size={14} color={colors.text}>
          {listInfo.name}
        </Text>
      </Button>
    </View>
  )
}

export const styles = createStyle({
  listItem: {
    // width: '50%',
    paddingRight: 13,
    // backgroundColor: 'rgba(0,0,0,0.2)',
  },
  button: {
    minHeight: 46,
    paddingLeft: 10,
    paddingRight: 10,
    marginBottom: 10,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
  },
})
