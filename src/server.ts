import { createServer, IncomingMessage, ServerResponse } from 'http'
import { createReimbursementAgent } from './agent.js'
import { saveSession, loadSession } from './session-store.js'
import dotenv from 'dotenv'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'

dotenv.config()

const PORT = parseInt(process.env.PORT || '3000')
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || '.tmp/uploads')

interface Session {
  agent: ReturnType<typeof createReimbursementAgent>
  createdAt: number
}

const sessions = new Map<string, Session>()
const uploadedFiles = new Map<string, { path: string; name: string; size: number }>()

function ensureUploadDir() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true })
}

function getOrCreateSession(sessionId: string): Session {
  let session = sessions.get(sessionId)
  if (!session) {
    const agent = createReimbursementAgent()
    const saved = loadSession(sessionId)
    if (saved) {
      agent.state.messages = saved
    }
    session = { agent, createdAt: Date.now() }
    sessions.set(sessionId, session)
  }
  return session
}

function sendJSON(res: ServerResponse, status: number, data: any) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

function setCORS(res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

async function handleUpload(req: IncomingMessage, res: ServerResponse) {
  const body = await readBody(req)
  const contentType = req.headers['content-type'] || ''
  const boundary = contentType.split('boundary=')[1]
  if (!boundary) {
    return sendJSON(res, 400, { error: 'Missing boundary' })
  }

  const parts = parseMultipart(body, boundary)
  const filePart = parts.find((p) => p.filename)
  if (!filePart) {
    return sendJSON(res, 400, { error: 'No file found' })
  }

  ensureUploadDir()
  const fileId = crypto.randomUUID()
  const filePath = path.join(UPLOAD_DIR, `${fileId}-${filePart.filename}`)
  fs.writeFileSync(filePath, filePart.data)

  uploadedFiles.set(fileId, { path: filePath, name: filePart.filename, size: filePart.data.length })
  sendJSON(res, 200, { fileId, name: filePart.filename, size: filePart.data.length })
}

function parseMultipart(body: Buffer, boundary: string) {
  const parts: Array<{ filename: string; data: Buffer; contentType: string }> = []
  const delim = Buffer.from(`--${boundary}`)
  const sections = []

  let start = 0
  let idx: number
  while ((idx = body.indexOf(delim, start)) !== -1) {
    if (start > 0) sections.push(body.slice(start, idx))
    start = idx + delim.length + 2 // skip \r\n
  }

  for (const section of sections) {
    const headerEnd = section.indexOf('\r\n\r\n')
    if (headerEnd === -1) continue
    const headerStr = section.slice(0, headerEnd).toString()
    const data = section.slice(headerEnd + 4)
    const filenameMatch = headerStr.match(/filename="(.+?)"/)
    if (filenameMatch) {
      parts.push({
        filename: filenameMatch[1],
        data: data.slice(0, data.length - 2), // trim trailing \r\n
        contentType: headerStr.match(/Content-Type:\s*(.+)/)?.[1] || 'application/octet-stream',
      })
    }
  }
  return parts
}

async function handleChatSend(req: IncomingMessage, res: ServerResponse) {
  const body = await readBody(req)
  let parsed: any
  try {
    parsed = JSON.parse(body.toString())
  } catch {
    return sendJSON(res, 400, { error: 'Invalid JSON' })
  }

  const { sessionId, message, files } = parsed
  if (!sessionId || !message) {
    return sendJSON(res, 400, { error: 'Missing sessionId or message' })
  }

  const session = getOrCreateSession(sessionId)

  // Resolve file paths from file IDs
  const filePaths: string[] = []
  if (files && Array.isArray(files)) {
    for (const fileId of files) {
      const uploaded = uploadedFiles.get(fileId)
      if (uploaded) filePaths.push(uploaded.path)
    }
  }

  // Build prompt with file context if any
  let prompt = message
  if (filePaths.length > 0) {
    prompt += `\n\n附件文件路径：\n${filePaths.map((p) => `- ${p}`).join('\n')}`
  }

  // Start agent processing — events will be picked up by SSE connection
  const agent = session.agent
  agent.prompt(prompt).catch((err: Error) => {
    console.error('[Agent Error]', err.message)
  })

  sendJSON(res, 200, { ok: true, sessionId })
}

function handleSSEStream(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`)
  const sessionId = url.searchParams.get('sessionId')
  if (!sessionId) {
    res.writeHead(400, { 'Content-Type': 'text/plain' })
    res.end('Missing sessionId')
    return
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  })

  const send = (event: string, data: any) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  const session = getOrCreateSession(sessionId)
  const agent = session.agent

  const toolTimings = new Map<string, number>()

  const unsubscribe = agent.subscribe((event: any) => {
    switch (event.type) {
      case 'agent_start':
        send('message', { type: 'agent_start', timestamp: Date.now() })
        break

      case 'tool_execution_start':
        toolTimings.set(event.toolCallId, performance.now())
        send('message', {
          type: 'tool_start',
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          args: event.args,
        })
        break

      case 'tool_execution_end': {
        const startedAt = toolTimings.get(event.toolCallId)
        const duration = startedAt ? Math.round(performance.now() - startedAt) : undefined
        toolTimings.delete(event.toolCallId)
        send('message', {
          type: 'tool_end',
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          result: event.result,
          isError: event.isError,
          duration_ms: duration,
        })
        break
      }

      case 'message_start':
        // No action needed — text will stream via message_update
        break

      case 'message_update':
        if (event.assistantMessageEvent?.type === 'text_delta') {
          send('message', {
            type: 'text_delta',
            delta: event.assistantMessageEvent.delta,
          })
        }
        break

      case 'message_end':
        send('message', { type: 'message_end', timestamp: Date.now() })
        break

      case 'agent_end':
        saveSession(sessionId, agent.state.messages)
        send('message', { type: 'agent_end', timestamp: Date.now() })
        break
    }
  })

  req.on('close', () => {
    unsubscribe()
  })
}

function handleDownload(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`)
  const filePath = url.searchParams.get('path')
  if (!filePath || !fs.existsSync(filePath)) {
    res.writeHead(404)
    res.end('Not found')
    return
  }
  const filename = path.basename(filePath)
  res.writeHead(200, {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
  })
  fs.createReadStream(filePath).pipe(res)
}

const server = createServer(async (req, res) => {
  setCORS(res)

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  try {
    const url = req.url || '/'

    if (req.method === 'POST' && url === '/api/upload') {
      return await handleUpload(req, res)
    }

    if (req.method === 'POST' && url === '/api/chat/send') {
      return await handleChatSend(req, res)
    }

    if (req.method === 'GET' && url.startsWith('/api/chat/stream')) {
      return handleSSEStream(req, res)
    }

    if (req.method === 'GET' && url.startsWith('/api/download')) {
      return handleDownload(req, res)
    }

    res.writeHead(404)
    res.end('Not found')
  } catch (err: any) {
    console.error('[Server Error]', err)
    sendJSON(res, 500, { error: err.message })
  }
})

server.listen(PORT, () => {
  console.log(`\n========================================================`)
  console.log(`💼 差旅发票智能管家 API 服务启动`)
  console.log(`📡 http://localhost:${PORT}`)
  console.log(`📡 SSE:  http://localhost:${PORT}/api/chat/stream`)
  console.log(`📤 上传: http://localhost:${PORT}/api/upload`)
  console.log(`========================================================\n`)
})

export { server }
