import { hasCollision } from './collision'
import { createInitialState, difficultyForScore, GAME_CONFIG, type GameConfig, type GameState } from './types'
import { createObstacle, moveObstacles, type RandomSource } from './obstacles'
import { flap, updatePlayer } from './physics'
import { createPowerUp, movePowerUps, overlapsPlayer } from './powerUps'

export function startGame(state: GameState, config: GameConfig = GAME_CONFIG): GameState {
  if (state.status !== 'ready' && state.status !== 'game-over') return state
  return { ...createInitialState(config), status: 'playing' }
}

export function applyFlap(state: GameState, config = GAME_CONFIG): GameState {
  if (state.status !== 'playing') return state
  return { ...state, player: flap(state.player, config) }
}

export function updateGame(state: GameState, deltaSeconds: number, config: GameConfig = GAME_CONFIG, random: RandomSource = Math.random): GameState {
  if (state.status !== 'playing') return state
  const dt = Math.min(deltaSeconds, 0.05)
  const difficulty = difficultyForScore(state.score, config)
  const player = updatePlayer(state.player, dt, config)
  let elapsedSinceSpawn = state.elapsedSinceSpawn + dt
  let obstacles = moveObstacles(state.obstacles, dt, difficulty.speed)
  if (elapsedSinceSpawn >= difficulty.spawnInterval) {
    obstacles = [...obstacles, createObstacle(config, random, state.score)]
    elapsedSinceSpawn -= difficulty.spawnInterval
  }
  let score = state.score
  const multiplierActive = state.multiplierRemaining > 0
  obstacles = obstacles.map((obstacle) => {
    if (!obstacle.scored && obstacle.x + obstacle.width < player.x) { score += multiplierActive ? 2 : 1; return { ...obstacle, scored: true } }
    return obstacle
  })
  let elapsedSincePowerUp = state.elapsedSincePowerUp + dt
  let powerUps = movePowerUps(state.powerUps, dt, difficulty.speed)
  if (elapsedSincePowerUp >= config.powerUpSpawnInterval) {
    elapsedSincePowerUp -= config.powerUpSpawnInterval
    if (powerUps.length < config.maxPowerUps && random() < config.powerUpSpawnChance) {
      const type = random() < 0.5 ? 'shield' : 'multiplier'
      powerUps = [...powerUps, createPowerUp(config, type, random, obstacles)]
    }
  }
  let shields = state.shields
  let multiplierRemaining = Math.max(0, state.multiplierRemaining - dt)
  let collectedPowerUp: GameState['collectedPowerUp'] = null
  const collected: typeof powerUps = []
  for (const powerUp of powerUps) {
    if (overlapsPlayer(player, powerUp)) {
      collectedPowerUp = powerUp.type
      if (powerUp.type === 'shield') shields = Math.max(1, shields)
      else multiplierRemaining = config.multiplierDuration
    } else collected.push(powerUp)
  }
  const collisionGraceRemaining = Math.max(0, state.collisionGraceRemaining - dt)
  const collision = collisionGraceRemaining === 0 && hasCollision(player, obstacles, config)
  const absorbed = collision && shields > 0
  if (absorbed) shields -= 1
  return {
    status: collision && !absorbed ? 'game-over' : 'playing', player, obstacles, powerUps: collected, score,
    elapsedSinceSpawn, elapsedSincePowerUp, shields, multiplierRemaining,
    collisionGraceRemaining: absorbed ? config.shieldGraceDuration : collisionGraceRemaining, collectedPowerUp,
  }
}
