import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { LoaderCircle, TriangleAlert } from 'lucide-react'
import Modal from '../../components/ui/Modal'
import Button from '../../components/ui/Button'
import { cn } from '../../utils/cn'
import { formatBytes } from '../../utils/format'
import { getSwap, setSwap } from '../../api/dashboard'

const errMsg = (e) => e.response?.data?.message || 'Operation failed'
const GB = 1024

// A swap size that suits the RAM: twice the RAM on small machines, as much as the RAM up to 8 GB, then a flat 4 GB.
const recommended = (memBytes) => {
  const gb = memBytes / 1024 ** 3
  return gb <= 2 ? Math.max(1, Math.ceil(gb * 2)) * GB : gb <= 8 ? Math.ceil(gb) * GB : 4 * GB
}
const label = (mb) => (mb === 0 ? 'Off' : mb % GB === 0 ? `${mb / GB} GB` : `${mb} MB`)

export default function SwapDialog({ open, onClose }) {
  const qc = useQueryClient()
  const { data, isLoading, error } = useQuery({ queryKey: ['dash-swap'], queryFn: () => getSwap(), enabled: open, retry: false })
  const info = data?.data
  const [size, setSizeState] = useState('')
  const [swappiness, setSwappiness] = useState(60)

  useEffect(() => {
    if (!info) return
    setSizeState(String(Math.round(info.file_size / 1024 ** 2)))
    setSwappiness(info.swappiness)
  }, [info])

  const save = useMutation({
    mutationFn: (body) => setSwap(body),
    onSuccess: () => {
      toast.success('Swap updated')
      qc.invalidateQueries({ queryKey: ['dash-swap'] })
      qc.invalidateQueries({ queryKey: ['dash-overview'] })
      onClose()
    },
    onError: (e) => toast.error(errMsg(e), { duration: 8000 }),
  })

  const mb = size === '' ? NaN : Number(size)
  const current = info ? Math.round(info.file_size / 1024 ** 2) : 0
  const others = info ? info.devices.filter((d) => d.path !== info.file_path) : []
  const rec = info ? recommended(info.mem_total) : 0
  const presets = info ? [0, 512, GB, 2 * GB, 4 * GB, 8 * GB].filter((v) => v === 0 || v <= info.max_size_mb) : []
  const valid = info && Number.isFinite(mb) && Number.isInteger(mb) && (mb === 0 || (mb >= info.min_size_mb && mb <= info.max_size_mb))
  const changed = info && (mb !== current || swappiness !== info.swappiness)
  const used = info?.devices.find((d) => d.path === info.file_path)?.used || 0

  return (
    <Modal open={open} onClose={onClose} title="Swap settings">
      {isLoading ? <p className="text-sm text-text-secondary">Loading…</p> : error ? <p className="text-sm text-danger">{errMsg(error)}</p> : info && (
        <form onSubmit={(e) => { e.preventDefault(); save.mutate({ size_mb: mb, swappiness }) }} className="space-y-5">
          <div className="grid grid-cols-3 gap-3 text-sm">
            <div><p className="text-[11px] font-medium uppercase tracking-wide text-text-tertiary">Total swap</p><p className="mt-0.5 font-semibold text-text-primary">{info.total ? formatBytes(info.total) : 'none'}</p></div>
            <div><p className="text-[11px] font-medium uppercase tracking-wide text-text-tertiary">In use</p><p className="mt-0.5 font-semibold text-text-primary">{formatBytes(info.used)}</p></div>
            <div><p className="text-[11px] font-medium uppercase tracking-wide text-text-tertiary">Memory</p><p className="mt-0.5 font-semibold text-text-primary">{formatBytes(info.mem_total)}</p></div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-[.05em] text-text-secondary">Swap file size ({info.file_path})</span>
            <div className="flex flex-wrap gap-2">
              {presets.map((v) => (
                <button type="button" key={v} onClick={() => setSizeState(String(v))} aria-pressed={mb === v} className={cn('h-8 rounded-md border px-3 text-[13px] font-medium transition-colors', mb === v ? 'border-primary bg-primary text-white' : 'border-surface-border text-text-secondary hover:bg-surface-hover')}>{label(v)}</button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input type="number" min={0} max={info.max_size_mb} step={128} value={size} onChange={(e) => setSizeState(e.target.value)} aria-label="Swap size in MB" className="h-[42px] w-36 rounded-md border-[1.5px] border-surface-border bg-field px-3 text-sm text-text-primary outline-none focus:border-primary" />
              <span className="text-sm text-text-secondary">MB</span>
              {info.max_size_mb >= info.min_size_mb && rec <= info.max_size_mb && <button type="button" onClick={() => setSizeState(String(rec))} className="ml-auto text-xs font-medium text-primary hover:underline">Use recommended ({label(rec)})</button>}
            </div>
            <p className="mt-1.5 text-xs text-text-tertiary">0 turns the swap file off. Up to {label(info.max_size_mb)} fits on the disk ({formatBytes(info.disk_free)} free, 1 GB is kept free).</p>
            {size !== '' && !valid && <p className="mt-1 text-xs text-danger">Enter 0 or a whole number between {info.min_size_mb} and {info.max_size_mb} MB.</p>}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="swappiness" className="text-xs font-medium uppercase tracking-[.05em] text-text-secondary">Swappiness</label>
              <span className="font-mono text-sm font-semibold text-text-primary">{swappiness}</span>
            </div>
            <input id="swappiness" type="range" min={0} max={100} value={swappiness} onChange={(e) => setSwappiness(Number(e.target.value))} className="mt-2 w-full accent-primary" />
            <p className="mt-1 text-xs text-text-tertiary">How eagerly the kernel moves memory to swap. 60 is the system default; 10 keeps the RAM for the apps and suits most servers.</p>
          </div>

          {used > 0 && mb !== current && <p className="flex items-start gap-2 rounded-md bg-warning-bg p-3 text-xs text-warning"><TriangleAlert size={14} className="mt-px shrink-0" />{formatBytes(used)} of swap is in use. Changing the size moves it back into RAM first and is refused when the RAM cannot take it.</p>}
          {others.length > 0 && <p className="text-xs text-text-tertiary">Other swap areas ({others.map((d) => `${d.path} ${formatBytes(d.size)}`).join(', ')}) are not changed from here.</p>}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!valid || !changed || save.isPending}>{save.isPending ? <><LoaderCircle size={14} className="animate-spin" />Applying…</> : 'Apply'}</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
