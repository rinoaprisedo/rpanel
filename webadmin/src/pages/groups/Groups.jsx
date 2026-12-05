import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Pencil, Trash2, Globe, Container, X, Folders, ChevronDown } from 'lucide-react'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Skeleton from '../../components/ui/Skeleton'
import EmptyState from '../../components/ui/EmptyState'
import usePermission from '../../hooks/usePermission'
import { cn } from '../../utils/cn'
import { getWebsites } from '../../api/websites'
import { getContainers } from '../../api/docker'
import * as api from '../../api/groups'
import useGroups, { DEFAULT_COLOR } from './useGroups'

const errMsg = (e) => e.response?.data?.message || 'Operation failed'
const COLORS = ['#de0202', '#e8590c', '#f59f00', '#2f9e44', '#1baf7a', '#2a78d6', '#7048e8', '#d6336c', '#6b7280']
const emptyForm = { name: '', color: COLORS[5], note: '' }

function Dot({ running }) {
  return <span className={cn('h-2 w-2 shrink-0 rounded-full', running ? 'bg-success' : 'bg-danger')} title={running ? 'Running' : 'Stopped'} />
}

function Groups() {
  const qc = useQueryClient()
  const { canCreate, canEdit, canDelete } = usePermission()
  const { groups, isLoading } = useGroups()
  const sitesQ = useQuery({ queryKey: ['websites'], queryFn: getWebsites, retry: false })
  const ctrQ = useQuery({ queryKey: ['d-containers'], queryFn: getContainers, retry: false, refetchInterval: 15000 })
  const siteBy = useMemo(() => Object.fromEntries((sitesQ.data?.data || []).map((s) => [s.uuid, s])), [sitesQ.data])
  const ctrBy = useMemo(() => Object.fromEntries((ctrQ.data?.data || []).map((c) => [c.name, c])), [ctrQ.data])
  const [form, setForm] = useState(null)
  const [del, setDel] = useState(null)
  const [open, setOpen] = useState({})

  const refresh = () => qc.invalidateQueries({ queryKey: ['groups'] })
  const m = (fn, ok, after) => ({ mutationFn: fn, onSuccess: () => { toast.success(ok); refresh(); after?.() }, onError: (e) => toast.error(errMsg(e)) })
  const save = useMutation(m((f) => {
    const body = { name: f.name, color: f.color, note: f.note }
    return f.uuid ? api.updateGroup(f.uuid, body) : api.createGroup(body)
  }, 'Saved', () => setForm(null)))
  const remove = useMutation(m((g) => api.deleteGroup(g.uuid), 'Group deleted', () => setDel(null)))
  const unassign = useMutation(m(({ kind, ref }) => api.assignGroup(kind, ref, ''), 'Removed from group'))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">Groups</h1>
          <p className="mt-1 text-xs text-text-tertiary">Collect the websites and containers of one project. Assign them from the Websites and Docker pages.</p>
        </div>
        {canCreate('groups') && <Button onClick={() => setForm(emptyForm)}><Plus size={14} />New group</Button>}
      </div>

      {isLoading ? <Skeleton className="h-48 w-full" /> : groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-surface-border-hover bg-surface-card">
          <EmptyState icon={Folders} title="No groups yet" message="Create a group, then put websites and containers in it." />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {groups.map((g) => {
            const c = g.color || DEFAULT_COLOR
            const sites = g.websites.map((r) => siteBy[r]).filter(Boolean)
            const ctrs = g.containers.map((n) => ctrBy[n] || { name: n, missing: true })
            const expanded = open[g.uuid] ?? true
            return (
              <article key={g.uuid} className="relative overflow-hidden rounded-xl border border-surface-border bg-surface-card p-4 pl-5">
                <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: c }} aria-hidden />
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${c}22`, color: c }}><Folders size={17} /></span>
                  <button onClick={() => setOpen({ ...open, [g.uuid]: !expanded })} className="min-w-0 flex-1 text-left" aria-expanded={expanded}>
                    <h3 className="flex items-center gap-1.5 truncate text-sm font-semibold text-text-primary">{g.name}<ChevronDown size={14} className={cn('shrink-0 text-text-tertiary transition-transform', !expanded && '-rotate-90')} /></h3>
                    <p className="truncate text-xs text-text-secondary">{sites.length} website{sites.length === 1 ? '' : 's'} · {ctrs.length} container{ctrs.length === 1 ? '' : 's'}{g.note ? ` · ${g.note}` : ''}</p>
                  </button>
                  <div className="flex gap-0.5">
                    {canEdit('groups') && <Button variant="ghost" className="h-8 px-2" title="Edit" aria-label={`Edit ${g.name}`} onClick={() => setForm({ ...emptyForm, ...g })}><Pencil size={14} /></Button>}
                    {canDelete('groups') && <Button variant="ghost" className="h-8 px-2" title="Delete" aria-label={`Delete ${g.name}`} onClick={() => setDel(g)}><Trash2 size={14} className="text-danger" /></Button>}
                  </div>
                </div>

                {expanded && (
                  <div className="mt-3 space-y-3 border-t border-surface-border pt-3">
                    {[
                      ['Websites', Globe, sites.map((s) => ({ key: s.uuid, kind: 'website', ref: s.uuid, name: s.domain, running: s.status === 'running' }))],
                      ['Containers', Container, ctrs.map((x) => ({ key: x.name, kind: 'container', ref: x.name, name: x.name, running: x.state === 'running', missing: x.missing, sub: x.image }))],
                    ].map(([label, Icon, items]) => (
                      <div key={label}>
                        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.06em] text-text-tertiary"><Icon size={12} />{label}</p>
                        {items.length === 0 ? <p className="text-xs text-text-tertiary">None</p> : (
                          <ul className="space-y-1">
                            {items.map((it) => (
                              <li key={it.key} className="flex items-center gap-2 rounded-md bg-surface-hover/50 px-2.5 py-1.5 text-[13px]">
                                {it.missing ? <span className="h-2 w-2 shrink-0 rounded-full bg-text-tertiary" title="Not found on this server" /> : <Dot running={it.running} />}
                                <span className={cn('min-w-0 flex-1 truncate', it.missing ? 'text-text-tertiary' : 'text-text-primary')}>{it.name}</span>
                                {it.sub && <span className="hidden max-w-[40%] truncate font-mono text-[11px] text-text-tertiary sm:inline">{it.sub}</span>}
                                {canEdit('groups') && <button onClick={() => unassign.mutate({ kind: it.kind, ref: it.ref })} aria-label={`Remove ${it.name} from group`} title="Remove from group" className="text-text-tertiary hover:text-danger"><X size={13} /></button>}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.uuid ? 'Edit group' : 'New group'}>
        {form && (
          <form onSubmit={(e) => { e.preventDefault(); save.mutate(form) }} className="space-y-4">
            <Input label="Name" placeholder="e.g. MLI Agency Kickoff" value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
            <Input label="Note (optional)" value={form.note} maxLength={255} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <div>
              <span className="mb-1 block text-xs font-medium uppercase tracking-[.05em] text-text-secondary">Color</span>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button type="button" key={c} onClick={() => setForm({ ...form, color: c })} aria-label={c} aria-pressed={form.color === c} className={cn('h-7 w-7 rounded-full border-2 transition-transform', form.color === c ? 'scale-110 border-text-primary' : 'border-transparent')} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" disabled={save.isPending || !form.name.trim()}>{save.isPending ? 'Saving…' : 'Save'}</Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={!!del}
        onClose={() => setDel(null)}
        loading={remove.isPending}
        title={`Delete ${del?.name}`}
        message="Only the group is deleted. Its websites and containers are kept and become ungrouped."
        onConfirm={() => remove.mutate(del)}
      />
    </div>
  )
}

export default Groups
