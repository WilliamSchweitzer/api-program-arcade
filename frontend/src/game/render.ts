import type { GameConfig, GameState } from './types'
import type { GameEffects } from './effects'

export function renderGame(canvas: HTMLCanvasElement, state: GameState, config: GameConfig, effects?: GameEffects): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const rect = canvas.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const pixelWidth = Math.max(1, Math.round(rect.width * dpr))
  const pixelHeight = Math.max(1, Math.round(rect.height * dpr))
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight }
  ctx.setTransform(pixelWidth / config.width, 0, 0, pixelHeight / config.height, 0, 0)
  const sky = ctx.createLinearGradient(0, 0, 0, config.height)
  sky.addColorStop(0, '#10182a'); sky.addColorStop(.56, '#11172a'); sky.addColorStop(1, '#17152a')
  ctx.fillStyle = sky; ctx.fillRect(0, 0, config.width, config.height)
  const glow = ctx.createRadialGradient(config.width * .58, config.height * .47, 15, config.width * .58, config.height * .47, config.width * .58)
  glow.addColorStop(0, '#5d40732b'); glow.addColorStop(1, '#10182a00')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, config.width, config.height)
  // Fixed coordinates keep the star field deterministic across runs and redraws.
  for (let i = 0; i < 52; i += 1) {
    const x = (i * 193 + 37 + (effects?.elapsed ?? 0) * (i % 3 === 0 ? 4 : 1.4)) % config.width
    const y = (i * 97 + 23 + Math.sin((effects?.elapsed ?? 0) * .7 + i) * 1.5) % config.height
    ctx.globalAlpha = (i % 5 === 0 ? .65 : .28) * (0.84 + Math.sin((effects?.elapsed ?? 0) * 1.8 + i) * .12)
    ctx.fillStyle = i % 7 === 0 ? '#f08ad2' : '#dbe4ff'
    ctx.fillRect(x, y, i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1)
  }
  ctx.globalAlpha = 1
  ctx.strokeStyle = '#8d9abd12'; ctx.lineWidth = 1
  for (let x = 0; x < config.width; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, config.height); ctx.stroke() }
  for (let y = 0; y < config.height; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(config.width, y); ctx.stroke() }
  ctx.strokeStyle = '#f08ad222'; ctx.setLineDash([3, 9])
  ctx.beginPath(); ctx.moveTo(0, config.height * .5); ctx.lineTo(config.width, config.height * .5); ctx.stroke(); ctx.setLineDash([])
  // A dim data packet drifts along the center route to give the network grid a little life.
  const flowX = ((effects?.elapsed ?? 0) * 42) % config.width
  ctx.fillStyle = '#f08ad255'; ctx.fillRect(flowX, config.height * .5 - 1, 3, 2)
  for (const obstacle of state.obstacles) {
    const topHeight = obstacle.gapY - obstacle.gapSize / 2
    const lowerY = obstacle.gapY + obstacle.gapSize / 2
    const panel = ctx.createLinearGradient(obstacle.x, 0, obstacle.x + obstacle.width, 0)
    panel.addColorStop(0, '#25283a'); panel.addColorStop(.5, '#343347'); panel.addColorStop(1, '#20283a')
    ctx.fillStyle = panel; ctx.strokeStyle = '#c8f36a'; ctx.lineWidth = 2
    ctx.fillRect(obstacle.x, 0, obstacle.width, topHeight); ctx.strokeRect(obstacle.x + 1, -1, obstacle.width - 2, topHeight + 1)
    ctx.fillRect(obstacle.x, lowerY, obstacle.width, config.height - lowerY); ctx.strokeRect(obstacle.x + 1, lowerY, obstacle.width - 2, config.height - lowerY)
    ctx.fillStyle = '#c8f36a'; ctx.fillRect(obstacle.x - 4, topHeight - 7, obstacle.width + 8, 7); ctx.fillRect(obstacle.x - 4, lowerY, obstacle.width + 8, 7)
    ctx.fillStyle = '#ffffff0a'
    for (let y = 18; y < topHeight - 18; y += 22) ctx.fillRect(obstacle.x + 9, y, obstacle.width - 18, 1)
    for (let y = lowerY + 20; y < config.height - 12; y += 22) ctx.fillRect(obstacle.x + 9, y, obstacle.width - 18, 1)
    ctx.fillStyle = '#f08ad2'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center'
    ctx.fillText(obstacle.code.code, obstacle.x + obstacle.width / 2, Math.max(25, topHeight - 13))
    ctx.font = '7px monospace'; ctx.fillStyle = '#c4bfd0'
    ctx.fillText(obstacle.code.label, obstacle.x + obstacle.width / 2, Math.max(35, topHeight - 3), obstacle.width - 8)
    ctx.font = 'bold 14px monospace'; ctx.fillStyle = '#f08ad2'
    ctx.fillText(obstacle.code.code, obstacle.x + obstacle.width / 2, Math.min(config.height - 25, lowerY + 22))
    ctx.font = '7px monospace'; ctx.fillStyle = '#c4bfd0'
    ctx.fillText(obstacle.code.label, obstacle.x + obstacle.width / 2, Math.min(config.height - 8, lowerY + 37), obstacle.width - 8)
  }
  for (const powerUp of state.powerUps) {
    const shield = powerUp.type === 'shield'
    const color = shield ? '#68d9ff' : '#ffbe55'
    ctx.save()
    ctx.shadowColor = color; ctx.shadowBlur = 15
    ctx.fillStyle = '#121a2a'; ctx.strokeStyle = color; ctx.lineWidth = 3
    ctx.beginPath(); ctx.arc(powerUp.x, powerUp.y, powerUp.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.shadowBlur = 0; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    if (shield) {
      ctx.beginPath(); ctx.moveTo(powerUp.x, powerUp.y - 8); ctx.lineTo(powerUp.x + 7, powerUp.y - 5)
      ctx.lineTo(powerUp.x + 6, powerUp.y + 2); ctx.lineTo(powerUp.x, powerUp.y + 8)
      ctx.lineTo(powerUp.x - 6, powerUp.y + 2); ctx.lineTo(powerUp.x - 7, powerUp.y - 5)
      ctx.closePath(); ctx.stroke()
    } else {
      ctx.font = 'bold 12px monospace'
      ctx.fillText('2×', powerUp.x, powerUp.y + 1)
    }
    ctx.restore()
  }
  if (effects) effects.draw(ctx)
  // A short request trail gives the packet a clear direction of travel.
  const bob = Math.sin((effects?.elapsed ?? 0) * 5) * 1.8
  const tailLength = Math.min(82, 54 + Math.abs(state.player.velocityY) * .045)
  const trail = ctx.createLinearGradient(state.player.x - tailLength, state.player.y, state.player.x - 10, state.player.y)
  trail.addColorStop(0, '#c8f36a00'); trail.addColorStop(1, '#c8f36a66')
  ctx.fillStyle = trail; ctx.beginPath(); ctx.moveTo(state.player.x - 8, state.player.y + bob - 5); ctx.lineTo(state.player.x - tailLength, state.player.y + bob - 15); ctx.lineTo(state.player.x - tailLength, state.player.y + bob + 15); ctx.lineTo(state.player.x - 8, state.player.y + bob + 5); ctx.fill()
  ctx.save(); ctx.translate(state.player.x, state.player.y + bob)
  if (state.shields > 0 || state.collisionGraceRemaining > 0) {
    ctx.strokeStyle = '#68d9ff'; ctx.lineWidth = 3
    ctx.globalAlpha = state.collisionGraceRemaining > 0 && Math.floor((effects?.elapsed ?? 0) * 18) % 2 === 0 ? .35 : .9
    ctx.shadowColor = '#68d9ff'; ctx.shadowBlur = 17
    ctx.beginPath(); ctx.arc(0, 0, 25, 0, Math.PI * 2); ctx.stroke()
    ctx.globalAlpha = 1; ctx.shadowBlur = 0
  }
  ctx.rotate(Math.max(-.2, Math.min(.2, state.player.velocityY / 1800)))
  ctx.shadowColor = '#c8f36a'; ctx.shadowBlur = 16 + Math.sin((effects?.elapsed ?? 0) * 6) * 2
  ctx.fillStyle = '#c8f36a'; ctx.strokeStyle = '#f1f0ec'; ctx.lineWidth = 3
  ctx.beginPath(); ctx.roundRect(-18, -12, 36, 24, 7); ctx.fill(); ctx.stroke()
  ctx.shadowBlur = 0
  ctx.fillStyle = '#101620'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('REQ', 0, 1)
  ctx.restore()
}
