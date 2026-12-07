import { QUESTION_CATEGORIES, type Question } from './types'

export const QUESTIONS_PER_RUN = 10

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

export function selectQuestions(bank: readonly Question[], random: () => number = Math.random): Question[] {
  const selected: Question[] = []
  for (const category of QUESTION_CATEGORIES) {
    const candidates = shuffle(bank.filter(question => question.category === category), random)
    const intro = candidates.find(question => question.difficulty === 'introductory')
    const intermediate = candidates.find(question => question.difficulty === 'intermediate')
    if (!intro || !intermediate) throw new Error(`Question bank needs both difficulties for ${category}`)
    selected.push(intro, intermediate)
  }
  return shuffle(selected, random)
}

export function shuffleChoices(question: Question, random: () => number = Math.random): Question {
  return { ...question, choices: shuffle(question.choices, random) as unknown as Question['choices'] }
}
