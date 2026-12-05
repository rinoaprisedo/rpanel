import { DEFAULT_COLOR } from './useGroups'

export default function GroupBadge({ group, className = '' }) {
  if (!group) return null
  const c = group.color || DEFAULT_COLOR
  return (
    <span className={`inline-flex max-w-[10rem] items-center gap-1 truncate rounded px-1.5 py-px text-[11px] font-medium ${className}`} style={{ backgroundColor: `${c}22`, color: c }} title={`Group: ${group.name}`}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: c }} />
      <span className="truncate">{group.name}</span>
    </span>
  )
}
