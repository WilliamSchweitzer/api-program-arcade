import { useState } from 'react'
import { CasualGame } from './game/CasualGame'
import { EngineerGame } from './engineer/EngineerGame'

function App() {
  const [casualMode, setCasualMode] = useState(false)
  const [engineerMode, setEngineerMode] = useState(false)
  return <main className="arcade-shell">
    <div className="scanlines" aria-hidden="true" />
    <header className="topbar">
      <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); setCasualMode(false); setEngineerMode(false) }} aria-label="API Program Arcade home">
        <span className="brand-mark" aria-hidden="true">A<span>/</span></span>
        <span>API<span className="brand-light"> PROGRAM</span><br />ARCADE</span>
      </a><span className="season-tag"><i /> HOLIDAY BUILD · 02</span>
    </header>
    {casualMode ? <CasualGame onExit={() => setCasualMode(false)} /> : engineerMode ? <EngineerGame onExit={() => setEngineerMode(false)} /> : <>
      <section className="hero" id="home" aria-labelledby="hero-title">
        <div className="hero-copy"><p className="eyebrow"><span>✳</span> THE NETWORK IS WARMING UP</p><h1 id="hero-title">API Program<br /><span>Arcade</span></h1><p className="intro">A little friendly competition is<br className="desktop-break" /> making its way through the pipeline.</p><div className="launch-note"><span className="pulse" /> <span>INSERT COIN</span><b>—</b> CASUAL MODE IS ONLINE</div></div>
        <div className="cabinet" aria-label="Arcade cabinet preview"><div className="cabinet-top"><span>GATEWAY 01</span><span className="live"><i /> ONLINE</span></div><div className="screen"><div className="screen-grid" /><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="signal signal-a">GET / HOLIDAY</div><div className="signal signal-b">200 OK ✦</div><div className="pixel-star">✦</div><div className="portal"><span>API</span></div><div className="screen-caption">GOOD THINGS<br />ARE IN THE<br /><strong>QUEUE<span>_</span></strong></div><div className="screen-footer"><span>LATENCY: LOW</span><span>● ● ●</span></div></div><div className="cabinet-controls"><div className="dpad"><span>＋</span></div><div className="control-label">PLAYER 01 <span>READY</span></div><div className="buttons"><i /><i /></div></div><div className="cabinet-base"><span>PRESS START TO CONNECT</span><span>★ ★ ★</span></div></div>
      </section>
      <section className="modes" aria-labelledby="modes-title"><div className="section-heading"><div><p className="eyebrow">// NOW PLAYING</p><h2 id="modes-title">Choose your <span>protocol</span></h2></div><span className="coming-soon">MODE SELECT <b>·</b> PHASE 02</span></div>
        <div className="mode-grid"><button className="mode-card casual" onClick={() => setCasualMode(true)}><span className="card-icon">✳</span><span className="mode-card-copy"><span className="card-kicker">01 / PICK UP & PLAY</span><strong>Casual mode</strong><span>Easy to jump into. Hard to put down.</span></span><span className="card-arrow">↗</span><span className="card-line" /></button><button className="mode-card engineer" onClick={() => setEngineerMode(true)}><span className="card-icon">⌘</span><span className="mode-card-copy"><span className="card-kicker">02 / THINK & PLAY</span><strong>Engineer mode</strong><span>Technical challenges in APIs, networks & security.</span></span><span className="card-arrow">↗</span><span className="card-line" /></button></div>
      </section>
      <footer><span>BUILT FOR THE HOLIDAY PARTY <b>✳</b></span><span>PACKET SENT <b>·</b> GOOD VIBES INCOMING</span></footer>
    </>}
  </main>
}

export default App
