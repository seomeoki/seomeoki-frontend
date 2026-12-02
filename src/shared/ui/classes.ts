import buttonStyles from './Button.module.css'
import iconButtonStyles from './IconButton.module.css'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost'

// 링크를 버튼 모양으로 그릴 때 쓴다
export function buttonClass(variant: ButtonVariant = 'primary') {
  return `${buttonStyles.button} ${buttonStyles[variant]}`
}

export const iconButtonClass = iconButtonStyles.iconButton
