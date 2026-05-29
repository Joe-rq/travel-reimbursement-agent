import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import crypto from 'crypto';
import { FileScanner } from './fileScanner.js';

const scanner = new FileScanner();

vi.mock('fs');
vi.mock('crypto');

describe('FileScanner', () => {
  describe('parseFilename', () => {
    it('解析 YYMMDD_Amount_Vendor 格式', () => {
      const result = scanner.parseFilename('260520_19.97_厦门任我行网络科技有限公司.pdf');
      expect(result.invoiceDate).toBe('2026-05-20');
      expect(result.invoiceAmount).toBe(19.97);
      expect(result.vendor).toContain('厦门');
    });

    it('解析含"行程单"后缀的格式', () => {
      const result = scanner.parseFilename('260520_35.00_滴滴出行_行程单.pdf');
      expect(result.invoiceDate).toBe('2026-05-20');
      expect(result.invoiceAmount).toBe(35.00);
      expect(result.isItinerary).toBe(true);
      expect(result.category).toBe('市内交通');
    });

    it('dzfp_ 开头含酒店关键词归为酒店住宿', () => {
      const result = scanner.parseFilename('dzfp_26422000001154888671_武汉舒捷酒店管理有限公司_20260401132149.pdf');
      expect(result.invoiceDate).toBe('2026-04-01');
      expect(result.vendor).toContain('酒店');
      expect(result.category).toBe('酒店住宿');
    });

    it('dzfp_ 开头无酒店关键词归为未知', () => {
      const result = scanner.parseFilename('dzfp_12345_餐饮公司_20260501120000.pdf');
      expect(result.category).toBe('未知');
    });

    it('图片文件识别为截图证明', () => {
      expect(scanner.parseFilename('photo.jpg').category).toBe('截图证明');
      expect(scanner.parseFilename('screenshot.png').category).toBe('截图证明');
    });

    it('无法解析的文件名返回未知', () => {
      const result = scanner.parseFilename('random.dat');
      expect(result.category).toBe('未知');
      expect(result.isItinerary).toBe(false);
    });
  });

  describe('文件操作', () => {
    const mockFs = vi.mocked(fs);
    const mockCrypto = vi.mocked(crypto);

    beforeEach(() => {
      vi.clearAllMocks();
      mockCrypto.createHash.mockReturnValue({
        update: vi.fn().mockReturnThis(),
        digest: vi.fn(() => 'abc123def456'),
      } as any);
    });

    it('resolveDispatchDir 精确匹配直接返回', () => {
      mockFs.existsSync.mockReturnValue(true);
      expect(scanner.resolveDispatchDir('/data/884803')).toBe('/data/884803');
    });

    it('resolveDispatchDir 无匹配时返回原始路径', () => {
      mockFs.existsSync
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(true);
      mockFs.readdirSync.mockReturnValue([]);
      expect(scanner.resolveDispatchDir('/data/999')).toBe('/data/999');
    });

    it('scanDirectory 遍历文件并返回 ScannedFile[]', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue(['test.pdf'] as any);
      mockFs.statSync.mockReturnValue({ isDirectory: () => false, size: 1024 } as any);
      mockFs.readFileSync.mockReturnValue(Buffer.from('test'));

      const files = scanner.scanDirectory('/data/884803');
      expect(files).toHaveLength(1);
      expect(files[0].filename).toBe('test.pdf');
      expect(files[0].sizeBytes).toBe(1024);
      expect(files[0].md5).toBe('abc123def456');
    });

    it('auditGlobalFiles 检测开票日期早于派遣开始日期', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue(['260310_50.00_某公司.pdf'] as any);
      mockFs.statSync.mockReturnValue({ isDirectory: () => false, size: 512 } as any);
      mockFs.readFileSync.mockReturnValue(Buffer.from('content'));

      const result = scanner.auditGlobalFiles([
        { path: '/data/884803', dispatchId: '884803', start: '2026-03-15', end: '2026-03-27' },
      ]);
      const dateWarnings = result.warnings.filter(w => w.type === 'MISPLACED_DATE');
      expect(dateWarnings.length).toBeGreaterThan(0);
      expect(dateWarnings[0].severity).toBe('ERROR');
    });

    it('auditGlobalFiles 去重后只保留唯一文件', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync
        .mockReturnValueOnce(['260320_50.00_公司A.pdf'] as any)
        .mockReturnValueOnce(['260320_50.00_公司A.pdf'] as any);
      mockFs.statSync.mockReturnValue({ isDirectory: () => false, size: 512 } as any);
      mockFs.readFileSync.mockReturnValue(Buffer.from('same-content'));

      const result = scanner.auditGlobalFiles([
        { path: '/data/884803', dispatchId: '884803', start: '2026-03-15', end: '2026-03-27' },
        { path: '/data/884804', dispatchId: '884804', start: '2026-03-28', end: '2026-04-05' },
      ]);
      expect(result.deduplicatedFiles.size).toBe(1);
      const files = Array.from(result.deduplicatedFiles.values())[0];
      expect(files).toHaveLength(2);
    });
  });
});
