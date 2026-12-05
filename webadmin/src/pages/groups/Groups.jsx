import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, Trash2, Globe, Container, X, Folders, ChevronDown, Folder, Square, Play, RotateCw, ScrollText, Settings2, TerminalSquare, FolderOpen, Lock, LockOpen, Loader2, Search, Clock, Pause } from 'lucide-react'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Skeleton from '../../components/ui/Skeleton'
import EmptyState from '../../components/ui/EmptyState'
import usePermission from '../../hooks/usePermission'
import { cn } from '../../utils/cn'
import { getWebsites } from '../../api/websites'
import { getContainers, getDockerStats, containerAction, removeContainer, getContainerLogs } from '../../api/docker'
import { getInsights, getOverview, getTraffic } from '../../api/dashboard'
import { getJobs, runJob, enableJob, disableJob } from '../../api/cron'
import { describeSchedule, ago } from '../../utils/cron'
import { formatBytes } from '../../utils/format'
import { compact } from '../../components/charts/scale'
import TerminalModal from '../file_manager/TerminalModal'
import * as api from '../../api/groups'
import useGroups, { DEFAULT_COLOR } from './useGroups'

const errMsg = (e) => e.response?.data?.message || 'Operation failed'
const COLORS = ['#de0202', '#e8590c', '#f59f00', '#2f9e44', '#1baf7a', '#2a78d6', '#7048e8', '#d6336c', '#6b7280']
const emptyForm = { name: '', color: COLORS[5], note: '' }

function Dot({ running }) {
  return <span className={cn('h-2 w-2 shrink-0 rounded-full', running ? 'bg-success' : 'bg-danger')} title={running ? 'Running' : 'Stopped'} />
}

// Small icon-only shortcut button used on every item row.
function Act({ icon: Icon, label, onClick, disabled, danger, spin }) {
  return (
    <button onClick={onClick} disabled={disabled} title={label} aria-label={label} className={cn('flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-surface-hover disabled:opacity-40', danger ? 'text-danger' : 'text-text-secondary hover:text-text-primary')}>
      {spin ? <Loader2 size={13} className="animate-spin" /> : <Icon size={13} />}
    </button>
  )
}

// Published ports without the duplicate IPv6 bindings docker lists next to every IPv4 one.
const portList = (ports) => (ports || '').split(',').map((p) => p.trim()).filter((p) => p && !p.startsWith(':::') && !p.startsWith('[::]'))
// docker stats prints sizes like "123.4MiB"; sum them as bytes.
const toBytes = (v) => {
  const m = /^([\d.]+)\s*([kMGT]?i?B)/i.exec(v || '')
  if (!m) return 0
  const p = { b: 0, k: 1, m: 2, g: 3, t: 4 }[m[2][0].toLowerCase()] || 0
  return parseFloat(m[1]) * (/i/i.test(m[2]) ? 1024 : 1000) ** p
}
const SORTS = [['name', 'Name'], ['load', 'Load'], ['traffic', 'Traffic']]

// One thin meter with a label on the left and the value on the right.
function Mini({ label, value, sub, pct, tone }) {
  return (
    <div className="min-w-0 flex-1 rounded-md bg-surface-hover/50 px-2.5 py-2">
      <div className="flex items-baseline justify-between gap-2 text-[11px]"><span className="font-semibold uppercase tracking-[.06em] text-text-tertiary">{label}</span><span className="truncate font-mono text-xs font-semibold text-text-primary">{value}</span></div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-border"><div className={cn('h-full rounded-full transition-[width] duration-500', tone)} style={{ width: `${Math.max(pct > 0 ? 3 : 0, Math.min(100, pct))}%` }} /></div>
      <p className="mt-1 truncate text-[11px] text-text-tertiary">{sub}</p>
    </div>
  )
}
const baseName = (p) => p.replace(/\/+$/, '').split('/').pop() || '/'

