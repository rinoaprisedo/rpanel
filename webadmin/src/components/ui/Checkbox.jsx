import { Check, Minus } from 'lucide-react'
import { cn } from '../../utils/cn'

// Styled native checkbox (keeps keyboard/a11y behaviour). `indeterminate` shows a dash.
function Checkbox({ indeterminate = false, className, ...props }) {
  return (
    <span className={cn('relative inline-flex h-[18px] w-[18px] shrink-0', className)}>
      <input
        type="checkbox"
        ref={(el) => el && (el.indeterminate = indeterminate)}
        className="peer h-full w-full cursor-pointer appearance-none border border-surface-border-hover bg-surface-card transition-all duration-100 hover:border-primary checked:border-primary checked:bg-primary indeterminate:border-primary indeterminate:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      />
      {indeterminate ? (
        <Minus size={12} strokeWidth={3.5} className="pointer-events-none absolute inset-0 m-auto text-on-primary" />
      ) : (
        <Check
          size={12}
          strokeWidth={3.5}
          className="pointer-events-none absolute inset-0 m-auto scale-50 text-on-primary opacity-0 transition-all duration-100 peer-checked:scale-100 peer-checked:opacity-100"
        />
      )}
    </span>
  )
}

export default Checkbox
