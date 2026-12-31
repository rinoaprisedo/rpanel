import { cn } from '../../utils/cn'
import { TYPES } from './SiteCard'

function TypePicker({ value, onChange }) {
  return (
    <div>
      <span className="mb-1 block font-mono text-[11px] text-text-tertiary">Type</span>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(TYPES).map(([k, T]) => (
          <button type="button" key={k} onClick={() => onChange(k)} aria-pressed={value === k} className={cn('flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors', value === k ? 'border-primary bg-primary/5' : 'border-surface-border hover:border-surface-border-hover')}>
            <span className="flex h-8 w-8 items-center justify-center rounded-md" style={{ backgroundColor: `${T.color}22`, color: T.color }}><T.icon size={16} /></span>
            <span className="text-[13px] font-semibold text-text-primary">{T.label}</span>
            <span className="text-[11px] leading-4 text-text-tertiary">{T.desc}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default TypePicker
