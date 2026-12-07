import { describe, expect, it } from 'vitest'
import { GameEffects, triggerPassedGateEffects } from './effects'
import { createInitialState } from './types'

describe('visual effects lifecycle', () => {
  it('emits bounded flap and gate bursts that fade and expire', () => {
    const effects = new GameEffects()
    effects.flap(100, 200)
    expect(effects.particles).toHaveLength(5)
    const first = effects.particles[0]!
    const x = first.x
    effects.update(0.1)
    expect(first.x).not.toBe(x)
    expect(first.age).toBeCloseTo(0.05)

    for (let burst = 0; burst < 10; burst += 1) effects.passedGate(200, 260)
    expect(effects.particles.length).toBeLessThanOrEqual(48)
    for (let step = 0; step < 12; step += 1) effects.update(0.05)
    expect(effects.particles).toHaveLength(0)
  })

  it('clears particles and its animation clock on reset', () => {
    const effects = new GameEffects()
    effects.passedGate(300, 240)
    effects.update(0.05)
    effects.reset()
    expect(effects.particles).toHaveLength(0)
    expect(effects.elapsed).toBe(0)
  })

  it('emits one burst per newly awarded gate point and none for a repeated state', () => {
    const effects = new GameEffects()
    const previous = { ...createInitialState(), status: 'playing' as const, score: 2 }
    const passed = { ...previous, score: 3 }
    triggerPassedGateEffects(previous, passed, effects)
    expect(effects.particles).toHaveLength(10)
    triggerPassedGateEffects(passed, passed, effects)
    expect(effects.particles).toHaveLength(10)
  })
})
