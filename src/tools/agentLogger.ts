/**
 * Agent 事件日志 — JSONL 格式的工具调用审计
 *
 * 每次 CLI 启动创建一个会话文件：logs/YYYYMMDD_HHmmss.jsonl
 * 每行一个 JSON 事件，完整记录工具调用的入参、返回、耗时和错误。
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../..');

export interface LogEvent {
  ts: string;
  session: string;
  type: 'tool_start' | 'tool_end' | 'error' | 'user_input';
  tool?: string;
  callId?: string;
  args?: any;
  result?: any;
  error?: string;
  duration_ms?: number;
  input?: string;
}

let logStream: fs.WriteStream | null = null;

function getLogDir(): string {
  const logDir = path.resolve(projectRoot, 'logs');
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }
  return logDir;
}

function sessionId(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

let session: string;

/** 初始化日志流，CLI 启动时调用一次 */
export function initLogger(): string {
  session = sessionId();
  const logFile = path.join(getLogDir(), `${session}.jsonl`);
  logStream = fs.createWriteStream(logFile, { flags: 'a' });
  return logFile;
}

/** 追加一条事件 */
export function logEvent(event: Omit<LogEvent, 'ts' | 'session'>): void {
  if (!logStream) return;
  const full: LogEvent = {
    ts: new Date().toISOString(),
    session,
    ...event,
  };
  logStream.write(JSON.stringify(full) + '\n');
}

/** 关闭日志流，CLI 退出时调用 */
export function closeLogger(): void {
  logStream?.end();
  logStream = null;
}
