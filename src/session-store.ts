import fs from 'fs'
import path from 'path'

const SESSIONS_DIR = path.resolve(process.env.SESSIONS_DIR || '.sessions')

export function saveSession(sessionId: string, messages: any[]): void {
  fs.mkdirSync(SESSIONS_DIR, { recursive: true })
  const filePath = path.join(SESSIONS_DIR, `${sessionId}.json`)
  fs.writeFileSync(filePath, JSON.stringify(messages), 'utf-8')
}

export function loadSession(sessionId: string): any[] | null {
  const filePath = path.join(SESSIONS_DIR, `${sessionId}.json`)
  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}
