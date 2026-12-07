import type { GameState } from './types'

export interface Particle {
  x: number; y: number; vx: number; vy: number; age: number; lifetime: number; size: number; color: string
}

const MAX_PARTICLES = 48

/** Small bounded visual layer kept outside React and the gameplay simulation. */
export class GameEffects {
  readonly particles: Particle[] = []
  elapsed = 0
  private sequence = 0

  reset(): void {
    this.particles.length = 0
    this.elapsed = 0
    this.sequence = 0
  }

  update(deltaSeconds: number): void {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.05)
    this.elapsed += dt
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const particle = this.particles[i]!
      particle.age += dt
      if (particle.age >= particle.lifetime) {
        this.particles.splice(i, 1)
        continue
      }
      particle.x += particle.vx * dt
      particle.y += particle.vy * dt
      particle.vy += 70 * dt
    }
  }

  flap(x: number, y: number): void {
    this.burst(x - 15, y, 5, '#c8f36a', -1)
  }

  passedGate(x: number, y: number): void {
    this.burst(x, y, 10, '#f08ad2', 1)
  }

  collectedPowerUp(x: number, y: number, type: 'shield' | 'multiplier'): void {
    this.burst(x, y, 12, type === 'shield' ? '#68d9ff' : '#ffbe55', 0)
  }

  absorbedCollision(x: number, y: number): void {
    this.burst(x, y, 18, '#68d9ff', 0)
  }

  private burst(x: number, y: number, count: number, color: string, direction: number): void {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i += 1) {
      const phase = (this.sequence++ * 2.399) % (Math.PI * 2)
      const speed = 34 + (i % 4) * 15
      this.particles.push({
        x, y, vx: Math.cos(phase) * speed + direction * 22,
        vy: Math.sin(phase) * speed, age: 0, lifetime: 0.34 + (i % 3) * 0.08,
        size: 2 + (i % 2), color,
      })
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.save()
    for (let i = 0; i < this.particles.length; i += 1) {
      const particle = this.particles[i]!
      const progress = particle.age / particle.lifetime
      ctx.globalAlpha = 1 - progress
      ctx.fillStyle = particle.color
      ctx.fillRect(particle.x, particle.y, particle.size * (1 - progress * 0.45), particle.size * (1 - progress * 0.45))
    }
    ctx.globalAlpha = 1
    ctx.restore()
  }
}
/** Score changes are the simulation's once-only obstacle-passed signal. */
export function triggerPassedGateEffects(previous: GameState, next: GameState, effects: GameEffects): void {
  const newlyScored = next.obstacles.filter((obstacle, index) => obstacle.scored && !previous.obstacles[index]?.scored).length
  // A gate can leave the active array in the same frame it is scored, so retain
  // the score transition as a once-only fallback for that removed obstacle.
  const passedCount = Math.max(newlyScored, next.score > previous.score ? 1 : 0)
  for (let i = 0; i < passedCount; i += 1) effects.passedGate(next.player.x, next.player.y)
}
