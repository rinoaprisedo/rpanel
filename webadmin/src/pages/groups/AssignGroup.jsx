import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import Modal from '../../components/ui/Modal'
import Button from '../../components/ui/Button'
import { cn } from '../../utils/cn'
import { assignGroup } from '../../api/groups'
import { runBulk } from '../../utils/bulk'
import useGroups, { DEFAULT_COLOR } from './useGroups'

// Pick the group of one item, or of several at once.
// target: { kind: 'website' | 'container' | 'folder' | 'cron', ref | refs, label }
export default function AssignGroup({ target, onClose, onSaved }) {
  const qc = useQueryClient()
  const { groups, groupOf } = useGroups()
  const [sel, setSel] = useState('')
  useEffect(() => {
    if (!target) return
    // Several items: preselect their group only when they all share it.
    const current = new Set((target.refs || [target.ref]).map((r) => groupOf(target.kind, r)?.uuid || ''))
    setSel(current.size === 1 ? [...current][0] : null)
  }, [target]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = useMutation({
    mutationFn: async () => {
      if (!target.refs) return assignGroup(target.kind, target.ref, sel)
      const failed = await runBulk(target.refs, (r) => assignGroup(target.kind, r, sel))
      if (failed.length) {
        qc.invalidateQueries({ queryKey: ['groups'] })
        throw new Error(`${failed.length} of ${target.refs.length} failed: ${failed[0].message}`)
      }
      return null
    },
    onSuccess: () => { toast.success('Group saved'); qc.invalidateQueries({ queryKey: ['groups'] }); onSaved?.(); onClose() },
    onError: (e) => toast.error(e.response?.data?.message || (target?.refs && e.message) || 'Operation failed'),
  })
  const opts = [{ uuid: '', name: 'No group', color: '' }, ...groups]
  return (
    <Modal open={!!target} onClose={onClose} title={`Group — ${target?.label || ''}`}>
      <div className="space-y-4">
        {groups.length === 0 && (
          <p className="rounded-md bg-surface-hover p-3 text-sm text-text-secondary">No group yet. Create one on the <Link to="/groups" className="font-medium text-primary hover:underline" onClick={onClose}>Groups</Link> page first.</p>
        )}
        <div className="max-h-72 space-y-1.5 overflow-auto">
          {opts.map((g) => (
            <button type="button" key={g.uuid || 'none'} onClick={() => setSel(g.uuid)} aria-pressed={sel === g.uuid} className={cn('flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors', sel === g.uuid ? 'border-primary bg-primary/5' : 'border-surface-border hover:border-surface-border-hover')}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: g.uuid ? g.color || DEFAULT_COLOR : 'transparent', border: g.uuid ? 'none' : '1.5px solid var(--color-text-tertiary, #999)' }} />
              <span className="min-w-0 flex-1 truncate font-medium text-text-primary">{g.name}</span>
              {g.uuid && <span className="text-xs text-text-tertiary">{(n => `${n} ${n === 1 ? 'item' : 'items'}`)(g.websites.length + g.containers.length + (g.folders?.length || 0) + (g.crons?.length || 0))}</span>}
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || sel === null}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        </div>
      </div>
    </Modal>
  )
}
