// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CasualGame } from './CasualGame'
import { createInitialState, type GameState } from './types'

vi.mock('./render', () => ({ renderGame: vi.fn() }))
import { renderGame } from './render'

const frames = new Map<number, FrameRequestCallback>()
let nextFrameId = 0
let now = 0

class TestResizeObserver {
  observe() {}
  disconnect() {}
}

function advanceFrame(timestamp: number) {
  const entry = frames.entries().next().value as [number, FrameRequestCallback] | undefined
  expect(entry, 'one frame should be scheduled').toBeDefined()
  const [id, callback] = entry!
  frames.delete(id)
  now = timestamp
  act(() => callback(timestamp))
  expect(frames.size, 'the loop should schedule exactly one next frame').toBe(1)
}

function latestRenderedState(): GameState {
  const calls = vi.mocked(renderGame).mock.calls
  return calls[calls.length - 1]![1]
}

function keyDown(code: string, repeat = false) {
  const event = new KeyboardEvent('keydown', { code, repeat, bubbles: true, cancelable: true })
  window.dispatchEvent(event)
  return event
}

function advanceUntilGameOver() {
  for (let frame = 0; frame < 40 && latestRenderedState().status !== 'game-over'; frame += 1) {
    advanceFrame(now + 50)
  }
  expect(latestRenderedState().status).toBe('game-over')
}

beforeEach(() => {
  frames.clear()
  nextFrameId = 0
  now = 0
  vi.mocked(renderGame).mockClear()
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = ++nextFrameId
    frames.set(id, callback)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id) })
  vi.stubGlobal('ResizeObserver', TestResizeObserver)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  frames.clear()
})

describe('CasualGame input and lifecycle', () => {
  it('restarts after Game Over repeatedly without creating another animation loop', () => {
    render(<StrictMode><CasualGame onExit={() => undefined} /></StrictMode>)
    expect(frames.size).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: /Start run/ }))
    advanceFrame(0)
    advanceUntilGameOver()
    expect(screen.getByRole('button', { name: /Restart run/ })).toBeTruthy()
    expect(frames.size).toBe(1)

    for (let run = 0; run < 2; run += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Restart run/ }))
      expect(screen.queryByRole('button', { name: /Restart run/ })).toBeNull()
      expect(frames.size).toBe(1)
      advanceFrame(now + 16)
      expect(latestRenderedState().status).toBe('playing')
      expect(latestRenderedState().player).toEqual(createInitialState().player)
      keyDown('Space')
      advanceFrame(now + 16)
      expect(latestRenderedState().player.velocityY).toBeLessThan(0)
      advanceUntilGameOver()
      expect(screen.getByRole('button', { name: /Restart run/ })).toBeTruthy()
      expect(frames.size).toBe(1)
    }
  })

  it('ignores repeated Space keydowns but accepts distinct presses and prevents scrolling', () => {
    render(<StrictMode><CasualGame onExit={() => undefined} /></StrictMode>)
    expect(keyDown('Space').defaultPrevented).toBe(true)
    expect(keyDown('Space', true).defaultPrevented).toBe(true)
    advanceFrame(0)
    expect(latestRenderedState().player.velocityY).toBe(0)

    keyDown('Space')
    advanceFrame(16)
    expect(latestRenderedState().player.velocityY).toBe(-390)
    keyDown('Space', true)
    advanceFrame(32)
    expect(latestRenderedState().player.velocityY).toBe(-370)

    keyDown('Space')
    advanceFrame(48)
    expect(latestRenderedState().player.velocityY).toBe(-390)
    expect(keyDown('ArrowUp').defaultPrevented).toBe(true)
  })

  it('continues to accept mouse and touch pointer input', () => {
    render(<StrictMode><CasualGame onExit={() => undefined} /></StrictMode>)
    const canvas = screen.getByLabelText(/guide the request packet/i)
    fireEvent.pointerDown(canvas, { pointerType: 'mouse' })
    advanceFrame(0)
    expect(latestRenderedState().status).toBe('playing')
    fireEvent.pointerDown(canvas, { pointerType: 'touch' })
    advanceFrame(16)
    expect(latestRenderedState().player.velocityY).toBeLessThan(0)
  })
})
