import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'

vi.mock('../../api/websites', () => ({
  updateWebsite: vi.fn(() => Promise.resolve({})),
  getWebsiteEnv: vi.fn(() => Promise.resolve({ data: { php_versions: ['8.3'] } })),
}))

import SiteManager from './SiteManager'
import { updateWebsite } from '../../api/websites'

const site = { uuid: 'a', domain: 'a.com', type: 'static', status: 'running', root_dir: '/www/a', php_version: '', proxy_target: '', proxy_rules: [] }

function Harness({ onChanged }) {
  const [tab, setTab] = useState('Reverse proxy')
  return <SiteManager site={site} tab={tab} onTab={setTab} onClose={() => {}} onChanged={onChanged} />
}

describe('SiteManager', () => {
  beforeEach(() => vi.clearAllMocks())

  it('turns a static site into a reverse proxy', async () => {
    const onChanged = vi.fn()
    render(<QueryClientProvider client={new QueryClient()}><Harness onChanged={onChanged} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: /Change the site type/ }))
    const save = screen.getByRole('button', { name: 'Save & reload' })
    expect(save.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Forward to an app/ }))
    expect(save.disabled).toBe(true)
    fireEvent.change(screen.getByPlaceholderText('http://127.0.0.1:3000'), { target: { value: 'http://127.0.0.1:4000' } })
    fireEvent.click(save)
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(updateWebsite).toHaveBeenCalledWith('a', { type: 'proxy', proxy_target: 'http://127.0.0.1:4000' })
  })
})
