import type { GameConfig, Obstacle } from './types'

export type RandomSource = () => number

export function createObstacle(config: GameConfig, random: RandomSource = Math.random, score = 0): Obstacle {
  const gapSize = Math.max(config.minGapSize, config.gapSize - Math.max(0, score) * config.gapReductionPerPoint)
  const margin = 48
  const gapY = margin + gapSize / 2 + random() * (config.height - margin * 2 - gapSize)
  const code = config.statusCodes[Math.floor(random() * config.statusCodes.length)]!
  return { x: config.width + 8, gapY, gapSize, width: config.obstacleWidth, code, scored: false }
}

export function moveObstacles(obstacles: Obstacle[], distance: number, speed: number, leftBoundary = 0): Obstacle[] {
  return obstacles.map((obstacle) => ({ ...obstacle, x: obstacle.x - speed * distance })).filter((obstacle) => obstacle.x + obstacle.width > leftBoundary)
}
