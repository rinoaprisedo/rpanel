import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../api/docker', () => ({ containerAction: vi.fn(() => Promise.resolve({})), removeContainer: vi.fn(() => Promise.resolve({})) }))
vi.mock('../../api/groups', () => ({
  getGroups: vi.fn(() => Promise.resolve({ data: [{ uuid: 'g1', name: 'Babybu', color: '', websites: [], containers: [], folders: [], crons: [] }] })),
  assignGroup: vi.fn(() => Promise.resolve({})),
}))

import ContainerBulkBar from './ContainerBulkBar'
import { containerAction, removeContainer } from '../../api/docker'
import { assignGroup } from '../../api/groups'
import useAuthStore from '../../store/authStore'

const list = [{ id: '1', name: 'web', state: 'running' }, { id: '2', name: 'db', state: 'exited' }, { id: '3', name: 'redis', state: 'running' }]
const setup = () => {
  const props = { shown: list, picked: list, onSelect: vi.fn(), onDone: vi.fn() }
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><ContainerBulkBar {...props} /></MemoryRouter></QueryClientProvider>)
  return props
}
const click = (name, i = 0) => fireEvent.click(screen.getAllByRole('button', { name })[i])

describe('ContainerBulkBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({ user: { is_superadmin: true }, permissions: [] })
  })

  it.each([['Restart', 'restart'], ['Stop', 'stop']])('%s asks first and only touches running containers', async (label, action) => {
    const p = setup()
    click(label)
    expect(containerAction).not.toHaveBeenCalled()
    click(label, 1)
    await waitFor(() => expect(p.onDone).toHaveBeenCalled())
    expect(containerAction.mock.calls).toEqual([['1', action], ['3', action]])
  })

  it('deletes every selected container after a confirmation', async () => {
    const p = setup()
    click('Delete')
    expect(removeContainer).not.toHaveBeenCalled()
    click('Delete', 1)
    await waitFor(() => expect(p.onDone).toHaveBeenCalled())
    expect(removeContainer.mock.calls.map((c) => c[0])).toEqual(['1', '2', '3'])
  })

  it('assigns groups by container name', async () => {
    const p = setup()
    click('Set group')
    fireEvent.click(await screen.findByRole('button', { name: /Babybu/ }))
    click('Save')
    await waitFor(() => expect(p.onSelect).toHaveBeenCalledWith([]))
    expect(assignGroup.mock.calls).toEqual([['container', 'web', 'g1'], ['container', 'db', 'g1'], ['container', 'redis', 'g1']])
  })
})
