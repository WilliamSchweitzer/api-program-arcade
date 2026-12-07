// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Leaderboard } from './Leaderboard'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('Leaderboard', () => {
  it('loads and switches between distinct game leaderboards', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const gameMode = String(input).includes('/engineer') ? 'engineer' : 'casual'
      return Promise.resolve(new Response(JSON.stringify({ gameMode, entries: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<Leaderboard onClose={() => undefined} />)
    expect(await screen.findByText('NO SCORES YET')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: /engineer/i }))
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith('/api/leaderboards/engineer?limit=50'))
    expect(screen.getByText('TECHNICAL CHALLENGE')).toBeTruthy()
  })

  it('shows a recoverable error when the API is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    render(<Leaderboard onClose={() => undefined} />)
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })
})
