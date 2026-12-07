export const QUESTION_CATEGORIES = ['HTTP fundamentals', 'API gateways', 'Authentication and authorization', 'Networking', 'API security'] as const
export type QuestionCategory = typeof QUESTION_CATEGORIES[number]
export type Difficulty = 'introductory' | 'intermediate'

export interface AnswerChoice { id: string; text: string }
export interface Question {
  id: string
  category: QuestionCategory
  difficulty: Difficulty
  text: string
  choices: readonly [AnswerChoice, AnswerChoice, AnswerChoice, AnswerChoice]
  correctChoiceId: string
  explanation: string
}
