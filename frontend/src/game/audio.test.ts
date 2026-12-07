import { describe, expect, it } from 'vitest'
import {
  AUDIO_PREFERENCES_KEY, DEFAULT_AUDIO_PREFERENCES, GameAudio, readAudioPreferences,
  type AudioContextLike, type AudioParamLike, type GainNodeLike, type OscillatorNodeLike,
} from './audio'

class TestParam implements AudioParamLike {
  value = 0
  setValueAtTime(value: number) { this.value = value }
  linearRampToValueAtTime(value: number) { this.value = value }
  exponentialRampToValueAtTime(value: number) { this.value = value }
}

class TestGain implements GainNodeLike {
  readonly gain = new TestParam()
  disconnected = false
  connect() {}
  disconnect() { this.disconnected = true }
}

class TestOscillator implements OscillatorNodeLike {
  type: OscillatorType = 'sine'
  readonly frequency = new TestParam()
  onended: (() => void) | null = null
  started = false
  stopped = false
  disconnected = false
  connect() {}
  disconnect() { this.disconnected = true }
  start() { this.started = true }
  stop() { this.stopped = true }
}

class TestContext implements AudioContextLike {
  currentTime = 1
  state: AudioContextState = 'running'
  readonly destination = {}
  readonly gains: TestGain[] = []
  readonly oscillators: TestOscillator[] = []
  resumeCalls = 0
  closed = false
  resumeThrows = false
  createGain() { const gain = new TestGain(); this.gains.push(gain); return gain }
  createOscillator() { const oscillator = new TestOscillator(); this.oscillators.push(oscillator); return oscillator }
  resume() {
    this.resumeCalls += 1
    if (this.resumeThrows) throw new Error('audio unavailable')
    this.state = 'running'
    return Promise.resolve()
  }
  async close() { this.closed = true; this.state = 'closed' }
}

class TestStorage {
  private readonly values = new Map<string, string>()
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
}

describe('audio preferences', () => {
  it('loads defaults and safely clamps persisted values', () => {
    const storage = new TestStorage()
    expect(readAudioPreferences(storage)).toEqual(DEFAULT_AUDIO_PREFERENCES)
    storage.setItem(AUDIO_PREFERENCES_KEY, JSON.stringify({ enabled: false, volume: 1.7 }))
    expect(readAudioPreferences(storage)).toEqual({ enabled: false, volume: 1 })
    storage.setItem(AUDIO_PREFERENCES_KEY, '{broken')
    expect(readAudioPreferences(storage)).toEqual(DEFAULT_AUDIO_PREFERENCES)
  })

  it('persists toggle and volume updates and mute blocks future cues', () => {
    const context = new TestContext()
    const storage = new TestStorage()
    const audio = new GameAudio(DEFAULT_AUDIO_PREFERENCES, () => context, storage)

    audio.play('flap')
    expect(context.oscillators).toHaveLength(1)
    expect(context.oscillators[0]?.started).toBe(true)
    expect(context.oscillators[0]?.stopped).toBe(true)
    audio.setEnabled(false)
    expect(context.gains[0]?.gain.value).toBe(0)
    audio.play('flap')
    expect(context.oscillators).toHaveLength(1)

    audio.setVolume(0.8)
    audio.setEnabled(true)
    expect(context.gains[0]?.gain.value).toBe(0.8)
    expect(readAudioPreferences(storage)).toEqual({ enabled: true, volume: 0.8 })
  })

  it('uses one concise two-note cue for each gate and score event', () => {
    const context = new TestContext()
    const audio = new GameAudio(DEFAULT_AUDIO_PREFERENCES, () => context, new TestStorage())
    audio.play('gate-score')
    expect(context.oscillators).toHaveLength(2)
    expect(context.oscillators.every((oscillator) => oscillator.started && oscillator.stopped)).toBe(true)
  })

  it('resumes a suspended context after interaction and tolerates unsupported audio', async () => {
    const context = new TestContext()
    context.state = 'suspended'
    const audio = new GameAudio(DEFAULT_AUDIO_PREFERENCES, () => context, new TestStorage())
    audio.play('game-over')
    await Promise.resolve()
    expect(context.resumeCalls).toBe(1)
    expect(context.oscillators).toHaveLength(1)

    const blockedContext = new TestContext()
    blockedContext.state = 'suspended'
    blockedContext.resumeThrows = true
    const blocked = new GameAudio(DEFAULT_AUDIO_PREFERENCES, () => blockedContext, new TestStorage())
    expect(() => { blocked.unlock(); blocked.play('flap') }).not.toThrow()

    const unsupported = new GameAudio(DEFAULT_AUDIO_PREFERENCES, undefined, new TestStorage())
    expect(() => { unsupported.unlock(); unsupported.play('restart') }).not.toThrow()
  })

  it('closes its context when the game view is removed', async () => {
    const context = new TestContext()
    const audio = new GameAudio(DEFAULT_AUDIO_PREFERENCES, () => context, new TestStorage())
    audio.play('restart')
    await audio.dispose()
    expect(context.closed).toBe(true)
    expect(context.gains[0]?.disconnected).toBe(true)
  })
})
