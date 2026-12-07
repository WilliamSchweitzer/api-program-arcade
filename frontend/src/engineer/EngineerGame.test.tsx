// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EngineerGame } from './EngineerGame'
import { QUESTION_BANK } from './questions'

afterEach(() => { cleanup(); vi.useRealTimers() })

describe('EngineerGame flow', () => {
  it('starts a run, resolves one answer once, continues, and resets on restart', () => {
    render(<EngineerGame onExit={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: /start challenge/i }))
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1')
    const questionText = screen.getByRole('heading', { level: 2 }).textContent
    const question = QUESTION_BANK.find(item => item.text === questionText)!
    const buttons = [...screen.getByRole('group', { name: /answer choices/i }).querySelectorAll('button')]
    const correctButton = buttons.find(button => button.textContent?.includes(question.choices.find(choice => choice.id === question.correctChoiceId)!.text))!
    fireEvent.click(correctButton)
    expect(screen.getByRole('status')).toBeTruthy()
    expect((screen.getByRole('button', { name: /continue/i }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(correctButton)
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('2')
    fireEvent.click(screen.getByRole('button', { name: /back to arcade/i }))
  })

  it('times out, reveals the answer, and clears the timer when leaving', () => {
    vi.useFakeTimers()
    const onExit = vi.fn()
    const view = render(<EngineerGame onExit={onExit} />)
    fireEvent.click(screen.getByRole('button', { name: /start challenge/i }))
    act(() => { vi.advanceTimersByTime(20_200) })
    expect(screen.getByText(/time’s up/i)).toBeTruthy()
    const choices = screen.getByRole('group', { name: /answer choices/i }).querySelectorAll('button')
    expect([...choices].filter(choice => choice.classList.contains('correct'))).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /back to arcade/i }))
    expect(onExit).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('finishes all ten questions and supports a clean restart', () => {
    render(<EngineerGame onExit={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: /start challenge/i }))
    for (let index = 0; index < 10; index++) {
      const choice = screen.getByRole('group', { name: /answer choices/i }).querySelector('button')!
      fireEvent.click(choice)
      fireEvent.click(screen.getByRole('button', { name: index === 9 ? /view results/i : /continue/i }))
    }
    expect(screen.getByText(/challenge complete/i)).toBeTruthy()
    expect(screen.getByText('CORRECT').previousElementSibling?.textContent).toContain('/ 10')
    fireEvent.click(screen.getByRole('button', { name: /play again/i }))
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1')
  })
})
