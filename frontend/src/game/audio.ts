export interface AudioPreferences {
  enabled: boolean
  volume: number
}

export type SoundEvent = 'flap' | 'gate-score' | 'game-over' | 'restart' | 'power-up' | 'shield-break'

export interface AudioParamLike {
  value: number
  setValueAtTime(value: number, time: number): void
  linearRampToValueAtTime(value: number, time: number): void
  exponentialRampToValueAtTime(value: number, time: number): void
}

export interface GainNodeLike {
  gain: AudioParamLike
  connect(destination: unknown): void
  disconnect(): void
}

export interface OscillatorNodeLike {
  type: OscillatorType
  frequency: AudioParamLike
  connect(destination: unknown): void
  disconnect(): void
  start(time?: number): void
  stop(time?: number): void
  onended: ((event: Event) => unknown) | null
}

export interface AudioContextLike {
  readonly currentTime: number
  readonly state: AudioContextState
  readonly destination: unknown
  createGain(): GainNodeLike
  createOscillator(): OscillatorNodeLike
  resume(): Promise<void>
  close(): Promise<void>
}

export const AUDIO_PREFERENCES_KEY = 'api-program-arcade-audio'
export const DEFAULT_AUDIO_PREFERENCES: AudioPreferences = { enabled: true, volume: 0.35 }

type ContextFactory = () => AudioContextLike
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

function clampVolume(volume: number): number {
  return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : DEFAULT_AUDIO_PREFERENCES.volume
}

export function readAudioPreferences(storage: StorageLike | undefined = getStorage()): AudioPreferences {
  if (!storage) return { ...DEFAULT_AUDIO_PREFERENCES }
  try {
    const stored: unknown = JSON.parse(storage.getItem(AUDIO_PREFERENCES_KEY) ?? 'null')
    if (typeof stored !== 'object' || stored === null) return { ...DEFAULT_AUDIO_PREFERENCES }
    const value = stored as Partial<AudioPreferences>
    return {
      enabled: typeof value.enabled === 'boolean' ? value.enabled : DEFAULT_AUDIO_PREFERENCES.enabled,
      volume: typeof value.volume === 'number' ? clampVolume(value.volume) : DEFAULT_AUDIO_PREFERENCES.volume,
    }
  } catch {
    return { ...DEFAULT_AUDIO_PREFERENCES }
  }
}

function getStorage(): StorageLike | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

