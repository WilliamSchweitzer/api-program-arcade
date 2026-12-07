import { hasCollision } from './collision'
import { difficultyForScore, GAME_CONFIG, type GameConfig, type GameState } from './types'
import { createObstacle, moveObstacles, type RandomSource } from './obstacles'
import { flap, updatePlayer } from './physics'

export function startGame(state: GameState): GameState {
  if (state.status !== 'ready' && state.status !== 'game-over') return state
  return { ...state, status: 'playing', player: { ...state.player, velocityY: 0 }, obstacles: [], score: 0, elapsedSinceSpawn: 0 }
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
  obstacles = obstacles.map((obstacle) => {
    if (!obstacle.scored && obstacle.x + obstacle.width < player.x) { score += 1; return { ...obstacle, scored: true } }
    return obstacle
  })
  return { status: hasCollision(player, obstacles, config) ? 'game-over' : 'playing', player, obstacles, score, elapsedSinceSpawn }
}
