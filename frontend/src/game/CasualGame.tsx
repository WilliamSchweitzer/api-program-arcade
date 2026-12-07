import { useCallback, useEffect, useRef, useState } from 'react'
import { applyFlap, startGame, updateGame } from './simulation'
import { createInitialState, GAME_CONFIG } from './types'
import { renderGame } from './render'
import { GameEffects, triggerPassedGateEffects } from './effects'

interface CasualGameProps { onExit: () => void }

export function CasualGame({ onExit }: CasualGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef(createInitialState())
  const lastTimeRef = useRef<number | null>(null)
  const effectsRef = useRef(new GameEffects())
  const [status, setStatus] = useState(stateRef.current.status)
  const [score, setScore] = useState(0)
  const [scorePulse, setScorePulse] = useState(0)

  const syncState = useCallback(() => { setStatus(stateRef.current.status); setScore(stateRef.current.score) }, [])
  const begin = useCallback(() => { effectsRef.current.reset(); stateRef.current = startGame(stateRef.current); lastTimeRef.current = null; syncState() }, [syncState])
  const input = useCallback(() => {
    if (stateRef.current.status === 'ready' || stateRef.current.status === 'game-over') begin()
    else {
      stateRef.current = applyFlap(stateRef.current)
      effectsRef.current.flap(stateRef.current.player.x, stateRef.current.player.y)
    }
  }, [begin])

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
        if (stateRef.current.score !== previous.score) {
          triggerPassedGateEffects(previous, stateRef.current, effectsRef.current)
          setScorePulse((pulse) => pulse + 1)
          syncState()
        }
        if (stateRef.current.status !== previous.status) syncState()
      }
      renderGame(canvas, stateRef.current, GAME_CONFIG, effectsRef.current)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    const resize = new ResizeObserver(() => renderGame(canvas, stateRef.current, GAME_CONFIG, effectsRef.current))
    resize.observe(canvas)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.code === 'ArrowUp') {
        event.preventDefault()
        if (event.repeat) return
        input()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { cancelAnimationFrame(frame); resize.disconnect(); window.removeEventListener('keydown', onKeyDown); effectsRef.current.reset() }
  }, [input, syncState])

  return <section className="game-view" aria-labelledby="game-title">
    <div className="game-heading"><div><p className="eyebrow">// CASUAL MODE · GATEWAY RUN</p><h1 id="game-title">Packet <span>Flight</span></h1></div><button className="text-button" onClick={onExit}>← Back to arcade</button></div>
    <div className="game-frame">
      <div className="game-hud"><span>REQUEST PACKET <i>● LIVE</i></span><strong>SCORE <b key={scorePulse}>{score.toString().padStart(2, '0')}</b></strong></div>
      <canvas ref={canvasRef} className={`game-canvas ${status === 'playing' ? 'is-playing' : ''}`} aria-label="Casual mode game area: guide the request packet between API response code obstacles" onPointerDown={input} />
      {status !== 'playing' && <div className={`game-overlay ${status === 'ready' ? 'ready-overlay' : 'over-overlay'}`} key={status}>
        <p className="eyebrow">{status === 'ready' ? '// READY TO CONNECT' : '// CONNECTION LOST'}</p>
        <h2>{status === 'ready' ? 'Keep the request moving.' : 'Run complete.'}</h2>
        <p>{status === 'ready' ? 'Tap, click, or press Space / ↑ to flap through the response codes.' : `You passed ${score} ${score === 1 ? 'gateway' : 'gateways'}. Ready for another run?`}</p>
        <button className="primary-button" onClick={begin}>{status === 'ready' ? 'Start run ↗' : 'Restart run ↻'}</button>
      </div>}
    </div>
    <p className="game-hint">SPACE / ↑ · CLICK · TAP <span>PASS THE GATEWAY. KEEP THE REQUEST ALIVE.</span></p>
  </section>
}