function Groups() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { canCreate, canEdit, canDelete } = usePermission()
  const { groups, isLoading } = useGroups()
  const sitesQ = useQuery({ queryKey: ['websites'], queryFn: getWebsites, retry: false })
  const ctrQ = useQuery({ queryKey: ['d-containers'], queryFn: getContainers, retry: false, refetchInterval: 15000 })
  const insQ = useQuery({ queryKey: ['dash-insights'], queryFn: getInsights, retry: false, refetchInterval: 30000 })
  const daysBy = useMemo(() => Object.fromEntries((insQ.data?.data?.sites || []).map((x) => [x.domain, x.days_left])), [insQ.data])
  const siteBy = useMemo(() => Object.fromEntries((sitesQ.data?.data || []).map((s) => [s.uuid, s])), [sitesQ.data])
  const ctrBy = useMemo(() => Object.fromEntries((ctrQ.data?.data || []).map((c) => [c.name, c])), [ctrQ.data])
  const cronQ = useQuery({ queryKey: ['cron-jobs'], queryFn: getJobs, retry: false })
  const cronBy = useMemo(() => Object.fromEntries((cronQ.data?.data || []).map((j) => [j.uuid, j])), [cronQ.data])
  const ctrRunning = (ctrQ.data?.data || []).some((c) => c.state === 'running')
  const statsQ = useQuery({ queryKey: ['d-stats'], queryFn: getDockerStats, enabled: ctrRunning, retry: false, refetchInterval: 10000 })
  const ovQ = useQuery({ queryKey: ['dash-overview'], queryFn: getOverview, retry: false, staleTime: 60000 })
  const trafficQ = useQuery({ queryKey: ['dash-traffic', '24h', ''], queryFn: () => getTraffic('24h', ''), retry: false, refetchInterval: 60000 })
  const statBy = useMemo(() => Object.fromEntries((statsQ.data?.data || []).map((x) => [x.name, x])), [statsQ.data])
  const trafficBy = useMemo(() => Object.fromEntries((trafficQ.data?.data?.sites || []).map((x) => [x.domain, x])), [trafficQ.data])
  const cores = ovQ.data?.data?.cpu_cores || 1
  const [sort, setSortState] = useState(() => localStorage.getItem('groups-sort') || 'name')
  const setSort = (v) => { setSortState(v); localStorage.setItem('groups-sort', v) }
  const [form, setForm] = useState(null)
  const [del, setDel] = useState(null)
  const [open, setOpen] = useState({})
  const [shell, setShell] = useState(null) // folder the terminal popup is open in
  const [logs, setLogs] = useState(null) // { title, text, reload }
  const [rmCtr, setRmCtr] = useState(null)
  const [pending, setPending] = useState({}) // container name -> action in flight
  const [q, setQ] = useState('')

  // Search looks at everything a row shows. A group whose own name or note matches keeps all its items.
  const shownGroups = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const hit = (...parts) => parts.filter(Boolean).join(' ').toLowerCase().includes(needle)
    const list = groups.map((g) => {
      const sites = g.websites.map((r) => siteBy[r]).filter(Boolean)
      const ctrs = g.containers.map((n) => ctrBy[n] || { name: n, missing: true })
      const dirs = g.folders || []
      const crons = (g.crons || []).map((u) => cronBy[u]).filter(Boolean)
      // Load and traffic describe the whole group, whatever the search shows.
      const run = ctrs.filter((c) => c.state === 'running')
      const cpu = run.reduce((a, c) => a + (statBy[c.name]?.cpu || 0), 0)
      const mem = run.reduce((a, c) => a + toBytes(statBy[c.name]?.mem_used), 0)
      const tr = sites.reduce((a, x) => ({ requests: a.requests + (trafficBy[x.domain]?.requests || 0), bytes: a.bytes + (trafficBy[x.domain]?.bytes || 0), errors: a.errors + (trafficBy[x.domain]?.server_err || 0) }), { requests: 0, bytes: 0, errors: 0 })
      const stats = { cpu, mem, running: run.length, ...tr }
      if (!needle || hit(g.name, g.note)) return { ...g, stats, view: { sites, ctrs, dirs, crons } }
      const view = {
        sites: sites.filter((s) => hit(s.domain, s.type, s.status, s.ssl_enabled ? 'https ssl' : 'no https', s.ssl_enabled && daysBy[s.domain] != null ? `${daysBy[s.domain]}d` : '')),
        ctrs: ctrs.filter((c) => hit(c.name, c.image, c.state, c.status, portList(c.ports).join(' '))),
        dirs: dirs.filter((d) => hit(d, baseName(d))),
        crons: crons.filter((j) => hit(j.name, j.schedule, describeSchedule(j.schedule), j.type, j.last_status, j.enabled ? '' : 'paused')),
      }
      return view.sites.length + view.ctrs.length + view.dirs.length + view.crons.length ? { ...g, stats, view } : null
    }).filter(Boolean)
    if (sort === 'load') list.sort((a, b) => b.stats.cpu - a.stats.cpu || b.stats.mem - a.stats.mem || a.name.localeCompare(b.name))
    else if (sort === 'traffic') list.sort((a, b) => b.stats.requests - a.stats.requests || b.stats.bytes - a.stats.bytes || a.name.localeCompare(b.name))
    return list
  }, [groups, q, sort, siteBy, ctrBy, cronBy, daysBy, statBy, trafficBy])
  const maxReq = Math.max(1, ...shownGroups.map((g) => g.stats.requests))

  const refresh = () => qc.invalidateQueries({ queryKey: ['groups'] })
  const m = (fn, ok, after) => ({ mutationFn: fn, onSuccess: () => { toast.success(ok); refresh(); after?.() }, onError: (e) => toast.error(errMsg(e)) })
  const save = useMutation(m((f) => {
    const body = { name: f.name, color: f.color, note: f.note }
    return f.uuid ? api.updateGroup(f.uuid, body) : api.createGroup(body)
  }, 'Saved', () => setForm(null)))
  const remove = useMutation(m((g) => api.deleteGroup(g.uuid), 'Group deleted', () => setDel(null)))
  const ctrAct = async (c, action) => {
    setPending((x) => ({ ...x, [c.name]: action }))
    try {
      await containerAction(c.id, action)
      toast.success(action === 'stop' ? 'Container stopped' : action === 'start' ? 'Container started' : 'Container restarted')
      qc.invalidateQueries({ queryKey: ['d-containers'] })
    } catch (e) { toast.error(errMsg(e)) } finally { setPending((x) => ({ ...x, [c.name]: null })) }
  }
  const showLogs = async (c) => {
    const reload = async () => {
      try { const r = await getContainerLogs(c.id); setLogs({ title: `${c.name} logs`, text: r.data.log ?? r.data.output ?? '', reload }) } catch (e) { toast.error(errMsg(e)) }
    }
    await reload()
  }
  const delCtr = useMutation({
    mutationFn: (c) => removeContainer(c.id),
    onSuccess: () => { toast.success('Container removed'); setRmCtr(null); qc.invalidateQueries({ queryKey: ['d-containers'] }) },
    onError: (e) => toast.error(errMsg(e)),
  })
  const cronAct = useMutation({
    mutationFn: ({ job, action }) => (action === 'run' ? runJob(job.uuid) : job.enabled ? disableJob(job.uuid) : enableJob(job.uuid)),
    onSuccess: (_, { action }) => { toast.success(action === 'run' ? 'Job started' : 'Updated'); qc.invalidateQueries({ queryKey: ['cron-jobs'] }) },
    onError: (e) => toast.error(errMsg(e)),
  })
  const unassign = useMutation(m(({ kind, ref }) => api.assignGroup(kind, ref, ''), 'Removed from group'))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">Groups</h1>
          <p className="mt-1 text-xs text-text-tertiary">Collect the websites, containers, folders and cron jobs of one project. Assign them from the Websites, Docker, File Manager and Cron pages.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64 max-w-full">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search groups, sites, containers…" aria-label="Search" className="h-[38px] w-full rounded-md border-[1.5px] border-surface-border bg-field pl-9 pr-8 text-sm text-text-primary outline-none transition-colors focus:border-primary" />
            {q && <button onClick={() => setQ('')} aria-label="Clear" className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"><X size={14} /></button>}
          </div>
          <div className="relative shrink-0">
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort groups" className="h-[38px] appearance-none rounded-md border-[1.5px] border-surface-border bg-field pl-3 pr-9 text-sm text-text-primary outline-none focus:border-primary">
              {SORTS.map(([k, label]) => <option key={k} value={k}>Sort: {label}</option>)}
            </select>
            <ChevronDown size={16} strokeWidth={1.7} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
          </div>
          {canCreate('groups') && <Button onClick={() => setForm(emptyForm)}><Plus size={14} />New group</Button>}
        </div>
      </div>

      {isLoading ? <Skeleton className="h-48 w-full" /> : groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-surface-border-hover bg-surface-card">
          <EmptyState icon={Folders} title="No groups yet" message="Create a group, then put websites and containers in it." />
        </div>
      ) : shownGroups.length === 0 ? (
        <p className="rounded-lg border border-surface-border bg-surface-card py-12 text-center text-sm text-text-secondary">Nothing matches your search.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {shownGroups.map((g) => {
            const c = g.color || DEFAULT_COLOR
            const { sites, ctrs, dirs, crons } = g.view
            const expanded = open[g.uuid] ?? true
            return (
              <article key={g.uuid} className="relative overflow-hidden rounded-xl border border-surface-border bg-surface-card p-4 pl-5">
                <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: c }} aria-hidden />
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${c}22`, color: c }}><Folders size={17} /></span>
                  <button onClick={() => setOpen({ ...open, [g.uuid]: !expanded })} className="min-w-0 flex-1 text-left" aria-expanded={expanded}>
                    <h3 className="flex items-center gap-2 text-[19px] font-semibold leading-tight text-text-primary"><span className="min-w-0 break-words">{g.name}</span><ChevronDown size={18} className={cn('shrink-0 text-text-tertiary transition-transform', !expanded && '-rotate-90')} /></h3>
                    <p className="truncate text-xs text-text-secondary">{sites.length} website{sites.length === 1 ? '' : 's'} · {ctrs.length} container{ctrs.length === 1 ? '' : 's'} · {dirs.length} folder{dirs.length === 1 ? '' : 's'} · {crons.length} cron{crons.length === 1 ? '' : 's'}{g.note ? ` · ${g.note}` : ''}</p>
                  </button>
                  <div className="flex gap-0.5">
                    {canEdit('groups') && <Button variant="ghost" className="h-8 px-2" title="Edit" aria-label={`Edit ${g.name}`} onClick={() => setForm({ ...emptyForm, ...g })}><Pencil size={14} /></Button>}
                    {canDelete('groups') && <Button variant="ghost" className="h-8 px-2" title="Delete" aria-label={`Delete ${g.name}`} onClick={() => setDel(g)}><Trash2 size={14} className="text-danger" /></Button>}
                  </div>
                </div>

                {(g.containers.length > 0 || g.websites.length > 0) && (
                  <div className="mt-3 flex gap-2">
                    <Mini
                      label="Load"
                      value={g.containers.length ? `${g.stats.cpu.toFixed(1)}% CPU` : '—'}
                      pct={(g.stats.cpu / (cores * 100)) * 100}
                      tone={g.stats.cpu / cores > 60 ? 'bg-danger' : g.stats.cpu / cores > 30 ? 'bg-warning' : 'bg-success'}
                      sub={g.containers.length ? `${formatBytes(g.stats.mem)} RAM · ${g.stats.running}/${g.containers.length} running` : 'No containers'}
                    />
                    <Mini
                      label="Traffic 24h"
                      value={g.websites.length ? `${compact(g.stats.requests)} req` : '—'}
                      pct={(g.stats.requests / maxReq) * 100}
                      tone={g.stats.errors > 0 ? 'bg-warning' : 'bg-primary'}
                      sub={g.websites.length ? `${formatBytes(g.stats.bytes)} sent${g.stats.errors ? ` · ${g.stats.errors} errors` : ''}` : 'No websites'}
                    />
                  </div>
                )}

                {expanded && (
                  <div className="mt-3 space-y-3 border-t border-surface-border pt-3">
                    {[
                      ['Folders', Folder, dirs.map((d) => ({ key: d, kind: 'folder', ref: d, name: baseName(d), path: d }))],
                      ['Websites', Globe, sites.map((s) => ({ key: s.uuid, kind: 'website', ref: s.uuid, name: s.domain, site: s }))],
                      ['Containers', Container, ctrs.map((x) => ({ key: x.name, kind: 'container', ref: x.name, name: x.name, ctr: x }))],
                      ['Cron jobs', Clock, crons.map((j) => ({ key: j.uuid, kind: 'cron', ref: j.uuid, name: j.name, job: j }))],
                    ].map(([label, Icon, items]) => (
                      <div key={label}>
                        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.06em] text-text-tertiary"><Icon size={12} />{label}</p>
                        {items.length === 0 ? <p className="text-xs text-text-tertiary">None</p> : (
                          <ul className="space-y-1">
                            {items.map((it) => {
                              const c = it.ctr
                              const st = it.site
                              const job = it.job
                              const running = c ? c.state === 'running' : st?.status === 'running'
                              const days = st?.ssl_enabled ? daysBy[st.domain] : null
                              const certTone = days == null ? 'text-text-tertiary' : days <= 5 ? 'text-danger' : days < 14 ? 'text-warning' : 'text-text-secondary'
                              const busy = c ? pending[c.name] : null
                              return (
                                <li key={it.key} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-surface-hover/50 py-1 pl-2.5 pr-1.5 text-[13px]">
                                  {it.path ? <FolderOpen size={14} className="shrink-0 text-amber-500" /> : job ? <Clock size={14} className={cn('shrink-0', job.enabled ? 'text-primary' : 'text-text-tertiary')} /> : c?.missing ? <span className="h-2 w-2 shrink-0 rounded-full bg-text-tertiary" title="Not found on this server" /> : <Dot running={running} />}
                                  <span className={cn('min-w-0 flex-1', c && !c.missing && 'basis-[calc(100%-1rem)]')}>
                                    <span className={cn('block break-all', c?.missing ? 'text-text-tertiary' : 'text-text-primary')}>{it.name}</span>
                                    {it.path && <span className="block truncate font-mono text-[11px] text-text-tertiary" title={it.path}>{it.path}</span>}
                                    {c && !c.missing && <span className="block break-all font-mono text-[11px] text-text-tertiary">{c.image}</span>}
                                    {job && <span className="block truncate text-[11px] text-text-tertiary" title={job.schedule}>{describeSchedule(job.schedule)} · <span className="font-mono">{job.schedule}</span></span>}
                                  </span>
                                  {c && !c.missing && <span className="ml-4 min-w-0 flex-1 break-all font-mono text-[11px] text-text-secondary" title="Published ports">{portList(c.ports).join(' · ') || 'No published ports'}</span>}
                                  {job && (
                                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-text-secondary" title={job.last_run_at ? `Last run ${new Date(job.last_run_at).toLocaleString()}` : 'Never run'}>
                                      {!job.enabled ? <><Pause size={12} />paused</> : job.last_run_at ? <span className={cn(job.last_status === 'failed' && 'text-danger', job.last_status === 'running' && 'text-warning')}>{job.last_status} · {ago(job.last_run_at)}</span> : 'never run'}
                                    </span>
                                  )}
                                  {st && (
                                    <span className={cn('inline-flex shrink-0 items-center gap-1 text-xs', st.ssl_enabled ? certTone : 'text-danger')} title={st.ssl_enabled ? 'HTTPS certificate' : 'HTTPS is off'}>
                                      {st.ssl_enabled ? <Lock size={12} /> : <LockOpen size={12} />}{st.ssl_enabled ? (days == null ? 'On' : days < 0 ? 'Expired' : `${days}d`) : 'Off'}
                                    </span>
                                  )}
                                  <span className="ml-auto flex shrink-0 items-center">
                                    {st && canEdit('websites') && <Act icon={Settings2} label={`Manage ${st.domain}`} onClick={() => navigate('/websites', { state: { manage: st.uuid } })} />}
                                    {c && !c.missing && canEdit('docker') && (
                                      <>
                                        {running
                                          ? <Act icon={Square} label={`Stop ${c.name}`} disabled={!!busy} spin={busy === 'stop'} onClick={() => ctrAct(c, 'stop')} />
                                          : <Act icon={Play} label={`Start ${c.name}`} disabled={!!busy} spin={busy === 'start'} onClick={() => ctrAct(c, 'start')} />}
                                        {running && <Act icon={RotateCw} label={`Restart ${c.name}`} disabled={!!busy} spin={busy === 'restart'} onClick={() => ctrAct(c, 'restart')} />}
                                      </>
                                    )}
                                    {c && !c.missing && <Act icon={ScrollText} label={`Logs of ${c.name}`} onClick={() => showLogs(c)} />}
                                    {c && !c.missing && canDelete('docker') && <Act icon={Trash2} danger label={`Remove ${c.name}`} disabled={!!busy} onClick={() => setRmCtr(c)} />}
                                    {job && canEdit('cron') && (
                                      <>
                                        <Act icon={Play} label={`Run ${job.name} now`} disabled={cronAct.isPending} onClick={() => cronAct.mutate({ job, action: 'run' })} />
                                        <Act icon={job.enabled ? Pause : RotateCw} label={`${job.enabled ? 'Pause' : 'Resume'} ${job.name}`} disabled={cronAct.isPending} onClick={() => cronAct.mutate({ job, action: 'toggle' })} />
                                      </>
                                    )}
                                    {job && <Act icon={Clock} label="Open Cron page" onClick={() => navigate('/cron')} />}
                                    {it.path && <Act icon={FolderOpen} label={`Open ${it.path} in File Manager`} onClick={() => navigate('/file-manager', { state: { path: it.path } })} />}
                                    {it.path && canCreate('terminal') && <Act icon={TerminalSquare} label={`Terminal in ${it.path}`} onClick={() => setShell(it.path)} />}
                                    {canEdit('groups') && <Act icon={X} label={`Remove ${it.name} from group`} onClick={() => unassign.mutate({ kind: it.kind, ref: it.ref })} />}
                                  </span>
                                </li>
                              )
                            })}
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
            <Input label="Name" placeholder="e.g. Client project" value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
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

      {shell && <TerminalModal cwd={shell} onClose={() => setShell(null)} />}

      <Modal open={!!logs} onClose={() => setLogs(null)} title={logs?.title} size="xl">
        {logs && (
          <div className="space-y-3">
            <Button variant="secondary" onClick={() => logs.reload()}>Refresh</Button>
            <pre className="h-[55vh] overflow-auto whitespace-pre-wrap break-all rounded-md bg-[#1a1917] p-3 font-mono text-xs text-gray-200">{logs.text || '(empty)'}</pre>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!rmCtr}
        onClose={() => setRmCtr(null)}
        loading={delCtr.isPending}
        title={`Remove ${rmCtr?.name}`}
        message="The container is force-removed. Data in anonymous volumes is lost."
        onConfirm={() => delCtr.mutate(rmCtr)}
      />

      <ConfirmDialog
        open={!!del}
        onClose={() => setDel(null)}
        loading={remove.isPending}
        title={`Delete ${del?.name}`}
        message="Only the group is deleted. Its websites, containers and folders are kept and become ungrouped."
        onConfirm={() => remove.mutate(del)}
      />
    </div>
  )
}

export default Groups