function browserContextFactory(): ContextFactory | undefined {
  if (typeof window === 'undefined') return undefined
  const browserWindow = window as Window & { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
  const Context = browserWindow.AudioContext ?? browserWindow.webkitAudioContext
  return Context ? () => new Context() : undefined
}

interface Note {
  frequency: number
  endFrequency: number
  delay: number
  duration: number
  waveform: OscillatorType
}

const sounds: Record<SoundEvent, Note[]> = {
  flap: [{ frequency: 520, endFrequency: 760, delay: 0, duration: 0.075, waveform: 'triangle' }],
  // One rising two-note cue covers both the gate pass and its score award.
  'gate-score': [
    { frequency: 660, endFrequency: 700, delay: 0, duration: 0.09, waveform: 'sine' },
    { frequency: 880, endFrequency: 940, delay: 0.075, duration: 0.13, waveform: 'sine' },
  ],
  'game-over': [{ frequency: 390, endFrequency: 145, delay: 0, duration: 0.28, waveform: 'triangle' }],
  restart: [{ frequency: 300, endFrequency: 520, delay: 0, duration: 0.15, waveform: 'sine' }],
  'power-up': [
    { frequency: 620, endFrequency: 820, delay: 0, duration: 0.08, waveform: 'triangle' },
    { frequency: 820, endFrequency: 1040, delay: 0.07, duration: 0.12, waveform: 'sine' },
  ],
  'shield-break': [{ frequency: 520, endFrequency: 240, delay: 0, duration: 0.18, waveform: 'triangle' }],
}

/** Event-driven synthesized cues. Audio creation and scheduling never touch game state. */
export class GameAudio {
  private context: AudioContextLike | null = null
  private master: GainNodeLike | null = null
  private preferences: AudioPreferences

  constructor(
    preferences: AudioPreferences = readAudioPreferences(),
    private readonly contextFactory: ContextFactory | undefined = browserContextFactory(),
    private readonly storage: StorageLike | undefined = getStorage(),
  ) {
    this.preferences = { enabled: preferences.enabled, volume: clampVolume(preferences.volume) }
  }

  getPreferences(): AudioPreferences {
    return { ...this.preferences }
  }

  setEnabled(enabled: boolean): AudioPreferences {
    this.preferences = { ...this.preferences, enabled }
    this.persist()
    this.updateMasterGain()
    if (enabled) this.unlock()
    return this.getPreferences()
  }

  setVolume(volume: number): AudioPreferences {
    this.preferences = { ...this.preferences, volume: clampVolume(volume) }
    this.persist()
    this.updateMasterGain()
    return this.getPreferences()
  }

  unlock(): void {
    if (!this.preferences.enabled) return
    const context = this.getContext()
    if (context?.state === 'suspended') {
      try { void context.resume().catch(() => undefined) } catch { /* Audio support is optional. */ }
    }
  }

  play(event: SoundEvent): void {
    if (!this.preferences.enabled) return
    const context = this.getContext()
    if (!context) return
    if (context.state !== 'running') {
      try {
        void context.resume().then(() => {
          if (this.preferences.enabled && this.context === context && context.state === 'running') this.schedule(event)
        }).catch(() => undefined)
      } catch { /* Audio support is optional. */ }
      return
    }
    this.schedule(event)
  }

  async dispose(): Promise<void> {
    const context = this.context
    this.context = null
    try { this.master?.disconnect() } catch { /* The context may already be closed. */ }
    this.master = null
    if (context && context.state !== 'closed') await context.close().catch(() => undefined)
  }

  private getContext(): AudioContextLike | null {
    if (this.context) return this.context
    if (!this.contextFactory) return null
    try {
      const context = this.contextFactory()
      const master = context.createGain()
      master.gain.value = this.preferences.enabled ? this.preferences.volume : 0
      master.connect(context.destination)
      this.context = context
      this.master = master
      return context
    } catch {
      return null
    }
  }

  private schedule(event: SoundEvent): void {
    const context = this.context
    const master = this.master
    if (!context || !master || !this.preferences.enabled) return
    const now = context.currentTime
    for (const note of sounds[event]) {
      try {
        const oscillator = context.createOscillator()
        const envelope = context.createGain()
        const start = now + note.delay
        const attackEnd = start + 0.008
        const end = start + note.duration
        oscillator.type = note.waveform
        oscillator.frequency.setValueAtTime(note.frequency, start)
        oscillator.frequency.linearRampToValueAtTime(note.endFrequency, end)
        envelope.gain.setValueAtTime(0.0001, start)
        envelope.gain.linearRampToValueAtTime(0.22, attackEnd)
        envelope.gain.exponentialRampToValueAtTime(0.0001, end)
        oscillator.connect(envelope)
        envelope.connect(master)
        oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect() }
        oscillator.start(start)
        oscillator.stop(end)
      } catch {
        // Browser audio failures must never interfere with the game.
      }
    }
  }

  private updateMasterGain(): void {
    if (!this.master || !this.context) return
    try {
      const now = this.context.currentTime
      const target = this.preferences.enabled ? this.preferences.volume : 0
      this.master.gain.setValueAtTime(target, now)
    } catch { /* Audio parameter updates are best-effort. */ }
  }

  private persist(): void {
    try {
      this.storage?.setItem(AUDIO_PREFERENCES_KEY, JSON.stringify(this.preferences))
    } catch {
      // Private browsing and storage quotas can make local persistence unavailable.
    }
  }
}
