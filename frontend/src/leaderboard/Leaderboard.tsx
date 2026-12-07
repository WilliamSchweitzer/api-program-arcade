import { useEffect, useState } from 'react'
import { fetchLeaderboard, type GameMode, type Leaderboard as LeaderboardData } from './api'

interface LeaderboardProps { onClose: () => void }

export function Leaderboard({ onClose }: LeaderboardProps) {
  const [mode, setMode] = useState<GameMode>('casual')
  const [data, setData] = useState<LeaderboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true); setError(''); setData(null)
    fetchLeaderboard(mode).then(value => { if (active) setData(value) }).catch(() => { if (active) setError('The leaderboard could not be loaded. Check your connection and try again.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [mode, refresh])

  return <section className="leaderboard-view" aria-labelledby="leaderboard-title">
    <header className="leaderboard-heading"><div><p className="eyebrow">// ARCADE RANKINGS · LIVE DATA</p><h1 id="leaderboard-title">Leader<span>boards</span></h1></div><button className="text-button" onClick={onClose}>← Back to arcade</button></header>
    <div className="leaderboard-panel">
      <div className="leaderboard-tabs" role="tablist" aria-label="Choose game leaderboard">
        <button role="tab" aria-selected={mode === 'casual'} className={mode === 'casual' ? 'active casual-tab' : ''} onClick={() => setMode('casual')}>✳ Casual</button>
        <button role="tab" aria-selected={mode === 'engineer'} className={mode === 'engineer' ? 'active engineer-tab' : ''} onClick={() => setMode('engineer')}>⌘ Engineer</button>
      </div>
      <div className="leaderboard-caption"><span>{mode === 'casual' ? 'PACKET FLIGHT' : 'TECHNICAL CHALLENGE'}</span><span>TOP PLAYER SCORES</span></div>
      {loading ? <p className="leaderboard-state" role="status">Loading rankings…</p> : error ? <p className="leaderboard-state" role="alert">{error} <button className="inline-retry" onClick={() => setRefresh(value => value + 1)}>Retry</button></p> : !data?.entries.length ? <div className="leaderboard-state empty-state"><strong>NO SCORES YET</strong><span>Complete a run to claim the first spot.</span></div> : <div className="leaderboard-table-wrap"><table className="leaderboard-table"><thead><tr><th scope="col">RANK</th><th scope="col">PLAYER</th><th scope="col">SCORE</th><th scope="col">DATE</th></tr></thead><tbody>{data.entries.map(entry => <tr key={entry.playerId}><td><span className={`rank-badge rank-${entry.rank}`}>{String(entry.rank).padStart(2, '0')}</span></td><th scope="row">{entry.displayName}</th><td className="leaderboard-score">{entry.score.toLocaleString()}</td><td>{new Date(entry.achievedAt).toLocaleDateString()}</td></tr>)}</tbody></table></div>}
      <p className="leaderboard-note">Rankings show each player’s best recorded score. Scores are submitted by browser games and can be manipulated.</p>
    </div>
  </section>
}
