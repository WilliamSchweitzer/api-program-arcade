import { useCallback, useEffect, useRef, useState } from 'react'
import { GameAudio, readAudioPreferences } from '../game/audio'
import { QUESTION_BANK } from './questions'
import { QUESTIONS_PER_RUN, selectQuestions, shuffleChoices } from './selection'
import { calculateResults, scoreAnswer } from './scoring'
import type { Question } from './types'
import { submitScore, type PlayerSession } from '../leaderboard/api'

export const QUESTION_SECONDS = 20
type Phase = 'ready' | 'question' | 'feedback' | 'results'
type ResolvedAnswer = { choiceId: string | null; points: number; correct: boolean }

interface EngineerGameProps { onExit: () => void; player: PlayerSession }

export function EngineerGame({ onExit, player }: EngineerGameProps) {
  const [phase, setPhase] = useState<Phase>('ready')
  const [run, setRun] = useState<Question[]>([])
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [remaining, setRemaining] = useState(QUESTION_SECONDS)
  const [answer, setAnswer] = useState<ResolvedAnswer | null>(null)
  const [scoreSubmission, setScoreSubmission] = useState<'idle' | 'pending' | 'saved' | 'failed'>('idle')
  const [audioEnabled] = useState(() => readAudioPreferences().enabled)
  const audioRef = useRef<GameAudio | null>(null)
  if (!audioRef.current) audioRef.current = new GameAudio(readAudioPreferences())
  const audio = audioRef.current
  const answeredRef = useRef(false)
  const deadlineRef = useRef(0)
  const remainingRef = useRef(QUESTION_SECONDS)
  const submissionIdRef = useRef(crypto.randomUUID())
  const submittedRef = useRef(false)
  const question = run[index]

  useEffect(() => () => { void audio.dispose() }, [audio])

  const start = useCallback(() => {
    const selected = selectQuestions(QUESTION_BANK)
    setRun(selected.map(item => shuffleChoices(item)))
    setIndex(0); setScore(0); setCorrectCount(0); setStreak(0); setBestStreak(0)
    setAnswer(null); setRemaining(QUESTION_SECONDS); remainingRef.current = QUESTION_SECONDS; answeredRef.current = false
    submissionIdRef.current = crypto.randomUUID()
    submittedRef.current = false
    setScoreSubmission('idle')
    audio.unlock()
    setPhase('question')
  }, [audio])

  const resolve = useCallback((choiceId: string | null) => {
    if (answeredRef.current || phase !== 'question' || !question) return
    answeredRef.current = true
    const correct = choiceId === question.correctChoiceId
    const points = scoreAnswer(correct, remainingRef.current, streak)
    setAnswer({ choiceId, points, correct })
    if (correct) {
      const nextStreak = streak + 1
      setScore(value => value + points); setCorrectCount(value => value + 1)
      setStreak(nextStreak); setBestStreak(value => Math.max(value, nextStreak))
      audio.play('gate-score')
    } else {
      setStreak(0); audio.play(choiceId === null ? 'game-over' : 'shield-break')
    }
    setPhase('feedback')
  }, [audio, phase, question, streak])

  useEffect(() => {
    if (phase !== 'question') return
    deadlineRef.current = Date.now() + QUESTION_SECONDS * 1000
    let lastSecond = QUESTION_SECONDS
    const tick = () => {
      if (answeredRef.current) return
      const next = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000))
      remainingRef.current = next
      setRemaining(next)
      if (next !== lastSecond) lastSecond = next
      if (next <= 0 && !answeredRef.current) resolve(null)
    }
    const timer = window.setInterval(tick, 200)
    return () => window.clearInterval(timer)
  }, [phase, index, resolve])

  const continueRun = () => {
    if (phase !== 'feedback' || !answer) return
    if (index + 1 >= run.length) {
      setPhase('results'); audio.play('power-up')
      if (!submittedRef.current) {
        submittedRef.current = true
        setScoreSubmission('pending')
        void submitScore(player, 'engineer', score, submissionIdRef.current)
          .then(() => setScoreSubmission('saved'))
          .catch(() => setScoreSubmission('failed'))
      }
    } else {
      setIndex(value => value + 1); setAnswer(null); answeredRef.current = false
      setRemaining(QUESTION_SECONDS); remainingRef.current = QUESTION_SECONDS; setPhase('question')
    }
  }

  return <section className="engineer-view" aria-labelledby="engineer-title">
    <header className="game-heading engineer-heading"><div><p className="eyebrow">// ENGINEER MODE · TECHNICAL CHALLENGE</p><h1 id="engineer-title">Engineer <span>Mode</span></h1></div><button className="text-button" onClick={onExit}>← Back to arcade</button></header>
    {phase === 'ready' && <div className="engineer-panel ready-panel"><p className="engineer-kicker">SYSTEM CHECK · READY</p><h2>Think like an engineer.</h2><p>Ten quick challenges across HTTP, gateways, identity, networking, and API security. Read the explanation after each answer and build your streak.</p><div className="ready-facts"><span><b>10</b> QUESTIONS</span><span><b>20s</b> PER QUESTION</span><span><b>5</b> CATEGORIES</span></div><button className="primary-button" onClick={start}>Start challenge <span aria-hidden="true">→</span></button></div>}
    {(phase === 'question' || phase === 'feedback') && question && <div className="engineer-panel challenge-panel">
      <div className="engineer-hud"><span>QUESTION <b>{index + 1}</b> / {QUESTIONS_PER_RUN}</span><span>SCORE <b>{score}</b></span><span>STREAK <b>{streak}</b></span><span className={`engineer-timer${remaining <= 5 ? ' urgent' : ''}`} aria-label={`${remaining} seconds remaining`}>{remaining}<small>s</small></span></div>
      <div className="progress-track" role="progressbar" aria-label="Question progress" aria-valuemin={1} aria-valuemax={QUESTIONS_PER_RUN} aria-valuenow={index + 1}><span style={{ width: `${(index + 1) / QUESTIONS_PER_RUN * 100}%` }} /></div>
      <div className="question-meta"><span className="category-tag">{question.category}</span><span>{question.difficulty.toUpperCase()}</span></div>
      <h2 className="question-text" aria-live="polite">{question.text}</h2>
      <div className="answer-list" role="group" aria-label="Answer choices">{question.choices.map((choice, choiceIndex) => {
        const isCorrect = choice.id === question.correctChoiceId
        const isSelected = answer?.choiceId === choice.id
        const stateClass = answer ? isCorrect ? ' correct' : isSelected ? ' incorrect' : '' : ''
        return <button key={choice.id} className={`answer-choice${stateClass}`} disabled={phase !== 'question'} aria-pressed={isSelected} onClick={() => resolve(choice.id)}><span className="choice-letter">{String.fromCharCode(65 + choiceIndex)}</span><span>{choice.text}</span><span className="choice-state" aria-hidden="true">{answer && isCorrect ? '✓' : answer && isSelected ? '×' : ''}</span></button>
      })}</div>
      {phase === 'feedback' && answer && <div className={`answer-feedback ${answer.correct ? 'feedback-correct' : 'feedback-missed'}`} role="status"><div><strong>{answer.choiceId === null ? 'Time’s up' : answer.correct ? 'Correct!' : 'Not quite.'}</strong><span>{answer.correct ? ` +${answer.points} points` : answer.choiceId === null ? ' No points this time.' : ' 0 points'}</span></div><p>{question.explanation}</p><button className="primary-button continue-button" onClick={continueRun}>{index + 1 === run.length ? 'View results' : 'Continue'} <span aria-hidden="true">→</span></button></div>}
    </div>}
    {phase === 'results' && <div className="engineer-panel results-panel"><p className="engineer-kicker">CHALLENGE COMPLETE</p><h2>Run <span>complete.</span></h2><div className="final-score"><strong>{score}</strong><span>POINTS</span></div><p role="status" className="engineer-kicker">{scoreSubmission === 'pending' ? 'SAVING SCORE…' : scoreSubmission === 'saved' ? 'SCORE SAVED TO LEADERBOARD' : scoreSubmission === 'failed' ? 'SCORE COULD NOT BE SAVED · YOUR RUN IS STILL COMPLETE' : ''}</p><div className="results-grid"><div><strong>{correctCount}<small> / {QUESTIONS_PER_RUN}</small></strong><span>CORRECT</span></div><div><strong>{calculateResults(correctCount, bestStreak).accuracy}<small>%</small></strong><span>ACCURACY</span></div><div><strong>{bestStreak}</strong><span>BEST STREAK</span></div></div><div className="result-actions"><button className="primary-button" onClick={start}>Play again <span aria-hidden="true">↻</span></button><button className="text-button" onClick={onExit}>Return to arcade</button></div></div>}
    {phase !== 'ready' && <p className="engineer-footnote">PLAYER: {player.displayName}{audioEnabled ? ' · SFX ENABLED' : ' · SFX MUTED'}</p>}
  </section>
}
