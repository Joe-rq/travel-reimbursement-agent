import fs from 'fs';
import path from 'path';
import { SystemUIInputCard, ReimbursementSummary } from '../models/travel.js';

export class DocGenerator {
  /**
   * Generates the "填报指南对照表.md" markdown card mapping 1-to-1 to the corporate UI fields
   */
  generateMarkdownGuide(
    summary: ReimbursementSummary,
    warnings: string[],
    outputPath: string,
    userName: string = '用户'
  ): string {
    const lines: string[] = [];

    lines.push(`# 差旅报销填报指南对照卡片 (Reimbursement Guide Card)`);
    lines.push(`> **派遣单号**: \`${summary.dispatchId}\` | **报销人**: \`${userName}\` | **智能分析时间**: ${new Date().toLocaleString()}`);
    lines.push(``);

    if (warnings.length > 0) {
      lines.push(`## ⚠️ 报销合规审计提醒 (Compliance Warnings)`);
      for (const w of warnings) {
        lines.push(`- **[审计警告]** ${w}`);
      }
      lines.push(``);
      lines.push(`---`);
      lines.push(``);
    }

    lines.push(`## 📌 界面 A：【行程新增】录入对照表 (Screenshot 1 Target)`);
    lines.push(`*请在报销系统【行程新增】界面，依次添加以下城际/虚拟行程段：*`);
    lines.push(``);

    for (let idx = 0; idx < summary.uiCards.length; idx++) {
      const card = summary.uiCards[idx];
      lines.push(`### 🎫 行程段 ${idx + 1}：${card.originCity} ➔ ${card.destinationCity} ${card.amount === 0 ? '【虚拟连转】' : ''}`);
      lines.push(`| 系统 UI 字段 | 填报输入值 (复制粘贴) | 业务规范说明 |`);
      lines.push(`| :--- | :--- | :--- |`);
      lines.push(`| **姓名** | \`${card.name}\` | 自动匹配 |`);
      lines.push(`| **派遣单类型** | \`${card.dispatchType}\` | 自动选择 |`);
      lines.push(`| **选择派遣单** | \`${card.dispatchId}\` | 对应当前差旅单号 |`);
      lines.push(`| **出发时间** | \`${card.departureTime}\` | 精确到分钟的实际票面时间 |`);
      lines.push(`| **出发地(城市)** | \`${card.originCity}\` | 自动标准化城市名称 |`);
      lines.push(`| **到达时间** | \`${card.arrivalTime}\` | 票面到达/降落时间 |`);
      lines.push(`| **到达地(城市)** | \`${card.destinationCity}\` | 自动标准化城市名称 |`);
      lines.push(`| **是否换乘** | \`${card.isTransfer}\` | ${card.isTransfer === '是' ? '🚨 注意：换乘地非派遣地，强制选是' : '直达行程'} |`);
      lines.push(`| **交通工具** | \`${card.vehicle}\` | 火车/飞机/自驾 |`);
      lines.push(`| **航班号车次号** | \`${card.vehicleNumber}\` | 自动提取的机票/高铁车次 |`);
      lines.push(`| **单据张数** | \`${card.documentCount}\` | 虚拟行程为 0，实际客票为 1 |`);
      lines.push(`| **单据金额(元)** | \`${card.amount.toFixed(2)}\` | ${card.amount === 0 ? '虚拟段金额为 0' : '实际合规票款'} |`);
      lines.push(`| **出差说明** | \`${card.remarks}\` | 包含虚拟行程连转原因及超标说明 |`);
      lines.push(``);
    }

    lines.push(`---`);
    lines.push(``);
    lines.push(`## 📌 界面 B：【报销明细表】汇总数据对照 (Screenshot 2 Target)`);
    lines.push(`*在系统生成报销单明细界面时，请对照以下各项金额进行填写与导入：*`);
    lines.push(``);

    lines.push(`### 1. 住宿费 (酒店发票)`);
    lines.push(`- **单据张数**: \`${summary.accommodationCount}\` 张`);
    lines.push(`- **合规总金额**: \`${summary.accommodationAmount.toFixed(2)}\` 元`);
    lines.push(`- **填报贴纸贴法**: *专票为 1 张，请将红联贴在报销单正面，另行多打印一份绿联（记账联）用回形针别在后面作为附件归档。*`);
    lines.push(``);

    lines.push(`### 2. 出差补贴 (系统自动核算天数)`);
    lines.push(`- **应得天数**: \`${summary.allowanceDays}\` 天`);
    lines.push(`- **补贴总金额**: \`${summary.allowanceAmount.toFixed(2)}\` 元`);
    lines.push(`- **注意**: *已根据你的行程表自动扣除由于非出差注册地本地特殊住宿导致的自愿放弃差补天数。*`);
    lines.push(``);

    lines.push(`### 3. 市内交通车费 (Excel 行程单导入)`);
    lines.push(`- **单据张数**: \`${summary.taxiCount}\` 张`);
    lines.push(`- **合规总金额**: \`${summary.taxiAmount.toFixed(2)}\` 元`);
    lines.push(`- **系统操作指南**: *智能体已在当前目录下为你生成了可以直接导入的 \`网约车行程汇总.xlsx\`，请直接点击系统界面的【导入网约车行程表】按钮一键导入，无须人肉扣减限额。*`);
    lines.push(``);

    if (summary.uiCards.some(c => c.remarks.includes('降级'))) {
      lines.push(`### 4. 纸质手签说明附件 (已生成PDF，请打印手签)`);
      lines.push(`- [ ] **自愿降级二等座差额声明书.pdf** (放置在当前输出目录下，左侧已预留 3cm 标准装订线，请签字后作为附件挂载于系统并贴于报销单后)`);
    }
    
    if (summary.uiCards.some(c => c.remarks.includes('连转'))) {
      lines.push(`- [ ] **多项目连转派遣差旅合规声明书.pdf** (已为你自动生成虚拟行程，打印此声明签字后挂载为附件)`);
    }

    const content = lines.join('\n');
    fs.writeFileSync(outputPath, content, 'utf-8');
    return content;
  }

