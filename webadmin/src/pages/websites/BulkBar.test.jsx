import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../api/websites', () => ({ stopWebsite: vi.fn(), deleteWebsite: vi.fn() }))
vi.mock('../../api/groups', () => ({
  getGroups: vi.fn(() => Promise.resolve({ data: [{ uuid: 'g1', name: 'Shop', color: '', websites: ['a'], containers: [], folders: [], crons: [] }] })),
  assignGroup: vi.fn(() => Promise.resolve({})),
}))

import BulkBar from './BulkBar'
import { stopWebsite, deleteWebsite } from '../../api/websites'
import { assignGroup } from '../../api/groups'
import useAuthStore from '../../store/authStore'

const sites = [
  { uuid: 'a', domain: 'a.com', type: 'static', status: 'running', root_dir: '/www/a' },
  { uuid: 'b', domain: 'b.com', type: 'proxy', status: 'running', root_dir: '' },
  { uuid: 'c', domain: 'c.com', type: 'php', status: 'stopped', root_dir: '/www/c' },
]
const setup = (picked) => {
  const props = { shown: sites, picked, onSelect: vi.fn(), onDone: vi.fn() }
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><BulkBar {...props} /></MemoryRouter></QueryClientProvider>)
  return props
}
const click = (name, i = 0) => fireEvent.click(screen.getAllByRole('button', { name })[i])

describe('BulkBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    stopWebsite.mockResolvedValue({})
    deleteWebsite.mockResolvedValue({})
    useAuthStore.setState({ user: { is_superadmin: true }, permissions: [] })
  })

  it('stops only the running websites, after a confirmation', async () => {
    const p = setup(sites)
    click('Stop')
    expect(stopWebsite).not.toHaveBeenCalled()
    click('Stop', 1)
    await waitFor(() => expect(p.onDone).toHaveBeenCalled())
    expect(stopWebsite.mock.calls.map((c) => c[0])).toEqual(['a', 'b'])
  })

  it('keeps files by default and carries on after a failure, leaving the failed one selected', async () => {
    deleteWebsite.mockRejectedValueOnce({ response: { data: { message: 'nginx test failed' } } })
    const p = setup(sites)
    click('Delete')
    click('Delete', 1)
    await waitFor(() => expect(p.onDone).toHaveBeenCalled())
    expect(deleteWebsite.mock.calls).toEqual([['a', false], ['b', false], ['c', false]])
    expect(p.onSelect).toHaveBeenCalledWith(['a'])
  })

  it('deletes files only when ticked, never for a proxy', async () => {
    const p = setup(sites)
    click('Delete')
    fireEvent.click(screen.getByLabelText(/Also delete the site files \(2\)/))
    click('Delete', 1)
    await waitFor(() => expect(p.onDone).toHaveBeenCalled())
    expect(deleteWebsite.mock.calls).toEqual([['a', true], ['b', false], ['c', true]])
  })

  it('puts every selected website in the chosen group', async () => {
    const p = setup(sites)
    click('Set group')
    fireEvent.click(await screen.findByRole('button', { name: /Shop/ }))
    click('Save')
    await waitFor(() => expect(p.onSelect).toHaveBeenCalledWith([]))
    expect(assignGroup.mock.calls).toEqual([['website', 'a', 'g1'], ['website', 'b', 'g1'], ['website', 'c', 'g1']])
  })

  it('hides actions the user has no permission for', () => {
    useAuthStore.setState({ user: {}, permissions: [{ path: 'websites', can_view: true, can_edit: true }] })
    setup(sites)
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Set group' })).toBeNull()
  })
})
