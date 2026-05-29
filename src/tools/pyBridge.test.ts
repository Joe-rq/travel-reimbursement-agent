import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import { PyBridge } from './pyBridge.js';

vi.mock('fs');
vi.mock('child_process', () => ({ exec: vi.fn() }));
vi.mock('util', () => ({ promisify: (fn: any) => fn }));

const mockFs = vi.mocked(fs);

describe('PyBridge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFs.existsSync.mockReturnValue(true);
    mockFs.writeFileSync.mockImplementation(() => {});
    mockFs.unlinkSync.mockImplementation(() => {});
  });

  describe('convertPdfToImages', () => {
    it('成功调用 Python 并返回 base64 页面数组', async () => {
      const { exec } = await import('child_process');
      const mockExec = exec as any;
      mockExec.mockResolvedValue({ stdout: '["page1base64","page2base64"]', stderr: '' });

      const bridge = new PyBridge();
      const pages = await bridge.convertPdfToImages('/test.pdf');
      expect(pages).toEqual(['page1base64', 'page2base64']);
      expect(mockFs.unlinkSync).toHaveBeenCalled();
    });

    it('stderr 含 Error 时仅打印警告不抛异常', async () => {
      const { exec } = await import('child_process');
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const mockExec = exec as any;
      mockExec.mockResolvedValue({ stdout: '[]', stderr: 'Error: some warning' });

      const bridge = new PyBridge();
      const pages = await bridge.convertPdfToImages('/test.pdf');
      expect(pages).toEqual([]);
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it('exec 失败时抛出包含 PDF 路径的错误', async () => {
      const { exec } = await import('child_process');
      const mockExec = exec as any;
      mockExec.mockRejectedValue(new Error('Python crashed'));

      const bridge = new PyBridge();
      await expect(bridge.convertPdfToImages('/test.pdf')).rejects.toThrow('PDF 转图片失败');
    });
  });

  describe('generateMergedPdf', () => {
    it('成功生成拼接 PDF', async () => {
      const { exec } = await import('child_process');
      const mockExec = exec as any;
      mockExec.mockResolvedValue({ stdout: '/output/merged.pdf', stderr: '' });

      const bridge = new PyBridge();
      const result = await bridge.generateMergedPdf(['/input'], '/output/merged.pdf');
      expect(result).toBe('/output/merged.pdf');
    });

    it('stdout 含 ERROR 时抛出异常', async () => {
      const { exec } = await import('child_process');
      const mockExec = exec as any;
      mockExec.mockResolvedValue({ stdout: 'ERROR: file not found', stderr: '' });

      const bridge = new PyBridge();
      await expect(bridge.generateMergedPdf(['/input'], '/output/merged.pdf')).rejects.toThrow();
    });
  });
});
