import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { applyFlap, startGame, updateGame } from './simulation'
import { createInitialState, GAME_CONFIG } from './types'
import { renderGame } from './render'
import { GameEffects, triggerPassedGateEffects } from './effects'
import { GameAudio, readAudioPreferences, type AudioPreferences } from './audio'
import { submitScore, type PlayerSession } from '../leaderboard/api'

interface CasualGameProps { onExit: () => void; player: PlayerSession }

export function CasualGame({ onExit, player }: CasualGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef(createInitialState())
  const lastTimeRef = useRef<number | null>(null)
  const effectsRef = useRef(new GameEffects())
  const [status, setStatus] = useState(stateRef.current.status)
  const [score, setScore] = useState(0)
  const [scorePulse, setScorePulse] = useState(0)
  const [powerUpLabel, setPowerUpLabel] = useState('')
  const [audioPreferences, setAudioPreferences] = useState<AudioPreferences>(readAudioPreferences)
  const [scoreSubmission, setScoreSubmission] = useState<'idle' | 'pending' | 'saved' | 'failed'>('idle')
  const submissionIdRef = useRef(crypto.randomUUID())
  const submittedRef = useRef(false)
  const audioRef = useRef<GameAudio | null>(null)
  if (!audioRef.current) audioRef.current = new GameAudio(audioPreferences)
  const audio = audioRef.current

  const syncState = useCallback(() => {
    const state = stateRef.current
    setStatus(state.status); setScore(state.score)
    const activePowerUps = [
      ...(state.shields > 0 ? [`SHIELD ×${state.shields}`] : []),
      ...(state.multiplierRemaining > 0 ? [`2× · ${Math.ceil(state.multiplierRemaining)}s`] : []),
    ]
    setPowerUpLabel(activePowerUps.join(' · '))
  }, [])
  const begin = useCallback(() => {
    const restarting = stateRef.current.status === 'game-over'
    audio.unlock()
    submissionIdRef.current = crypto.randomUUID()
    submittedRef.current = false
    setScoreSubmission('idle')
    if (restarting) audio.play('restart')
    effectsRef.current.reset()
    stateRef.current = startGame(stateRef.current)
    lastTimeRef.current = null
    syncState()
  }, [audio, syncState])
  const saveFinalScore = useCallback((finalScore: number) => {
    if (submittedRef.current) return
    submittedRef.current = true
    setScoreSubmission('pending')
    void submitScore(player, 'casual', finalScore, submissionIdRef.current)
      .then(() => setScoreSubmission('saved'))
      .catch(() => setScoreSubmission('failed'))
  }, [player])
  const input = useCallback(() => {
    if (stateRef.current.status === 'ready' || stateRef.current.status === 'game-over') begin()
    else {
      audio.unlock()
      stateRef.current = applyFlap(stateRef.current)
      effectsRef.current.flap(stateRef.current.player.x, stateRef.current.player.y)
      audio.play('flap')
    }
  }, [audio, begin])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let frame = 0
    const tick = (now: number) => {
      const last = lastTimeRef.current
      lastTimeRef.current = now
      if (last !== null) effectsRef.current.update((now - last) / 1000)
      if (last !== null && stateRef.current.status === 'playing') {
        const previous = stateRef.current
        stateRef.current = updateGame(previous, (now - last) / 1000)
        const next = stateRef.current
        if (next.collectedPowerUp) {
          effectsRef.current.collectedPowerUp(next.player.x, next.player.y, next.collectedPowerUp)
          audio.play('power-up')
        }
        if (next.shields < previous.shields) effectsRef.current.absorbedCollision(next.player.x, next.player.y)
        if (stateRef.current.score !== previous.score) {
          triggerPassedGateEffects(previous, stateRef.current, effectsRef.current)
          audio.play('gate-score')
          setScorePulse((pulse) => pulse + 1)
          syncState()
        }
        if (stateRef.current.status !== previous.status || Math.ceil(stateRef.current.multiplierRemaining) !== Math.ceil(previous.multiplierRemaining) || stateRef.current.shields !== previous.shields) {
          if (stateRef.current.status === 'game-over') {
            audio.play('game-over')
            saveFinalScore(stateRef.current.score)
          }
          syncState()
        }
      }
      renderGame(canvas, stateRef.current, GAME_CONFIG, effectsRef.current)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    const resize = new ResizeObserver(() => renderGame(canvas, stateRef.current, GAME_CONFIG, effectsRef.current))
    resize.observe(canvas)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.code === 'ArrowUp') {
        if (event.target instanceof HTMLElement && event.target.closest('button, input, select, textarea, [contenteditable="true"]')) return
        event.preventDefault()
        if (event.repeat) return
        input()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { cancelAnimationFrame(frame); resize.disconnect(); window.removeEventListener('keydown', onKeyDown); effectsRef.current.reset(); void audio.dispose() }
  }, [audio, input, saveFinalScore, syncState])

  const toggleAudio = () => setAudioPreferences(audio.setEnabled(!audioPreferences.enabled))
  const changeVolume = (event: ChangeEvent<HTMLInputElement>) => setAudioPreferences(audio.setVolume(Number(event.currentTarget.value)))

  return <section className="game-view" aria-labelledby="game-title">
    <div className="game-heading"><div><p className="eyebrow">// CASUAL MODE · WINTER GATEWAY RUN</p><h1 id="game-title">Packet <span>Flight</span></h1></div><div className="game-actions"><div className="audio-controls"><button className="audio-toggle" type="button" onClick={toggleAudio} aria-pressed={audioPreferences.enabled} aria-label={audioPreferences.enabled ? 'Mute sound effects' : 'Enable sound effects'}><span aria-hidden="true">{audioPreferences.enabled ? '◖))' : '◖×'}</span><span>SFX {audioPreferences.enabled ? 'ON' : 'OFF'}</span></button><label className="volume-control"><span>VOLUME</span><input aria-label="Sound effect volume" type="range" min="0" max="1" step="0.05" value={audioPreferences.volume} disabled={!audioPreferences.enabled} onChange={changeVolume} /></label></div><button className="text-button" onClick={() => { stateRef.current = createInitialState(); effectsRef.current.reset(); onExit() }}>← Back to arcade</button></div></div>
    <div className="game-frame">
      <div className="game-hud"><span>REQUEST PACKET <i>● LIVE</i></span><span className="power-up-status" aria-live="polite">{powerUpLabel}</span><strong>SCORE <b key={scorePulse}>{score.toString().padStart(2, '0')}</b></strong></div>
      <canvas ref={canvasRef} className={`game-canvas ${status === 'playing' ? 'is-playing' : ''}`} aria-label="Casual mode game area: guide the request packet between API response code obstacles" onPointerDown={input} />
      {status !== 'playing' && <div className={`game-overlay ${status === 'ready' ? 'ready-overlay' : 'over-overlay'}`} key={status}>
        <p className="eyebrow">{status === 'ready' ? '// WINTER ROUTE READY' : '// CONNECTION LOST'}</p>
        <h2>{status === 'ready' ? 'Deliver the holiday requests.' : 'Run complete.'}</h2>
        <p>{status === 'ready' ? 'Tap, click, or press Space / ↑ to guide your API request through the response codes.' : `Final score: ${score} · ${score} ${score === 1 ? 'gateway' : 'gateways'} passed.`}</p>
        <button className="primary-button" onClick={begin}>{status === 'ready' ? 'Start winter run ↗' : 'Run it back ↻'}</button>
      </div>}
    </div>
    {status === 'game-over' && scoreSubmission !== 'idle' && <p className="game-hint" role="status">{scoreSubmission === 'pending' ? 'SAVING SCORE…' : scoreSubmission === 'saved' ? 'SCORE SAVED TO LEADERBOARD' : 'SCORE COULD NOT BE SAVED · YOUR RUN IS STILL COMPLETE'}</p>}
    <p className="game-hint">SPACE / ↑ · CLICK · TAP <span>DELIVER THE REQUEST. KEEP THE API ONLINE.</span></p>
  </section>
}
