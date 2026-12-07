import type { GameConfig, GameState } from './types'

export function renderGame(canvas: HTMLCanvasElement, state: GameState, config: GameConfig): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const rect = canvas.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const pixelWidth = Math.max(1, Math.round(rect.width * dpr))
  const pixelHeight = Math.max(1, Math.round(rect.height * dpr))
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight }
  ctx.setTransform(pixelWidth / config.width, 0, 0, pixelHeight / config.height, 0, 0)
  ctx.fillStyle = '#0d1320'; ctx.fillRect(0, 0, config.width, config.height)
  ctx.strokeStyle = '#273247'; ctx.lineWidth = 1
  for (let x = 0; x < config.width; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, config.height); ctx.stroke() }
  for (let y = 0; y < config.height; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(config.width, y); ctx.stroke() }
  for (const obstacle of state.obstacles) {
    const topHeight = obstacle.gapY - obstacle.gapSize / 2
    const lowerY = obstacle.gapY + obstacle.gapSize / 2
    ctx.fillStyle = '#252c3b'; ctx.strokeStyle = '#c8f36a'; ctx.lineWidth = 3
    ctx.fillRect(obstacle.x, 0, obstacle.width, topHeight); ctx.strokeRect(obstacle.x, -2, obstacle.width, topHeight + 2)
    ctx.fillRect(obstacle.x, lowerY, obstacle.width, config.height - lowerY); ctx.strokeRect(obstacle.x, lowerY, obstacle.width, config.height - lowerY + 2)
    ctx.fillStyle = '#f08ad2'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center'
    ctx.fillText(obstacle.code.code, obstacle.x + obstacle.width / 2, Math.max(25, topHeight - 13))
    ctx.font = '7px monospace'
    ctx.fillText(obstacle.code.label, obstacle.x + obstacle.width / 2, Math.max(35, topHeight - 3), obstacle.width - 8)
    ctx.font = 'bold 14px monospace'
    ctx.fillText(obstacle.code.code, obstacle.x + obstacle.width / 2, Math.min(config.height - 25, lowerY + 22))
    ctx.font = '7px monospace'
    ctx.fillText(obstacle.code.label, obstacle.x + obstacle.width / 2, Math.min(config.height - 8, lowerY + 37), obstacle.width - 8)
  }
  ctx.save(); ctx.translate(state.player.x, state.player.y)
  ctx.fillStyle = '#c8f36a'; ctx.strokeStyle = '#f1f0ec'; ctx.lineWidth = 3
  ctx.beginPath(); ctx.roundRect(-18, -12, 36, 24, 7); ctx.fill(); ctx.stroke()
  ctx.fillStyle = '#101620'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('REQ', 0, 1)
  ctx.restore()
}
