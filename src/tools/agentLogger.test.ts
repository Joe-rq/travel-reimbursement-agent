import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';

vi.mock('fs');
const mockFs = vi.mocked(fs);

// Must re-import after mock setup — use dynamic import
describe('agentLogger', () => {
  let logEvent: any;
  let initLogger: any;
  let closeLogger: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockFs.existsSync.mockReturnValue(true);
    const streamMock = { write: vi.fn(), end: vi.fn() };
    mockFs.createWriteStream.mockReturnValue(streamMock as any);

    // Dynamic import to get fresh module state
    const mod = await import('./agentLogger.js');
    initLogger = mod.initLogger;
    logEvent = mod.logEvent;
    closeLogger = mod.closeLogger;
  });

  afterEach(() => {
    try { closeLogger(); } catch { /* ignore */ }
  });

  it('initLogger 创建日志文件并返回路径', () => {
    const logPath = initLogger();
    expect(logPath).toContain('.jsonl');
    expect(mockFs.createWriteStream).toHaveBeenCalled();
  });

  it('logEvent 未初始化时静默忽略', () => {
    // close first to clear stream, then try logging
    closeLogger();
    expect(() => logEvent({ type: 'tool_start', tool: 'test' })).not.toThrow();
  });

  it('logEvent 写入包含 ts 和 session 的 JSON 行', () => {
    initLogger();
    logEvent({ type: 'tool_start', tool: 'scanInbox' });
    const stream = mockFs.createWriteStream.mock.results[0].value as any;
    expect(stream.write).toHaveBeenCalled();
    const written = stream.write.mock.calls[0][0] as string;
    expect(written).toContain('"ts"');
    expect(written).toContain('"session"');
    expect(written).toContain('scanInbox');
  });

  it('closeLogger 关闭流', () => {
    initLogger();
    closeLogger();
    const stream = mockFs.createWriteStream.mock.results[0].value as any;
    expect(stream.end).toHaveBeenCalled();
  });
});
