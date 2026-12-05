import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getGroups } from '../../api/groups'

export const DEFAULT_COLOR = '#de0202'

// Groups plus a lookup from a website (uuid) or container (name) to its group. Missing view permission just means no groups.
export default function useGroups() {
  const { data, isLoading } = useQuery({ queryKey: ['groups'], queryFn: getGroups, retry: false, staleTime: 30000 })
  const groups = useMemo(() => data?.data || [], [data])
  const byItem = useMemo(() => {
    const m = {}
    groups.forEach((g) => {
      g.websites.forEach((r) => { m[`website:${r}`] = g })
      g.containers.forEach((r) => { m[`container:${r}`] = g })
      ;(g.folders || []).forEach((r) => { m[`folder:${r}`] = g })
    })
    return m
  }, [groups])
  return { groups, isLoading, groupOf: (kind, ref) => byItem[`${kind}:${ref}`] || null }
}
