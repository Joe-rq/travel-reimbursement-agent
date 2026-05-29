import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { AiVisionScanner } from './aiVisionScanner.js';

vi.mock('fs');
const mockFs = vi.mocked(fs);
const scanner = new AiVisionScanner();

describe('AiVisionScanner', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  describe('imageToBase64', () => {
    it('JPEG 文件返回 image/jpeg', () => {
      mockFs.readFileSync.mockReturnValue(Buffer.from('fake-image'));
      const result = scanner.imageToBase64('photo.jpg');
      expect(result.mimeType).toBe('image/jpeg');
      expect(result.data).toBe(Buffer.from('fake-image').toString('base64'));
    });

    it('PNG 文件返回 image/png', () => {
      mockFs.readFileSync.mockReturnValue(Buffer.from('fake-image'));
      expect(scanner.imageToBase64('screenshot.png').mimeType).toBe('image/png');
    });

    it('WEBP 文件返回 image/webp', () => {
      mockFs.readFileSync.mockReturnValue(Buffer.from('fake-image'));
      expect(scanner.imageToBase64('img.webp').mimeType).toBe('image/webp');
    });
  });

  describe('scanApprovalScreenshot', () => {
    const originalEnv = process.env.ZHIPU_API_KEY;

    afterEach(() => {
      if (originalEnv) process.env.ZHIPU_API_KEY = originalEnv;
      else delete process.env.ZHIPU_API_KEY;
    });

    it('无 ZHIPU_API_KEY 时降级返回模拟成功', async () => {
      delete process.env.ZHIPU_API_KEY;
      mockFs.readFileSync.mockReturnValue(Buffer.from('img'));
      const result = await scanner.scanApprovalScreenshot('test.jpg');
      expect(result.isApproved).toBe(true);
      expect(result.confidenceScore).toBe(0.9);
    });

    it('API 返回合法 JSON 时正确解析', async () => {
      process.env.ZHIPU_API_KEY = 'test-key';
      mockFs.readFileSync.mockReturnValue(Buffer.from('img'));

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          choices: [{ message: { content: '{"isApproved":true,"exceptionType":"特殊住宿","dispatchId":"884803","supervisorName":"王主管","reason":"同意","confidenceScore":0.95}' } }],
        }),
      });
      vi.stubGlobal('fetch', mockFetch);

      const result = await scanner.scanApprovalScreenshot('test.jpg');
      expect(result.isApproved).toBe(true);
      expect(result.dispatchId).toBe('884803');
      expect(result.supervisorName).toBe('王主管');
      expect(result.confidenceScore).toBe(0.95);

      vi.restoreAllMocks();
    });

    it('API 返回 markdown 包裹的 JSON 时自动清理', async () => {
      process.env.ZHIPU_API_KEY = 'test-key';
      mockFs.readFileSync.mockReturnValue(Buffer.from('img'));

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          choices: [{ message: { content: '```json\n{"isApproved":true,"exceptionType":"其他","confidenceScore":0.8}\n```' } }],
        }),
      });
      vi.stubGlobal('fetch', mockFetch);

      const result = await scanner.scanApprovalScreenshot('test.jpg');
      expect(result.isApproved).toBe(true);

      vi.restoreAllMocks();
    });

    it('有 contextDispatchId 且图片无单号时回填', async () => {
      process.env.ZHIPU_API_KEY = 'test-key';
      mockFs.readFileSync.mockReturnValue(Buffer.from('img'));

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          choices: [{ message: { content: '{"isApproved":true,"exceptionType":"特殊住宿","dispatchId":"","confidenceScore":0.9}' } }],
        }),
      });
      vi.stubGlobal('fetch', mockFetch);

      const result = await scanner.scanApprovalScreenshot('test.jpg', '884803');
      expect(result.dispatchId).toBe('884803');

      vi.restoreAllMocks();
    });

    it('API 异常时返回 isApproved=false', async () => {
      process.env.ZHIPU_API_KEY = 'test-key';
      mockFs.readFileSync.mockReturnValue(Buffer.from('img'));

      const mockFetch = vi.fn().mockRejectedValue(new Error('network error'));
      vi.stubGlobal('fetch', mockFetch);

      const result = await scanner.scanApprovalScreenshot('test.jpg');
      expect(result.isApproved).toBe(false);
      expect(result.confidenceScore).toBe(0);

      vi.restoreAllMocks();
    });
  });

  describe('autoRenameAndRelocate', () => {
    it('审批通过时重命名并复制', async () => {
      // Mock scanApprovalScreenshot to return approved result
      vi.spyOn(scanner, 'scanApprovalScreenshot').mockResolvedValue({
        isApproved: true,
        exceptionType: '特殊住宿',
        dispatchId: '884803',
        supervisorName: '王主管',
        confidenceScore: 0.95,
      });
      mockFs.mkdirSync.mockImplementation(() => undefined as any);
      mockFs.copyFileSync.mockImplementation(() => {});

      const result = await scanner.autoRenameAndRelocate('img.jpg', '/output', '884803');
      expect(result.renamed).toBe(true);
      expect(result.newPath).toContain('主管同意特殊住宿说明_884803');
      expect(mockFs.copyFileSync).toHaveBeenCalled();

      vi.restoreAllMocks();
    });

    it('审批未通过时保留原名', async () => {
      vi.spyOn(scanner, 'scanApprovalScreenshot').mockResolvedValue({
        isApproved: false,
        exceptionType: '未知',
        confidenceScore: 0,
      });
      mockFs.mkdirSync.mockImplementation(() => undefined as any);
      mockFs.copyFileSync.mockImplementation(() => {});

      const result = await scanner.autoRenameAndRelocate('img.jpg', '/output');
      expect(result.renamed).toBe(false);

      vi.restoreAllMocks();
    });
  });
});
