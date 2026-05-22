import { Model } from '@mariozechner/pi-ai';
import dotenv from 'dotenv';

// Ensure env vars are loaded before reading process.env.ZHIPU_MODEL
// dotenv.config() is idempotent — safe to call even if already loaded elsewhere
dotenv.config();

// DeepSeek V4 Flash — main Agent LLM
export const deepseekModel: Model<"openai-completions"> = {
  id: 'deepseek-v4-flash',
  name: 'DeepSeek V4 Flash',
  api: 'openai-completions',
  provider: 'openai',
  baseUrl: 'https://api.deepseek.com',
  reasoning: false,
  input: ['text'],
  cost: {
    input: 0.14,
    output: 0.28,
    cacheRead: 0.028,
    cacheWrite: 0
  },
  contextWindow: 1000000,
  maxTokens: 384000,
  compat: {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsReasoningEffort: false,
    supportsUsageInStreaming: true,
    maxTokensField: 'max_tokens',
    requiresToolResultName: false,
    requiresAssistantAfterToolResult: false,
    requiresThinkingAsText: false,
    thinkingFormat: 'openai',
    supportsStrictMode: true
  }
};

// Vision model for invoice OCR (ZhipuAI GLM via OpenAI-compatible API)
export const visionModel: Model<"openai-completions"> = {
  id: process.env.ZHIPU_MODEL || 'glm-4.6v-flash',
  name: 'ZhipuAI GLM-4.6V Flash',
  api: 'openai-completions',
  provider: 'zai',
  baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
  reasoning: false,
  input: ['text', 'image'],
  cost: { input: 0.01, output: 0.01, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 8192,
  maxTokens: 4096,
  compat: {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsReasoningEffort: false,
    supportsUsageInStreaming: false,
    maxTokensField: 'max_tokens',
    requiresToolResultName: false,
    requiresAssistantAfterToolResult: false,
    requiresThinkingAsText: false,
    thinkingFormat: 'openai',
    supportsStrictMode: false,
  }
};
