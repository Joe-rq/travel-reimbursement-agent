import { describe, it, expect } from 'vitest';
import { ComplianceAuditor } from './complianceAuditor.js';
import { TripRecord } from '../models/travel.js';

const auditor = new ComplianceAuditor();

const makeRecord = (overrides: Partial<TripRecord> & { id: string }): TripRecord => ({
  date: '2026-03-20',
  time: '10:00',
  category: '城际交通',
  amount: 200,
  origin: '成都东',
  destination: '厦门北',
  rawFile: 'test.pdf',
  ...overrides,
});

describe('ComplianceAuditor', () => {
  const dispatchId = '884803';
  const startDate = '2026-03-15';
  const endDate = '2026-03-27';
  const targetCity = '厦门';

  describe('闭环检验 (RULE_01)', () => {
    it('正常闭环（成都出发、成都返回）不产生问题', () => {
      const records = [
        makeRecord({ id: '1', origin: '成都东', destination: '厦门北' }),
        makeRecord({ id: '2', origin: '厦门北', destination: '成都东' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.filter(i => i.ruleId === 'RULE_01')).toHaveLength(0);
    });

    it('出发站和终点站均非成都时产生闭环错误', () => {
      const records = [
        makeRecord({ id: '1', origin: '厦门', destination: '深圳' }),
        makeRecord({ id: '2', origin: '深圳', destination: '武汉' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      const rule01 = issues.find(i => i.ruleId === 'RULE_01');
      expect(rule01).toBeDefined();
      expect(rule01!.severity).toBe('ERROR');
      expect(rule01!.message).toContain('差旅未闭环');
    });

    it('出发站含"站"后缀时正确去缀识别', () => {
      const records = [
        makeRecord({ id: '1', origin: '成都东站', destination: '厦门站' }),
        makeRecord({ id: '2', origin: '厦门站', destination: '成都南站' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.filter(i => i.ruleId === 'RULE_01')).toHaveLength(0);
    });

    it('无城际交通记录时不执行闭环检验', () => {
      const records = [
        makeRecord({ id: '1', category: '酒店住宿', origin: '', destination: '' }),
        makeRecord({ id: '2', category: '市内交通', origin: '酒店', destination: '客户' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.filter(i => i.ruleId === 'RULE_01')).toHaveLength(0);
    });
  });

  describe('机票航意险 (RULE_03)', () => {
    it('飞机票产生保险扣减提醒', () => {
      const records = [
        makeRecord({ id: '1', subCategory: '飞机', rawFile: 'flight.pdf' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      const rule03 = issues.find(i => i.ruleId === 'RULE_03');
      expect(rule03).toBeDefined();
      expect(rule03!.severity).toBe('WARNING');
      expect(rule03!.message).toContain('保险');
    });

    it('火车票不触发保险提醒', () => {
      const records = [
        makeRecord({ id: '1', subCategory: '火车', rawFile: 'train.pdf' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.filter(i => i.ruleId === 'RULE_03')).toHaveLength(0);
    });
  });

  describe('住宿期间一致性 (RULE_04)', () => {
    it('酒店日期在派遣范围内不产生问题', () => {
      const records = [
        makeRecord({ id: '1', category: '酒店住宿', date: '2026-03-20', origin: '', destination: '' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.filter(i => i.ruleId === 'RULE_04')).toHaveLength(0);
    });

    it('酒店日期早于派遣开始产生错误', () => {
      const records = [
        makeRecord({ id: '1', category: '酒店住宿', date: '2026-03-10', origin: '', destination: '' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      const rule04 = issues.find(i => i.ruleId === 'RULE_04');
      expect(rule04).toBeDefined();
      expect(rule04!.severity).toBe('ERROR');
      expect(rule04!.message).toContain('超出');
    });

    it('酒店日期等于派遣结束日加一天仍然合规', () => {
      const records = [
        makeRecord({ id: '1', category: '酒店住宿', date: '2026-03-28', origin: '', destination: '' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.filter(i => i.ruleId === 'RULE_04')).toHaveLength(0);
    });
  });

  describe('市内交通时间窗口 (RULE_05)', () => {
    it('网约车日期在派遣窗口内不产生问题', () => {
      const records = [
        makeRecord({ id: '1', category: '市内交通', date: '2026-03-20', origin: '酒店', destination: '客户' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.filter(i => i.ruleId === 'RULE_05')).toHaveLength(0);
    });

    it('网约车日期超出派遣窗口产生警告', () => {
      const records = [
        makeRecord({ id: '1', category: '市内交通', date: '2026-03-10', origin: '酒店', destination: '客户' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      const rule05 = issues.find(i => i.ruleId === 'RULE_05');
      expect(rule05).toBeDefined();
      expect(rule05!.severity).toBe('WARNING');
    });

    it('网约车日期在派遣前1天内仍然合规', () => {
      const records = [
        makeRecord({ id: '1', category: '市内交通', date: '2026-03-14', origin: '家', destination: '机场' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.filter(i => i.ruleId === 'RULE_05')).toHaveLength(0);
    });
  });

  describe('火车席别超标 (RULE_08)', () => {
    it('文件名含一等座产生降级错误', () => {
      const records = [
        makeRecord({ id: '1', subCategory: '火车', rawFile: '成都东_厦门北_一等座_G1234.pdf' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      const rule08 = issues.find(i => i.ruleId === 'RULE_08');
      expect(rule08).toBeDefined();
      expect(rule08!.severity).toBe('ERROR');
      expect(rule08!.message).toContain('降级');
    });

    it('文件名含商务座产生降级错误', () => {
      const records = [
        makeRecord({ id: '1', subCategory: '火车', rawFile: '成都东_厦门北_商务座_G5678.pdf' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.some(i => i.ruleId === 'RULE_08')).toBe(true);
    });

    it('普通二等座不产生席别问题', () => {
      const records = [
        makeRecord({ id: '1', subCategory: '火车', rawFile: '成都东_厦门北_二等座_G1234.pdf' }),
      ];
      const issues = auditor.audit(dispatchId, startDate, endDate, targetCity, records);
      expect(issues.filter(i => i.ruleId === 'RULE_08')).toHaveLength(0);
    });
  });
});
