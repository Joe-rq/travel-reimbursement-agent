import dotenv from 'dotenv';
import readline from 'readline';
import { createReimbursementAgent } from './agent.js';
import { initLogger, logEvent, closeLogger } from './tools/agentLogger.js';

// Load environment variables
dotenv.config();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const askQuestion = (query: string): Promise<string> => {
  return new Promise((resolve) => rl.question(query, resolve));
};

async function main() {
  const logFile = initLogger();
  console.log('========================================================');
  console.log('💼 差旅发票智能管家 (Reimbursement Agent) CLI 启动中...');
  console.log(`📝 会话日志: ${logFile}`);
  console.log('========================================================');

  // Create agent instance
  const agent = createReimbursementAgent();

  // Track tool call timing for duration measurement
  const toolTimings = new Map<string, number>();

  // Subscribe to agent state events
  agent.subscribe((event: any) => {
    switch (event.type) {
      case 'agent_start':
        console.log('\n🤖 [报销单管家] 启动任务解析流程...');
        break;
      case 'tool_execution_start':
        toolTimings.set(event.toolCallId, Date.now());
        logEvent({ type: 'tool_start', tool: event.toolName, callId: event.toolCallId, args: event.args });
        console.log(`\n🛠️ [执行工具] 正在调用: ${event.toolName} (${event.toolCallId})...`);
        break;
      case 'tool_execution_end': {
        const startedAt = toolTimings.get(event.toolCallId);
        const duration = startedAt ? Date.now() - startedAt : undefined;
        toolTimings.delete(event.toolCallId);
        logEvent({
          type: 'tool_end',
          tool: event.toolName,
          callId: event.toolCallId,
          result: event.result?.details ?? event.result?.content,
          error: event.isError ? String(event.result?.content?.[0]?.text ?? 'unknown') : undefined,
          duration_ms: duration,
        });
        console.log(`✅ [工具完成] ${duration ? `${duration}ms` : ''} 执行${event.isError ? '出错' : '成功'}。`);
        break;
      }
      case 'message_start':
        process.stdout.write('🤖 [报销单管家] 回复: ');
        break;
      case 'message_update':
        // Stream the assistant's text delta to terminal
        if (event.assistantMessageEvent.type === 'text_delta') {
          process.stdout.write(event.assistantMessageEvent.delta);
        }
        break;
      case 'message_end':
        console.log('\n--------------------------------------------------------');
        break;
      case 'agent_end':
        console.log('========================================================');
        break;
    }
  });

  console.log('\n💡 提示:');
  console.log('你可以直接输入出差整理口令开启自动处理，例如:');
  console.log('"请扫描 D:\\Works\\发票\\2026泰康\\ 中的 884803 和 884804 派遣文件夹，我3月15日出发去厦门，27日转战武汉，4月16日返回成都。帮我一键生成报销对照卡片！"');
  console.log('--------------------------------------------------------');

  while (true) {
    const input = await askQuestion('\n👤 我: ');
    if (input.trim().toLowerCase() === 'exit' || input.trim().toLowerCase() === 'quit') {
      console.log('👋 感谢使用差旅发票智能管家！再见！');
      closeLogger();
      rl.close();
      break;
    }

    if (!input.trim()) continue;

    logEvent({ type: 'user_input', input });
    try {
      await agent.prompt(input);
    } catch (e: any) {
      console.error(`❌ 执行中发生异常: ${e.message}`);
    }
  }
}

main().catch((err) => {
  console.error('❌ 程序启动失败:', err);
  process.exit(1);
});
