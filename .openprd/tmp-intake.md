---
title: 差旅发票智能管家
owner: Joe-rq
version: v0001
status: captured
productType: agent
capturePatch:
  problem.problemStatement: "差旅报销填报繁琐易错——需要手动匹配发票与派遣、计算降级差额、拼接虚拟行程闭环、逐条审计15条合规规则。本Agent将口述行程+发票文件转化为可直接填报的对照卡片和签字声明。"
  problem.whyNow: "手工填报耗时长、易出错，每次报销需30-60分钟，且合规风险高"
  problem.evidence: "待补充"
  users.primaryUsers: "企业出差员工，单人使用"
  users.stakeholders: "报销审批主管（间接受益）"
  goals.successMetrics: "从丢入文件到生成填报对照表全程自动化；OCR遗漏率<5%；单次处理从30-60分钟压缩到5分钟内"
  goals.acceptanceGoals: "生成完整的填报对照表.md+声明文件+A4拼接PDF"
  scope.inScope: "文件去重、OCR解析、时间线校准、合规审计、审批截图归档、成果包生成"
  scope.outOfScope: "不对接报销系统API；不处理国际差旅；不做审批流程"
---

# Intake

## Agent专项

- 自主完成：文件去重、OCR解析、时间线校准、合规审计、成果包生成——整个6步流水线；虚拟行程自动插入、一等座自动降级计算
- 人工确认：派遣目录路径和口述行程信息；合规审计WARNING需人工确认；降级声明书需手签
- 可用工具：7个AgentTool（scanInbox、extractInvoices、solveTimeline、auditCompliance、processScreenshots、generateDeliverables、resetSession）
- 评估：成功=完整填报对照表.md+声明文件+A4拼接PDF；失败=OCR全部失败或缺少派遣上下文

## 成本与限流

- 发票OCR由Python本地执行，不调用付费API
- 审批截图识别调用智谱GLM多模态API——免费但限流
- DeepSeek V4 Flash仅作Agent LLM推理引擎
