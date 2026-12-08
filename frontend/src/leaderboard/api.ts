export type GameMode = 'casual' | 'engineer'

export interface PlayerSession {
  playerId: string
  displayName: string
  token: string
}

export interface LeaderboardEntry {
  rank: number
  playerId: string
  displayName: string
  score: number
  achievedAt: string
}

export interface Leaderboard {
  gameMode: GameMode
  entries: LeaderboardEntry[]
}

const PLAYER_STORAGE_KEY = 'api-program-arcade-player'
const API_BASE = `${import.meta.env.BASE_URL}api`

function apiError(response: Response): Error {
  return new Error(`Request failed (${response.status})`)
}

export function loadSavedPlayer(): PlayerSession | null {
  try {
    const raw = localStorage.getItem(PLAYER_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    const value = parsed as Partial<PlayerSession>
    if (typeof value.playerId !== 'string' || typeof value.displayName !== 'string' || typeof value.token !== 'string') return null
    return { playerId: value.playerId, displayName: value.displayName, token: value.token }
  } catch {
    return null
  }
}

export function savePlayer(player: PlayerSession): void {
  localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(player))
}

export function clearSavedPlayer(): void {
  localStorage.removeItem(PLAYER_STORAGE_KEY)
}

export async function createPlayer(displayName: string): Promise<PlayerSession> {
  const response = await fetch(`${API_BASE}/players`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  })
  if (!response.ok) throw apiError(response)
  const player = await response.json() as PlayerSession
  if (!player.playerId || !player.displayName || !player.token) throw new Error('The server returned an invalid player session.')
  savePlayer(player)
  return player
}

export async function importPlayer(token: string): Promise<PlayerSession> {
  const response = await fetch(`${API_BASE}/players/me`, { headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) throw apiError(response)
  const profile = await response.json() as { playerId: string; displayName: string }
  if (!profile.playerId || !profile.displayName) throw new Error('The server returned an invalid player profile.')
  const player = { ...profile, token }
  savePlayer(player)
  return player
}

export async function fetchLeaderboard(gameMode: GameMode): Promise<Leaderboard> {
  const response = await fetch(`${API_BASE}/leaderboards/${gameMode}?limit=50`)
  if (!response.ok) throw apiError(response)
  return await response.json() as Leaderboard
}

export async function submitScore(player: PlayerSession, gameMode: GameMode, score: number, submissionId: string): Promise<void> {
  const response = await fetch(`${API_BASE}/scores`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${player.token}` },
    body: JSON.stringify({ gameMode, score, submissionId }),
  })
  if (!response.ok) throw apiError(response)
}
