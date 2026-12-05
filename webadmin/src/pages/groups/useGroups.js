import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getGroups } from '../../api/groups'

export const DEFAULT_COLOR = '#de0202'

// Groups plus a lookup from a website (uuid), container (name), folder (path) or cron job (uuid) to its group. Missing view permission just means no groups.
export default function useGroups() {
  const { data, isLoading } = useQuery({ queryKey: ['groups'], queryFn: getGroups, retry: false, staleTime: 30000 })
  const groups = useMemo(() => data?.data || [], [data])
  const byItem = useMemo(() => {
    const m = {}
    groups.forEach((g) => {
      g.websites.forEach((r) => { m[`website:${r}`] = g })
      g.containers.forEach((r) => { m[`container:${r}`] = g })
      ;(g.folders || []).forEach((r) => { m[`folder:${r}`] = g })
      ;(g.crons || []).forEach((r) => { m[`cron:${r}`] = g })
    })
    return m
  }, [groups])
  const groupOf = (kind, ref) => byItem[`${kind}:${ref}`] || null
  // Stable sort by group name, ungrouped last; ties keep their incoming order.
  const sortByGroup = (list, kind, refOf) => {
    const name = (x) => groupOf(kind, refOf(x))?.name
    return [...list].sort((a, b) => {
      const ga = name(a), gb = name(b)
      if (!ga || !gb) return !!ga === !!gb ? 0 : ga ? -1 : 1
      return ga.localeCompare(gb)
    })
  }
  return { groups, isLoading, groupOf, sortByGroup }
}
