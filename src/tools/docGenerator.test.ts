import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import { DocGenerator } from './docGenerator.js';
import { ReimbursementSummary, SystemUIInputCard } from '../models/travel.js';

vi.mock('fs');
const mockFs = vi.mocked(fs);
const gen = new DocGenerator();

const makeCard = (overrides: Partial<SystemUIInputCard> = {}): SystemUIInputCard => ({
  dispatchId: '884803',
  name: '张三',
  dispatchType: '集中派遣单',
  departureTime: '2026-03-15 08:00',
  originCity: '成都',
  arrivalTime: '2026-03-15 14:00',
  destinationCity: '厦门',
  isTransfer: '否',
  vehicle: '火车',
  vehicleNumber: 'G1234',
  documentCount: 1,
  amount: 500,
  remarks: '项目出差',
  ...overrides,
});

const makeSummary = (overrides: Partial<ReimbursementSummary> = {}): ReimbursementSummary => ({
  dispatchId: '884803',
  accommodationAmount: 1200,
  accommodationCount: 3,
  taxiAmount: 300,
  taxiCount: 5,
  allowanceDays: 12,
  allowanceAmount: 2400,
  otherAmount: 0,
  otherCount: 0,
  virtualTrips: [],
  uiCards: [makeCard()],
  ...overrides,
});

describe('DocGenerator', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  describe('generateMarkdownGuide', () => {
    it('生成包含派遣单号和报销人的标题行', () => {
      mockFs.writeFileSync.mockImplementation(() => {});
      const content = gen.generateMarkdownGuide(makeSummary(), [], '/out/guide.md', '李四');
      expect(content).toContain('884803');
      expect(content).toContain('李四');
      expect(mockFs.writeFileSync).toHaveBeenCalledWith('/out/guide.md', expect.any(String), 'utf-8');
    });

    it('无警告时省略审计提醒章节', () => {
      mockFs.writeFileSync.mockImplementation(() => {});
      const content = gen.generateMarkdownGuide(makeSummary(), [], '/out/guide.md');
      expect(content).not.toContain('审计提醒');
    });

    it('有警告时包含审计提醒章节', () => {
      mockFs.writeFileSync.mockImplementation(() => {});
      const content = gen.generateMarkdownGuide(makeSummary(), ['测试警告'], '/out/guide.md');
      expect(content).toContain('⚠️');
      expect(content).toContain('测试警告');
    });

    it('虚拟行程标记【虚拟连转】', () => {
      mockFs.writeFileSync.mockImplementation(() => {});
      const content = gen.generateMarkdownGuide(
        makeSummary({ uiCards: [makeCard({ amount: 0 })] }), [], '/out/guide.md'
      );
      expect(content).toContain('虚拟连转');
    });

    it('降级声明章节在 remarks 含降级时出现', () => {
      mockFs.writeFileSync.mockImplementation(() => {});
      const content = gen.generateMarkdownGuide(
        makeSummary({ uiCards: [makeCard({ remarks: '一等座降级' })] }), [], '/out/guide.md'
      );
      expect(content).toContain('降级二等座差额声明书');
    });

    it('连转声明章节在 remarks 含连转时出现', () => {
      mockFs.writeFileSync.mockImplementation(() => {});
      const content = gen.generateMarkdownGuide(
        makeSummary({ uiCards: [makeCard({ remarks: '连转派遣' })] }), [], '/out/guide.md'
      );
      expect(content).toContain('连转派遣');
    });
  });

  describe('generateDeclarationText', () => {
    it('DOWNGRADE 类型包含降级声明文本', () => {
      const text = gen.generateDeclarationText('DOWNGRADE', {
        name: '张三', dispatchId: '884803', date: '2026-03-20',
      });
      expect(text).toContain('自愿降级席别');
      expect(text).toContain('二等座');
    });

    it('DOWNGRADE 包含车次号和派遣单号', () => {
      const text = gen.generateDeclarationText('DOWNGRADE', {
        name: '张三', dispatchId: '884803', date: '2026-03-20', trainNumber: 'G1234',
      });
      expect(text).toContain('G1234');
      expect(text).toContain('884803');
    });

    it('LOOP_BREAK 类型包含连转声明文本', () => {
      const text = gen.generateDeclarationText('LOOP_BREAK', {
        name: '张三', dispatchId: '884803', date: '2026-03-20',
      });
      expect(text).toContain('多项目连转派遣');
      expect(text).toContain('884803');
    });
  });

  describe('writeDeclarationFile', () => {
    it('写入声明文本到指定路径', () => {
      mockFs.writeFileSync.mockImplementation(() => {});
      gen.writeDeclarationFile('DOWNGRADE', {
        name: '张三', dispatchId: '884803', date: '2026-03-20',
      }, '/out/decl.txt');
      expect(mockFs.writeFileSync).toHaveBeenCalledWith('/out/decl.txt', expect.any(String), 'utf-8');
      const writtenText = mockFs.writeFileSync.mock.calls[0][1] as string;
      expect(writtenText).toContain('自愿降级席别');
    });
  });
});
