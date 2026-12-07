import type { GameConfig, Player } from './types'

export function flap(player: Player, config: GameConfig): Player {
  return { ...player, velocityY: config.flapImpulse }
}

export function updatePlayer(player: Player, deltaSeconds: number, config: GameConfig): Player {
  const velocityY = player.velocityY + config.gravity * deltaSeconds
  return { ...player, velocityY, y: player.y + velocityY * deltaSeconds }
}
