import type { GameConfig, Obstacle, Player, PowerUp, PowerUpType } from './types'
import type { RandomSource } from './obstacles'

export function createPowerUp(config: GameConfig, type: PowerUpType, random: RandomSource, obstacles: Obstacle[]): PowerUp {
  const x = config.width + 8
  const radius = config.powerUpRadius
  const intersectingGate = obstacles.find((obstacle) => x + radius > obstacle.x && x - radius < obstacle.x + obstacle.width)
  const minY = 48 + radius
  const maxY = config.height - minY
  const randomY = minY + random() * (maxY - minY)
  // A collectible sharing a gate's horizontal space sits comfortably inside its safe gap.
  const y = intersectingGate
    ? intersectingGate.gapY
    : randomY
  return { type, x, y, radius }
}

export function movePowerUps(powerUps: PowerUp[], deltaSeconds: number, speed: number): PowerUp[] {
  return powerUps.map((powerUp) => ({ ...powerUp, x: powerUp.x - speed * deltaSeconds })).filter((powerUp) => powerUp.x + powerUp.radius > 0)
}

export function overlapsPlayer(player: Player, powerUp: PowerUp): boolean {
  const dx = player.x - powerUp.x
  const dy = player.y - powerUp.y
  const radius = player.radius + powerUp.radius
  return dx * dx + dy * dy <= radius * radius
}
