import { useState } from 'react'
import toast from 'react-hot-toast'
import { Folders, X } from 'lucide-react'
import Button from './ui/Button'
import Checkbox from './ui/Checkbox'
import ConfirmDialog from './ui/ConfirmDialog'
import AssignGroup from '../pages/groups/AssignGroup'
import usePermission from '../hooks/usePermission'
import { runBulk } from '../utils/bulk'

const btn = '!h-8 !px-3 !text-xs'

// Select-all plus bulk actions for a list. `picked` must only hold items that are visible under the
// current filter, so nothing hidden is ever changed.
//   group:   { kind, refOf } enables "Set group"
//   actions: [{ key, label, icon, danger, show, only, emptyHint, doing, done, message, detail, extra, onOpen, run }]
//            only(item) = which picked items the action applies to; every action asks for confirmation first.
export default function BulkBar({ noun, shown, picked, idOf, labelOf, group, actions, onSelect, onDone }) {
  const { canEdit } = usePermission()
  const [dialog, setDialog] = useState(null) // { key, items }
  const [assign, setAssign] = useState(null)
  const [progress, setProgress] = useState(null) // { done, total } while running

  const count = (n) => `${n} ${noun}${n === 1 ? '' : 's'}`
  const all = picked.length > 0 && picked.length === shown.length
  const action = actions.find((a) => a.key === dialog?.key)

  const run = async () => {
    const { items } = dialog
    setProgress({ done: 0, total: items.length })
    const failed = await runBulk(items, action.run, (done, total) => setProgress({ done, total }))
    setProgress(null)
    setDialog(null)
    const ok = items.length - failed.length
    if (ok) toast.success(`${count(ok)} ${action.done}`)
    if (failed.length) toast.error(`${count(failed.length)} failed. ${labelOf(failed[0].item)}: ${failed[0].message}`, { duration: 8000 })
    onSelect(failed.map((f) => idOf(f.item))) // failed ones stay ticked for a retry
    onDone()
  }

  return (
    <>
      <div className="sticky top-[64px] z-10 flex min-h-[46px] flex-wrap items-center gap-2 border border-surface-border bg-surface-card px-3.5 py-1.5 lg:top-0">
        <label className="mr-1 flex cursor-pointer select-none items-center gap-2.5 text-[13px] text-text-secondary">
          <Checkbox
            aria-label={`Select all ${noun}s`}
            checked={all}
            indeterminate={!all && picked.length > 0}
            onChange={() => onSelect(all ? [] : shown.map(idOf))}
          />
          {picked.length ? `${picked.length} selected` : 'Select all'}
        </label>
        {picked.length > 0 && (
          <>
            {canEdit('groups') && (
              <Button variant="secondary" className={btn} onClick={() => setAssign({ kind: group.kind, refs: picked.map(group.refOf), label: count(picked.length) })}><Folders size={13} />Set group</Button>
            )}
            {actions.filter((a) => a.show).map((a) => {
              const items = a.only ? picked.filter(a.only) : picked
              return (
                <Button key={a.key} variant={a.danger ? 'danger' : 'secondary'} className={btn} disabled={!items.length} title={items.length ? undefined : a.emptyHint}
                  onClick={() => { a.onOpen?.(); setDialog({ key: a.key, items }) }}><a.icon size={13} />{a.label}</Button>
              )
            })}
            <button onClick={() => onSelect([])} aria-label="Clear selection" title="Clear selection" className="ml-auto p-1.5 text-text-tertiary hover:text-text-primary"><X size={15} /></button>
          </>
        )}
      </div>

      <AssignGroup target={assign} onClose={() => setAssign(null)} onSaved={() => onSelect([])} />

      <ConfirmDialog
        open={!!dialog}
        onClose={() => !progress && setDialog(null)}
        onConfirm={run}
        loading={!!progress}
        variant={action?.danger ? 'danger' : 'primary'}
        title={`${action?.label} ${count(dialog?.items.length || 0)}?`}
        confirmLabel={action?.label}
        loadingLabel={`${action?.doing} ${progress?.done || 0}/${progress?.total || 0}…`}
        message={
          <span className="block space-y-3">
            <span className="block">{action?.message}</span>
            <span className="block max-h-44 overflow-y-auto border border-surface-border px-3 py-2 font-mono text-xs leading-6 text-text-primary">
              {dialog?.items.map((it) => <span key={idOf(it)} className="block break-all">{labelOf(it)}{action?.detail?.(it)}</span>)}
            </span>
            {dialog && action?.extra?.(dialog.items, !!progress)}
          </span>
        }
      />
    </>
  )
}
