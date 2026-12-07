import { describe, expect, it } from 'vitest'
import { collidesWithBoundary, collidesWithObstacle } from './collision'
import { createObstacle, moveObstacles } from './obstacles'
import { flap, updatePlayer } from './physics'
import { applyFlap, startGame, updateGame } from './simulation'
import { createInitialState, difficultyForScore, GAME_CONFIG, type Obstacle } from './types'

describe('player physics', () => {
  it('applies gravity and a flap impulse', () => {
    const player = { x: 100, y: 200, velocityY: 0, radius: 16 }
    const fallen = updatePlayer(player, 0.1, GAME_CONFIG)
    expect(fallen.velocityY).toBe(125)
    expect(fallen.y).toBe(212.5)
    expect(flap(fallen, GAME_CONFIG).velocityY).toBe(-410)
  })
})

describe('obstacles', () => {
  it('moves obstacles and removes those beyond the play area', () => {
    const obstacle: Obstacle = { x: 20, gapY: 260, gapSize: 175, width: 76, code: GAME_CONFIG.statusCodes[0]!, scored: false }
    expect(moveObstacles([obstacle], 0.1, 100)[0]?.x).toBe(10)
    expect(moveObstacles([obstacle], 1, 100)).toEqual([])
  })

  it('generates an obstacle inside safe vertical bounds deterministically', () => {
    const obstacle = createObstacle(GAME_CONFIG, () => 0)
    expect(obstacle.x).toBe(808)
    expect(obstacle.gapY - obstacle.gapSize / 2).toBe(48)
    expect(obstacle.gapY + obstacle.gapSize / 2).toBeLessThanOrEqual(GAME_CONFIG.height - 48)
    expect(obstacle.code.code).toBe('401')
  })
})

describe('collision detection', () => {
  const obstacle: Obstacle = { x: 100, gapY: 260, gapSize: 150, width: 76, code: GAME_CONFIG.statusCodes[0]!, scored: false }
  it('detects upper and lower obstacle collisions while allowing the gap', () => {
    expect(collidesWithObstacle({ x: 130, y: 80, velocityY: 0, radius: 16 }, obstacle)).toBe(true)
    expect(collidesWithObstacle({ x: 130, y: 440, velocityY: 0, radius: 16 }, obstacle)).toBe(true)
    expect(collidesWithObstacle({ x: 130, y: 260, velocityY: 0, radius: 16 }, obstacle)).toBe(false)
  })
  it('detects top and bottom boundaries', () => {
    expect(collidesWithBoundary({ x: 100, y: 15, velocityY: 0, radius: 16 }, GAME_CONFIG)).toBe(true)
    expect(collidesWithBoundary({ x: 100, y: 505, velocityY: 0, radius: 16 }, GAME_CONFIG)).toBe(true)
    expect(collidesWithBoundary({ x: 100, y: 260, velocityY: 0, radius: 16 }, GAME_CONFIG)).toBe(false)
  })
})

describe('scoring and difficulty', () => {
  it('awards one point when passing a pair and never awards it twice', () => {
    const obstacle: Obstacle = { x: 20, gapY: 260, gapSize: 175, width: 76, code: GAME_CONFIG.statusCodes[0]!, scored: false }
    const state = { ...createInitialState(), status: 'playing' as const, player: { x: 100, y: 260, velocityY: 0, radius: 16 }, obstacles: [obstacle] }
    const passed = updateGame(state, 0.01, { ...GAME_CONFIG, obstacleSpeed: 1 })
    expect(passed.score).toBe(1)
    expect(passed.obstacles[0]?.scored).toBe(true)
    expect(updateGame(passed, 0.01, { ...GAME_CONFIG, obstacleSpeed: 1 }).score).toBe(1)
  })

  it('progresses difficulty while respecting configured limits', () => {
    const initial = difficultyForScore(0)
    const advanced = difficultyForScore(1000)
    expect(advanced.speed).toBeGreaterThan(initial.speed)
    expect(advanced.gapSize).toBe(GAME_CONFIG.minGapSize)
    expect(advanced.spawnInterval).toBe(GAME_CONFIG.minSpawnInterval)
  })
})

describe('game state transitions', () => {
  it('starts, accepts a flap, and transitions to game over on collision', () => {
    const ready = createInitialState()
    expect(ready.status).toBe('ready')
    const playing = startGame(ready)
    expect(playing.status).toBe('playing')
    expect(applyFlap(playing).player.velocityY).toBe(GAME_CONFIG.flapImpulse)
    const atEdge = { ...playing, player: { ...playing.player, y: 10 } }
    expect(updateGame(atEdge, 0.01).status).toBe('game-over')
    expect(startGame(updateGame(atEdge, 0.01)).status).toBe('playing')
  })
})
