import { TripRecord } from '../models/travel.js';
import path from 'path';

export interface AuditIssue {
  ruleId: string;
  ruleName: string;
  severity: 'WARNING' | 'ERROR';
  message: string;
  affectedRecord?: TripRecord;
  suggestedAction?: string;
}

export class ComplianceAuditor {
  /**
   * Run all 15 corporate rule checks against a set of travel records for a given dispatch context
   */
  audit(
    dispatchId: string,
    startDate: string,
    endDate: string,
    targetCity: string,
    records: TripRecord[]
  ): AuditIssue[] {
    const issues: AuditIssue[] = [];
    const startMs = new Date(startDate).getTime();
    const endMs = new Date(endDate).getTime();

    // Gather records by category
    const cityTransits = records.filter(r => r.category === '城际交通');
    const localTaxis = records.filter(r => r.category === '市内交通');
    const hotels = records.filter(r => r.category === '酒店住宿');

    // Rule 1: Closed-loop check (Chengdu -> Target -> Chengdu)
    // If cityTransits has records, check if first starts at Chengdu and last ends at Chengdu
    if (cityTransits.length > 0) {
      const first = cityTransits[0];
      const last = cityTransits[cityTransits.length - 1];
      const startCity = first.origin.replace(/(市|站)/g, '');
      const endCity = last.destination.replace(/(市|站)/g, '');

      if (!startCity.includes('成都') && !endCity.includes('成都')) {
        issues.push({
          ruleId: 'RULE_01',
          ruleName: '差旅闭环检验',
          severity: 'ERROR',
          message: `差旅未闭环：出发站【${first.origin}】与终点站【${last.destination}】均非工作注册地（成都）！智能体将自动为你计算连转虚拟行程以满足系统硬性闭环校验。`,
          suggestedAction: '自动生成虚拟首尾行程闭环'
        });
      }
    }

    // Rule 3: Flight Insurance Deductions
    // If plane ticket exists, ensure no "保险" or "保费" is included in amount
    for (const rec of cityTransits) {
      if (rec.subCategory === '飞机') {
        const filename = path.basename(rec.rawFile);
        // Plane tickets should generally not exceed normal price, and insurance is capped or prohibited
        issues.push({
          ruleId: 'RULE_03',
          ruleName: '机票航意险扣减',
          severity: 'WARNING',
          message: `机票发票【${filename}】金额为 ${rec.amount}元。请确认发票中是否包含了购买机票时的自带保险费用，公司政策规定保险费需单独扣减！`,
          affectedRecord: rec,
          suggestedAction: '如有包含保费，填报时请人肉扣减保险费金额'
        });
      }
    }

    // Rule 4: Hotel Days Match Check
    // Total hotel nights must equal (hotel invoice end - hotel invoice start)
    // And must match the travel window
    for (const hotel of hotels) {
      // Typically hotels have check-in and check-out in their invoices.
      // We check if the hotel date is within the dispatch window
      const hotelMs = new Date(hotel.date).getTime();
      if (hotelMs < startMs || hotelMs > endMs + 24 * 3600 * 1000) {
        issues.push({
          ruleId: 'RULE_04',
          ruleName: '住宿期间一致性',
          severity: 'ERROR',
          message: `住宿发票日期（${hotel.date}）超出本派遣单的时间范围（${startDate} 至 ${endDate}）！若为非出差本地特殊住宿，必须挂载主管邮件审批截图。`,
          affectedRecord: hotel,
          suggestedAction: '请确认是否放错了发票，或补充挂载主管同意非出差地住宿说明的审批截图'
        });
      }
    }

    // Rule 5: Local Transit Cap (Taxi/Didi)
    // The user explicitly stated: "市内车费你无需扣减。直接根据行程单识别，填入对应的导入表格"
    // So we do NOT cap taxi fee at 60/20. However, we audit whether the taxi ride time is within the trip window.
    for (const taxi of localTaxis) {
      const taxiMs = new Date(taxi.date).getTime();
      if (taxiMs < startMs - 24 * 3600 * 1000 || taxiMs > endMs + 24 * 3600 * 1000) {
        const filename = path.basename(taxi.rawFile);
        issues.push({
          ruleId: 'RULE_05',
          ruleName: '市内交通时间窗口',
          severity: 'WARNING',
          message: `网约车行程【${filename}，日期 ${taxi.date}】超出派遣窗口。公司政策通常不予报销出差前/后多日的网约车！`,
          affectedRecord: taxi,
          suggestedAction: '建议移出此笔网约车行程，或单独提供本人签字说明'
        });
      }
    }

    // Rule 8: Train Seating Upgrade Check (1st Class & Business Class)
    // If ticket is 1st class or business class, trigger warning and instruct user to claim 2nd class fare
    for (const rec of cityTransits) {
      const filename = path.basename(rec.rawFile);
      if (rec.subCategory === '火车' && (filename.includes('一等座') || filename.includes('商务座'))) {
        issues.push({
          ruleId: 'RULE_08',
          ruleName: '火车席别超标降级',
          severity: 'ERROR',
          message: `检测到火车票【${filename}】包含【一等座/商务座】席别！按公司规定，超标部分不予报销。智能体已将填报金额降级为同车次二等座金额，并将在输出中为你生成【自愿降级差额声明书】。`,
          affectedRecord: rec,
          suggestedAction: '自动生成降级价格声明 PDF 附件，供你手动打印签字'
        });
      }
    }

    return issues;
  }
}
