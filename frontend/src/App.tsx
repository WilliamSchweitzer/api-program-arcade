import { useState, type FormEvent } from 'react'
import { CasualGame } from './game/CasualGame'
import { EngineerGame } from './engineer/EngineerGame'
import { clearSavedPlayer, createPlayer, importPlayer, loadSavedPlayer, type PlayerSession } from './leaderboard/api'
import { Leaderboard } from './leaderboard/Leaderboard'

type GameMode = 'casual' | 'engineer'

function App() {
  const [mode, setMode] = useState<GameMode | null>(null)
  const [showLeaderboard, setShowLeaderboard] = useState(false)
  const [player, setPlayer] = useState<PlayerSession | null>(loadSavedPlayer)
  const [identityOpen, setIdentityOpen] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [recoveryToken, setRecoveryToken] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [tokenVisible, setTokenVisible] = useState(false)
  const [copied, setCopied] = useState(false)

  const returnHome = () => { setMode(null); setShowLeaderboard(false); setIdentityOpen(false) }
  const chooseMode = (next: GameMode) => {
    setShowLeaderboard(false)
    if (player) setMode(next)
    else { setMode(next); setIdentityOpen(true) }
  }
  const createIdentity = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    try { setPlayer(await createPlayer(displayName.trim())); setIdentityOpen(false) }
    catch { setError('Could not create a player. Check your name and try again.') }
    finally { setBusy(false) }
  }
  const recoverIdentity = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    try { setPlayer(await importPlayer(recoveryToken.trim())); setIdentityOpen(false); setRecoveryToken('') }
    catch { setError('That recovery token could not be verified.') }
    finally { setBusy(false) }
  }
  const signOut = () => { clearSavedPlayer(); setPlayer(null); setMode(null); setTokenVisible(false) }

  return <main className="arcade-shell">
    <div className="scanlines" aria-hidden="true" />
    <header className="topbar">
      <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); returnHome() }} aria-label="API Program Arcade home">
        <span className="brand-mark" aria-hidden="true">A<span>/</span></span>
        <span>API<span className="brand-light"> PROGRAM</span><br />ARCADE</span>
      </a>
      <div className="topbar-actions"><span className="season-tag"><i /> HOLIDAY BUILD · 05</span><button className="topbar-link" onClick={() => { returnHome(); setShowLeaderboard(true) }}>Leaderboard</button></div>
    </header>
    {mode === 'casual' && player ? <CasualGame player={player} onExit={returnHome} /> : mode === 'engineer' && player ? <EngineerGame player={player} onExit={returnHome} /> : showLeaderboard ? <Leaderboard onClose={returnHome} /> : <>
      <section className="hero" id="home" aria-labelledby="hero-title">
        <div className="hero-copy"><p className="eyebrow"><span>✳</span> THE NETWORK IS WARMING UP</p><h1 id="hero-title">API Program<br /><span>Arcade</span></h1><p className="intro">A little friendly competition is<br className="desktop-break" /> making its way through the pipeline.</p><div className="launch-note"><span className="pulse" /> <span>INSERT COIN</span><b>—</b> CASUAL MODE IS ONLINE</div></div>
        <div className="cabinet" aria-label="Arcade cabinet preview"><div className="cabinet-top"><span>GATEWAY 01</span><span className="live"><i /> ONLINE</span></div><div className="screen"><div className="screen-grid" /><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="signal signal-a">GET / HOLIDAY</div><div className="signal signal-b">200 OK ✦</div><div className="pixel-star">✦</div><div className="portal"><span>API</span></div><div className="screen-caption">GOOD THINGS<br />ARE IN THE<br /><strong>QUEUE<span>_</span></strong></div><div className="screen-footer"><span>LATENCY: LOW</span><span>● ● ●</span></div></div><div className="cabinet-controls"><div className="dpad"><span>＋</span></div><div className="control-label">PLAYER 01 <span>READY</span></div><div className="buttons"><i /><i /></div></div><div className="cabinet-base"><span>PRESS START TO CONNECT</span><span>★ ★ ★</span></div></div>
      </section>
      <section className="modes" aria-labelledby="modes-title"><div className="section-heading"><div><p className="eyebrow">// NOW PLAYING</p><h2 id="modes-title">Choose your <span>protocol</span></h2></div><span className="coming-soon">MODE SELECT <b>·</b> PHASE 05</span></div>
        <div className="mode-grid"><button className="mode-card casual" onClick={() => chooseMode('casual')}><span className="card-icon">✳</span><span className="mode-card-copy"><span className="card-kicker">01 / PICK UP & PLAY</span><strong>Casual mode</strong><span>Easy to jump into. Hard to put down.</span></span><span className="card-arrow">↗</span><span className="card-line" /></button><button className="mode-card engineer" onClick={() => chooseMode('engineer')}><span className="card-icon">⌘</span><span className="mode-card-copy"><span className="card-kicker">02 / THINK & PLAY</span><strong>Engineer mode</strong><span>Technical challenges in APIs, networks & security.</span></span><span className="card-arrow">↗</span><span className="card-line" /></button></div>
      </section>
      <section className="player-bar" aria-label="Player identity">
        {player ? <><span>PLAYING AS <strong>{player.displayName}</strong></span><button className="player-action" onClick={() => { setIdentityOpen(!identityOpen); setTokenVisible(false); setError('') }}>Recovery options</button><button className="player-action" onClick={signOut}>Change player</button></> : <><span>Scores are saved under a player name.</span><button className="player-action" onClick={() => setIdentityOpen(!identityOpen)}>Set up player</button></>}
      </section>
      {identityOpen && <section className="identity-panel" aria-labelledby="identity-title"><div className="identity-heading"><div><p className="eyebrow">// PLAYER PROFILE</p><h2 id="identity-title">{player ? `You’re playing as ${player.displayName}` : 'Choose a player name'}</h2></div><button className="text-button" onClick={() => { setIdentityOpen(false); setError('') }}>Close</button></div>
        {error && <p className="identity-error" role="alert">{error}</p>}
        {player ? <div className="recovery-box"><p>Your recovery token links this player across devices. Anyone with it can submit scores as <strong>{player.displayName}</strong>. Keep it private.</p><div className="recovery-controls"><button className="primary-button" onClick={() => setTokenVisible(!tokenVisible)}>{tokenVisible ? 'Hide recovery token' : 'Reveal recovery token'}</button>{tokenVisible && <><code className="recovery-token">{player.token}</code><button className="text-button" onClick={() => { void navigator.clipboard?.writeText(player.token).then(() => setCopied(true)).catch(() => setCopied(false)) }}>{copied ? 'Copied' : 'Copy token'}</button></>}</div><p className="recovery-tip">On another device, choose “Import recovery token” and paste this value.</p></div> : <div className="identity-forms"><form onSubmit={createIdentity}><h3>New player</h3><label htmlFor="display-name">Display name</label><input id="display-name" autoComplete="nickname" maxLength={24} value={displayName} onChange={event => setDisplayName(event.target.value)} required /><button className="primary-button" disabled={busy}>{busy ? 'Creating…' : 'Create player'}</button></form><form onSubmit={recoverIdentity}><h3>Import recovery token</h3><label htmlFor="recovery-token">Recovery token</label><textarea id="recovery-token" value={recoveryToken} onChange={event => setRecoveryToken(event.target.value)} required rows={3} /><button className="text-button" disabled={busy}>Import player</button></form></div>}
      </section>}
      <footer><span>BUILT FOR THE HOLIDAY PARTY <b>✳</b></span><span>PACKET SENT <b>·</b> GOOD VIBES INCOMING</span></footer>
    </>}
  </main>
}

export default App
