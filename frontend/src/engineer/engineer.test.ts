import { afterEach, describe, expect, it, vi } from 'vitest'
import { QUESTION_BANK } from './questions'
import { selectQuestions, shuffleChoices } from './selection'
import { calculateResults, scoreAnswer } from './scoring'

function seededRandom(seed: number) {
  let value = seed >>> 0
  return () => { value = (value * 1664525 + 1013904223) >>> 0; return value / 0x100000000 }
}

describe('Engineer Mode question data and selection', () => {
  it('has 40 valid questions with stable unique ids and four choices each', () => {
    expect(QUESTION_BANK).toHaveLength(40)
    expect(new Set(QUESTION_BANK.map(question => question.id)).size).toBe(40)
    for (const question of QUESTION_BANK) {
      expect(question.choices).toHaveLength(4)
      expect(question.choices.filter(choice => choice.id === question.correctChoiceId)).toHaveLength(1)
      expect(question.explanation.length).toBeGreaterThan(20)
    }
  })

  it('selects ten unique questions with both difficulties in every category', () => {
    const selected = selectQuestions(QUESTION_BANK, seededRandom(12))
    expect(selected).toHaveLength(10)
    expect(new Set(selected.map(question => question.id)).size).toBe(10)
    for (const category of new Set(QUESTION_BANK.map(question => question.category))) {
      const inCategory = selected.filter(question => question.category === category)
      expect(inCategory).toHaveLength(2)
      expect(new Set(inCategory.map(question => question.difficulty))).toEqual(new Set(['introductory', 'intermediate']))
    }
  })

  it('shuffles answer choices without changing their content or correctness', () => {
    const question = QUESTION_BANK[0]!
    const shuffled = shuffleChoices(question, seededRandom(2))
    expect(shuffled.choices.map(choice => choice.id).sort()).toEqual(question.choices.map(choice => choice.id).sort())
    expect(shuffled.correctChoiceId).toBe(question.correctChoiceId)
    expect(shuffled.choices.map(choice => choice.id)).not.toEqual(question.choices.map(choice => choice.id))
  })

  it('requires both difficulties for each category', () => {
    expect(() => selectQuestions(QUESTION_BANK.slice(0, 4), seededRandom(1))).toThrow(/both difficulties/)
  })
})

describe('Engineer Mode scoring and results', () => {
  it('awards base, speed, and consecutive streak bonuses only for correct answers', () => {
    expect(scoreAnswer(true, 20, 0)).toBe(120)
    expect(scoreAnswer(true, 10, 1)).toBe(135)
    expect(scoreAnswer(false, 20, 4)).toBe(0)
    expect(scoreAnswer(true, -1, 0)).toBe(100)
    expect(scoreAnswer(true, 50, 0)).toBe(120)
  })

  it('calculates accuracy and best streak including zero-answer runs', () => {
    expect(calculateResults(7, 3)).toEqual({ correctCount: 7, total: 10, accuracy: 70, bestStreak: 3 })
    expect(calculateResults(0, 0)).toEqual({ correctCount: 0, total: 10, accuracy: 0, bestStreak: 0 })
  })
})

afterEach(() => vi.useRealTimers())
