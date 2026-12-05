import { useEffect, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Clock } from 'lucide-react'
import Select from '../../components/ui/Select'
import Button from '../../components/ui/Button'
import Skeleton from '../../components/ui/Skeleton'
import usePermission from '../../hooks/usePermission'
import { getTimezone, setTimezone } from '../../api/settings'

const fmt = (iso, zone) => {
  try { return new Date(iso).toLocaleString('en-GB', { timeZone: zone, dateStyle: 'medium', timeStyle: 'medium' }) } catch { return iso }
}

function Timezone() {
  const qc = useQueryClient()
  const { canEdit } = usePermission()
  const { data, isLoading, error } = useQuery({ queryKey: ['timezone'], queryFn: getTimezone, retry: false })
  const info = data?.data
  const [zone, setZone] = useState('')
  const [filter, setFilter] = useState('')
  useEffect(() => { if (info) setZone(info.timezone) }, [info])
  const save = useMutation({
    mutationFn: () => setTimezone(zone),
    onSuccess: () => { toast.success('Time zone saved'); qc.invalidateQueries({ queryKey: ['timezone'] }) },
    onError: (e) => toast.error(e.response?.data?.message || 'Failed to set the time zone', { duration: 8000 }),
  })
  const zones = useMemo(() => {
    const f = filter.trim().toLowerCase()
    const list = (info?.zones || []).filter((z) => !f || z.toLowerCase().includes(f))
    return list.includes(zone) || !zone ? list : [zone, ...list]
  }, [info, filter, zone])

  if (isLoading) return <Skeleton className="h-40 w-full" />
  if (error || !info) return <p className="text-sm text-text-secondary">{error?.response?.data?.message || 'The time zone of this server cannot be read.'}</p>

  return (
    <div className="max-w-md space-y-4">
      <div className="flex items-start gap-3 rounded-lg border border-surface-border p-4">
        <Clock className="mt-0.5 text-primary" size={20} />
        <div className="text-sm">
          <p className="font-medium text-text-primary">{info.timezone} <span className="font-mono text-text-secondary">(UTC{info.offset})</span></p>
          <p className="mt-0.5 text-text-secondary">Server time: {fmt(info.now, info.timezone)}</p>
        </div>
      </div>
      <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter zones, e.g. jakarta" aria-label="Filter time zones" className="h-[38px] w-full rounded-md border-[1.5px] border-surface-border bg-field px-3 text-sm text-text-primary outline-none transition-colors focus:border-primary" />
      <Select label="Time zone" value={zone} onChange={(e) => setZone(e.target.value)}>
        {zones.map((z) => <option key={z} value={z}>{z}</option>)}
      </Select>
      <p className="text-xs text-text-tertiary">Changes the time zone of the whole server. Cron is restarted so scheduled jobs follow the new zone.</p>
      {canEdit('settings') && <Button onClick={() => save.mutate()} disabled={save.isPending || !zone || zone === info.timezone}>{save.isPending ? 'Saving…' : 'Save'}</Button>}
    </div>
  )
}

export default Timezone
