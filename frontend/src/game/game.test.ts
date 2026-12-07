import { describe, expect, it } from 'vitest'
import { collidesWithBoundary, collidesWithObstacle } from './collision'
import { createObstacle, moveObstacles } from './obstacles'
import { flap, updatePlayer } from './physics'
import { applyFlap, startGame, updateGame } from './simulation'
import { createPowerUp, movePowerUps, overlapsPlayer } from './powerUps'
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

  it('doubles each gate once while a multiplier is active and then returns to normal', () => {
    const obstacle: Obstacle = { x: 20, gapY: 260, gapSize: 175, width: 76, code: GAME_CONFIG.statusCodes[0]!, scored: false }
    const state = { ...createInitialState(), status: 'playing' as const, player: { x: 100, y: 260, velocityY: 0, radius: 16 }, obstacles: [obstacle], multiplierRemaining: 0.1 }
    const doubled = updateGame(state, 0.05, { ...GAME_CONFIG, obstacleSpeed: 1 }, () => 1)
    expect(doubled.score).toBe(2)
    expect(doubled.obstacles[0]?.scored).toBe(true)
    expect(updateGame(doubled, 0.05, { ...GAME_CONFIG, obstacleSpeed: 1 }, () => 1).score).toBe(2)
    const normal = updateGame({ ...state, multiplierRemaining: 0 }, 0.05, { ...GAME_CONFIG, obstacleSpeed: 1 }, () => 1)
    expect(normal.score).toBe(1)
  })

  it('collects each power-up once and refreshes the multiplier duration', () => {
    const player = { x: 100, y: 260, velocityY: 0, radius: 16 }
    const pickup = { type: 'multiplier' as const, x: 100, y: 260, radius: 13 }
    const state = { ...createInitialState(), status: 'playing' as const, player, powerUps: [pickup], multiplierRemaining: 2 }
    const collected = updateGame(state, 0.05, GAME_CONFIG, () => 1)
    expect(collected.powerUps).toEqual([])
    expect(collected.multiplierRemaining).toBe(GAME_CONFIG.multiplierDuration)
    expect(collected.collectedPowerUp).toBe('multiplier')
    expect(updateGame(collected, 0.05).collectedPowerUp).toBeNull()
  })

  it('collects a shield once and never collects power-ups after Game Over', () => {
    const player = { x: 100, y: 260, velocityY: 0, radius: 16 }
    const pickup = { type: 'shield' as const, x: 100, y: 260, radius: 13 }
    const playing = { ...createInitialState(), status: 'playing' as const, player, powerUps: [pickup] }
    const collected = updateGame(playing, 0.05, GAME_CONFIG, () => 1)
    expect(collected.shields).toBe(1)
    expect(collected.collectedPowerUp).toBe('shield')
    const over = { ...playing, status: 'game-over' as const }
    expect(updateGame(over, 0.05)).toBe(over)
  })

  it('spawns power-ups on a controlled interval and respects the active-item cap', () => {
    const config = { ...GAME_CONFIG, powerUpSpawnInterval: 0.1, powerUpSpawnChance: 1, maxPowerUps: 1 }
    const start = { ...createInitialState(config), status: 'playing' as const, elapsedSincePowerUp: 0.09 }
    const spawned = updateGame(start, 0.05, config, () => 0)
    expect(spawned.powerUps).toHaveLength(1)
    expect(spawned.elapsedSincePowerUp).toBeCloseTo(0.04)
    const capped = updateGame({ ...spawned, elapsedSincePowerUp: 0.09 }, 0.05, config, () => 0)
    expect(capped.powerUps).toHaveLength(1)
  })

  it('lets one shield absorb a collision without consuming it again on the next frame', () => {
    const config = { ...GAME_CONFIG, gravity: 0 }
    const state = { ...createInitialState(config), status: 'playing' as const, shields: 1, player: { x: 100, y: 10, velocityY: 0, radius: 16 } }
    const absorbed = updateGame(state, 0.01, config)
    expect(absorbed.status).toBe('playing')
    expect(absorbed.shields).toBe(0)
    expect(absorbed.collisionGraceRemaining).toBe(config.shieldGraceDuration)
    expect(updateGame(absorbed, 0.05, config).status).toBe('playing')
    let exposed = absorbed
    for (let i = 0; i < 18; i += 1) exposed = updateGame(exposed, 0.05, config)
    expect(exposed.status).toBe('game-over')
  })
})

describe('power-up movement and placement', () => {
  it('places a pickup safely inside an overlapping gate gap and bounds its lifetime', () => {
    const obstacle: Obstacle = { x: 800, gapY: 260, gapSize: 150, width: 76, code: GAME_CONFIG.statusCodes[0]!, scored: false }
    const pickup = createPowerUp(GAME_CONFIG, 'shield', () => 0, [obstacle])
    expect(pickup.y).toBe(260)
    expect(pickup.x).toBe(808)
    expect(movePowerUps([pickup], 10, 100)).toEqual([])
    expect(movePowerUps([pickup], 0.1, 100)[0]?.x).toBe(798)
  })

  it('uses deterministic circle overlap for collectible hitboxes', () => {
    const player = { x: 100, y: 100, velocityY: 0, radius: 16 }
    expect(overlapsPlayer(player, { type: 'shield', x: 129, y: 100, radius: 13 })).toBe(true)
    expect(overlapsPlayer(player, { type: 'shield', x: 130, y: 100, radius: 13 })).toBe(false)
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
    const over = updateGame(atEdge, 0.01)
    expect(over.status).toBe('game-over')
    expect(startGame(over).status).toBe('playing')
  })

  it('resets the full run state after Game Over, including player position and difficulty', () => {
    const over = {
      ...createInitialState(), status: 'game-over' as const, score: 12, elapsedSinceSpawn: 1.2,
      player: { x: 300, y: GAME_CONFIG.height - 4, velocityY: 900, radius: GAME_CONFIG.playerRadius },
      obstacles: [createObstacle(GAME_CONFIG, () => 0)],
    }
    const restarted = startGame(over)
    expect(restarted).toEqual({ ...createInitialState(), status: 'playing' })
    expect(difficultyForScore(restarted.score)).toEqual(difficultyForScore(0))
  })

  it('supports repeated consecutive resets from successive Game Over states', () => {
    let state = createInitialState()
    for (let run = 0; run < 3; run += 1) {
      state = startGame({ ...state, status: run === 0 ? 'ready' : 'game-over', score: run + 3,
        player: { ...state.player, x: 500, y: GAME_CONFIG.height, velocityY: 700 },
        obstacles: [createObstacle(GAME_CONFIG, () => 0)], elapsedSinceSpawn: 1 })
      expect(state.status).toBe('playing')
      expect(state.player).toEqual(createInitialState().player)
      expect(state.obstacles).toEqual([])
      expect(state.score).toBe(0)
      expect(state.elapsedSinceSpawn).toBe(0)
    }
  })
})
