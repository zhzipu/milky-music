import { forwardRef, useImperativeHandle, useRef } from 'react'
import { View, ScrollView } from 'react-native'
import Dialog, { type DialogType } from './Dialog'
import Button from './Button'
import { menuStyles, useMenuColors } from './MenuSurface'
import { useI18n } from '@/lang/index'
import Text from './Text'

export interface ConfirmAlertProps {
  onCancel?: () => void
  onHide?: () => void
  onConfirm?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  title?: string
  text?: string
  cancelText?: string
  confirmText?: string
  showConfirm?: boolean
  disabledConfirm?: boolean
  reverseBtn?: boolean
  children?: React.ReactNode | React.ReactNode[]
}

export interface ConfirmAlertType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<ConfirmAlertType, ConfirmAlertProps>(
  (
    {
      onHide,
      onCancel,
      onConfirm = () => {},
      keyHide,
      bgHide,
      closeBtn,
      title = '',
      text = '',
      cancelText = '',
      confirmText = '',
      showConfirm = true,
      disabledConfirm = false,
      children,
      reverseBtn = false,
    }: ConfirmAlertProps,
    ref
  ) => {
    const colors = useMenuColors()
    const t = useI18n()

    const dialogRef = useRef<DialogType>(null)

    useImperativeHandle(ref, () => ({
      setVisible(visible: boolean) {
        dialogRef.current?.setVisible(visible)
      },
    }))

    const handleCancel = () => {
      onCancel?.()
      dialogRef.current?.setVisible(false)
    }

    return (
      <Dialog
        onHide={onHide}
        keyHide={keyHide}
        bgHide={bgHide}
        closeBtn={closeBtn}
        title={title}
        ref={dialogRef}
      >
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 4, paddingBottom: 10 }}
          keyboardShouldPersistTaps="always">
          {children ?? <Text size={16} color={colors.text}>{text}</Text>}
        </ScrollView>
        <View style={[menuStyles.footer, reverseBtn && { flexDirection: 'row-reverse' }]}>
          <Button accessibilityRole="button" style={[menuStyles.button, { backgroundColor: colors.inset }]} onPress={handleCancel}>
            <Text style={{ fontWeight: '600' }} color={colors.text}>{cancelText || t('cancel')}</Text>
          </Button>
          {showConfirm && (
            <Button accessibilityRole="button" style={[menuStyles.button, { backgroundColor: colors.text }]}
              onPress={onConfirm} disabled={disabledConfirm}>
              <Text style={{ fontWeight: '700' }} color={colors.paper}>{confirmText || t('confirm')}</Text>
            </Button>
          )}
        </View>
      </Dialog>
    )
  }
)