  /**
   * Generates a signable waiver/declaration HTML which can be converted to PDF via python reportlab
   */
  generateDeclarationText(
    type: 'DOWNGRADE' | 'LOOP_BREAK',
    data: {
      name: string;
      dispatchId: string;
      date: string;
      trainNumber?: string;
      amountDiff?: number;
      remarks?: string;
    }
  ): string {
    if (type === 'DOWNGRADE') {
      return `
=========================================
      自愿降级席别及差额报销声明书
=========================================

本人： ${data.name} （工号/身份证号：__________）
于 ${data.date} 乘坐火车车次 ${data.trainNumber || '______'} 执行派遣任务（派遣单号：${data.dispatchId}）。

因特殊购票原因，购买了一等座/商务座席别，票面金额为人民币：___________ 元。
本人知悉并严格遵守公司差旅规范中关于“火车席别仅限报销二等座”的规定。

特此声明：
本人自愿申请按该趟车次同等行程之二等座价格：___________ 元进行报销，
超出标准之一等座/商务座票价差额由本人自行承担，不予报销。

特此声明。

声明人（手签）：_______________

日期： ${new Date().toLocaleDateString()}
`;
    } else {
      return `
=========================================
      多项目连转派遣差旅合规声明书
=========================================

本人： ${data.name} （工号/身份证号：__________）
执行以下多项目连续派遣任务：
1. 派遣单号：${data.dispatchId} （项目城市：__________）

因项目现场工作紧急交接需要，本人在完成前序项目工作后，未返回日常工作注册地（成都），
而是直接乘车/自驾前往下一项目现场。

特此声明：
根据公司财务规范，本报销单中左侧行程“往返行程为0”的情况，
确系多项目现场连续派遣产生之真实业务轨迹，不存在任何虚构行程或合规风险。
虚拟行程数据仅用于满足内部闭源报销系统的闭环提交流程校验。

特此声明。

声明人（手签）：_______________

日期： ${new Date().toLocaleDateString()}
`;
    }
  }

  /**
   * Output declaration text to a file so it can be signed or printed
   */
  writeDeclarationFile(
    type: 'DOWNGRADE' | 'LOOP_BREAK',
    data: { name: string; dispatchId: string; date: string; trainNumber?: string },
    outputPath: string
  ): void {
    const text = this.generateDeclarationText(type, data);
    fs.writeFileSync(outputPath, text, 'utf-8');
  }
}
