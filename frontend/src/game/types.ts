export type GameStatus = 'ready' | 'playing' | 'game-over'

export interface Player { x: number; y: number; velocityY: number; radius: number }
export interface Obstacle { x: number; gapY: number; gapSize: number; width: number; code: StatusCode; scored: boolean }
export interface StatusCode { code: string; label: string }
export interface GameState { status: GameStatus; player: Player; obstacles: Obstacle[]; score: number; elapsedSinceSpawn: number }
export interface GameConfig {
  width: number; height: number; gravity: number; flapImpulse: number; obstacleSpeed: number
  obstacleWidth: number; gapSize: number; minGapSize: number; spawnInterval: number
  minSpawnInterval: number; speedPerPoint: number; gapReductionPerPoint: number
  intervalReductionPerPoint: number; playerRadius: number; statusCodes: StatusCode[]
}

export const GAME_CONFIG: GameConfig = {
  width: 800, height: 520, gravity: 1250, flapImpulse: -410, obstacleSpeed: 230,
  obstacleWidth: 76, gapSize: 175, minGapSize: 125, spawnInterval: 1.65,
  minSpawnInterval: 1.12, speedPerPoint: 8, gapReductionPerPoint: 2,
  intervalReductionPerPoint: 0.025, playerRadius: 16,
  statusCodes: [
    { code: '401', label: 'UNAUTHORIZED' }, { code: '403', label: 'FORBIDDEN' },
    { code: '429', label: 'RATE LIMITED' }, { code: '500', label: 'SERVER ERROR' },
    { code: '504', label: 'GATEWAY TIMEOUT' },
  ],
}

export function createInitialState(config = GAME_CONFIG): GameState {
  return { status: 'ready', player: { x: config.width * 0.27, y: config.height / 2, velocityY: 0, radius: config.playerRadius }, obstacles: [], score: 0, elapsedSinceSpawn: 0 }
}

export function difficultyForScore(score: number, config = GAME_CONFIG) {
  return {
    speed: config.obstacleSpeed + Math.max(0, score) * config.speedPerPoint,
    gapSize: Math.max(config.minGapSize, config.gapSize - Math.max(0, score) * config.gapReductionPerPoint),
    spawnInterval: Math.max(config.minSpawnInterval, config.spawnInterval - Math.max(0, score) * config.intervalReductionPerPoint),
  }
}
