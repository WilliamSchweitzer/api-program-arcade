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
  sky.addColorStop(0, '#10212b'); sky.addColorStop(.56, '#13232b'); sky.addColorStop(1, '#1b252d')
  ctx.fillStyle = sky; ctx.fillRect(0, 0, config.width, config.height)
  const glow = ctx.createRadialGradient(config.width * .58, config.height * .47, 15, config.width * .58, config.height * .47, config.width * .58)
  glow.addColorStop(0, '#b52e3b26'); glow.addColorStop(1, '#10212b00')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, config.width, config.height)
  // Slow, deterministic flakes make the API route feel like a winter night.
  const elapsed = effects?.elapsed ?? 0
  for (let i = 0; i < 42; i += 1) {
    const x = (i * 197 + 31 + Math.sin(elapsed * .35 + i) * 9) % config.width
    const y = (i * 113 + 17 + elapsed * (12 + i % 9)) % config.height
    const size = i % 6 === 0 ? 3 : i % 3 === 0 ? 2 : 1.5
    ctx.globalAlpha = i % 6 === 0 ? .82 : .48
    ctx.fillStyle = '#f3fbff'
    ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill()
  }
  ctx.globalAlpha = 1
  // Fixed coordinates keep the signal lights deterministic across redraws.
  for (let i = 0; i < 52; i += 1) {
    const x = (i * 193 + 37 + (effects?.elapsed ?? 0) * (i % 3 === 0 ? 4 : 1.4)) % config.width
    const y = (i * 97 + 23 + Math.sin((effects?.elapsed ?? 0) * .7 + i) * 1.5) % config.height
    ctx.globalAlpha = (i % 5 === 0 ? .65 : .28) * (0.84 + Math.sin((effects?.elapsed ?? 0) * 1.8 + i) * .12)
    ctx.fillStyle = i % 7 === 0 ? '#f0c96a' : '#e5f2f4'
    ctx.fillRect(x, y, i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1)
  }
  ctx.globalAlpha = 1
  ctx.strokeStyle = '#a9d5d512'; ctx.lineWidth = 1
  for (let x = 0; x < config.width; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, config.height); ctx.stroke() }
  for (let y = 0; y < config.height; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(config.width, y); ctx.stroke() }
  ctx.strokeStyle = '#d94b4b44'; ctx.setLineDash([3, 9])
  ctx.beginPath(); ctx.moveTo(0, config.height * .5); ctx.lineTo(config.width, config.height * .5); ctx.stroke(); ctx.setLineDash([])
  // A dim data packet drifts along the center route to give the network grid a little life.
  const flowX = ((effects?.elapsed ?? 0) * 42) % config.width
  ctx.fillStyle = '#e8c56b99'; ctx.fillRect(flowX, config.height * .5 - 1, 3, 2)
  for (const obstacle of state.obstacles) {
    const topHeight = obstacle.gapY - obstacle.gapSize / 2
    const lowerY = obstacle.gapY + obstacle.gapSize / 2
    const panel = ctx.createLinearGradient(obstacle.x, 0, obstacle.x + obstacle.width, 0)
    panel.addColorStop(0, '#173b35'); panel.addColorStop(.5, '#245047'); panel.addColorStop(1, '#183c37')
    ctx.fillStyle = panel; ctx.strokeStyle = '#d94b4b'; ctx.lineWidth = 2
    ctx.fillRect(obstacle.x, 0, obstacle.width, topHeight); ctx.strokeRect(obstacle.x + 1, -1, obstacle.width - 2, topHeight + 1)
    ctx.fillRect(obstacle.x, lowerY, obstacle.width, config.height - lowerY); ctx.strokeRect(obstacle.x + 1, lowerY, obstacle.width - 2, config.height - lowerY)
    // Candy cane bands make each API response gate read as holiday trim.
    for (const [barY, barH] of [[topHeight - 8, 8], [lowerY, 8]]) {
      ctx.save()
      ctx.beginPath(); ctx.rect(obstacle.x - 4, barY, obstacle.width + 8, barH); ctx.clip()
      ctx.fillStyle = '#fff4df'; ctx.fillRect(obstacle.x - 4, barY, obstacle.width + 8, barH)
      ctx.strokeStyle = '#d94b4b'; ctx.lineWidth = 5
      for (let stripeX = obstacle.x - 12; stripeX < obstacle.x + obstacle.width + 12; stripeX += 12) {
        ctx.beginPath(); ctx.moveTo(stripeX, barY + barH); ctx.lineTo(stripeX + 8, barY); ctx.stroke()
      }
      ctx.restore()
    }
    ctx.fillStyle = '#ffffff0a'
    for (let y = 18; y < topHeight - 18; y += 22) ctx.fillRect(obstacle.x + 9, y, obstacle.width - 18, 1)
    for (let y = lowerY + 20; y < config.height - 12; y += 22) ctx.fillRect(obstacle.x + 9, y, obstacle.width - 18, 1)
    ctx.fillStyle = '#f0c96a'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center'
    ctx.fillText(obstacle.code.code, obstacle.x + obstacle.width / 2, Math.max(25, topHeight - 13))
    ctx.font = '7px monospace'; ctx.fillStyle = '#c4bfd0'
    ctx.fillText(obstacle.code.label, obstacle.x + obstacle.width / 2, Math.max(35, topHeight - 3), obstacle.width - 8)
    ctx.font = 'bold 14px monospace'; ctx.fillStyle = '#f0c96a'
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
  trail.addColorStop(0, '#d94b4b00'); trail.addColorStop(1, '#d94b4b88')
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
  ctx.shadowColor = '#d94b4b'; ctx.shadowBlur = 16 + Math.sin((effects?.elapsed ?? 0) * 6) * 2
  ctx.fillStyle = '#d94b4b'; ctx.strokeStyle = '#fff3d4'; ctx.lineWidth = 3
  ctx.beginPath(); ctx.roundRect(-18, -12, 36, 24, 7); ctx.fill(); ctx.stroke()
  // Tiny Santa cap on the request packet keeps the player character festive.
  ctx.fillStyle = '#fff3d4'; ctx.beginPath(); ctx.roundRect(-14, -18, 22, 5, 2); ctx.fill()
  ctx.fillStyle = '#bd2938'; ctx.beginPath(); ctx.moveTo(-11, -17); ctx.lineTo(-7, -29); ctx.quadraticCurveTo(1, -27, 6, -17); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#fff3d4'; ctx.beginPath(); ctx.arc(-7, -29, 3, 0, Math.PI * 2); ctx.fill()
  ctx.shadowBlur = 0
  ctx.fillStyle = '#fff3d4'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('REQ', 0, 1)
  ctx.restore()
}
