import type { GameConfig, Obstacle, Player } from './types'

export function collidesWithBoundary(player: Player, config: GameConfig): boolean {
  return player.y - player.radius <= 0 || player.y + player.radius >= config.height
}

export function collidesWithObstacle(player: Player, obstacle: Obstacle): boolean {
  const closestX = Math.max(obstacle.x, Math.min(player.x, obstacle.x + obstacle.width))
  const dx = player.x - closestX
  if (Math.abs(dx) >= player.radius) return false
  const upperBottom = obstacle.gapY - obstacle.gapSize / 2
  const lowerTop = obstacle.gapY + obstacle.gapSize / 2
  return player.y - player.radius < upperBottom || player.y + player.radius > lowerTop
}

export function hasCollision(player: Player, obstacles: Obstacle[], config: GameConfig): boolean {
  return collidesWithBoundary(player, config) || obstacles.some((obstacle) => collidesWithObstacle(player, obstacle))
}
