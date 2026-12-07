export const DEFAULT_SCORING = { basePoints: 100, maxSpeedBonus: 20, streakBonus: 25 } as const

export function scoreAnswer(correct: boolean, secondsRemaining: number, streakBefore: number, secondsPerQuestion = 20): number {
  if (!correct) return 0
  const speed = Math.floor(DEFAULT_SCORING.maxSpeedBonus * Math.max(0, Math.min(secondsPerQuestion, secondsRemaining)) / secondsPerQuestion)
  return DEFAULT_SCORING.basePoints + speed + Math.max(0, streakBefore) * DEFAULT_SCORING.streakBonus
}

export function calculateResults(correctCount: number, bestStreak: number, total = 10) {
  return { correctCount, total, accuracy: total === 0 ? 0 : Math.round(correctCount / total * 100), bestStreak }
}
