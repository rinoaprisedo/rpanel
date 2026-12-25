import { cn } from '../../utils/cn'

const variants = {
  primary: 'border border-primary bg-primary text-on-primary hover:opacity-[.86]',
  secondary: 'border border-text-primary bg-surface-card text-text-primary hover:bg-text-primary hover:text-surface-bg',
  danger: 'border border-danger bg-danger text-white hover:opacity-[.88]',
  ghost: 'bg-transparent text-text-primary hover:bg-surface-hover',
}

function Button({ variant = 'primary', className, children, disabled, ...props }) {
  return (
    <button
      disabled={disabled}
      className={cn(
        'inline-flex h-[38px] items-center justify-center gap-2 whitespace-nowrap px-[18px] text-[14px] font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export default Button
