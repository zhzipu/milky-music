import { View } from 'react-native'
import { MenuSurface, menuScrim } from '@/components/common/MenuSurface'

export default ({ children }: { children: React.ReactNode }) => (
  <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: menuScrim }}>
    <MenuSurface style={{ width: '90%', paddingTop: 18 }}>{children}</MenuSurface>
  </View>
)
