#!/usr/bin/env python3
"""
AI API调用模块
封装不同AI提供商的API调用逻辑
"""

import base64
import logging
import time
from typing import Any

logger = logging.getLogger(__name__)


class AIAPICaller:
    """AI API调用器，支持多个提供商"""

    def __init__(self, client: Any, model: str, provider: str):
        """
        初始化API调用器

        Args:
            client: AI客户端实例
            model: 模型名称
            provider: 提供商名称
        """
        self.client = client
        self.model = model
        self.provider = provider

    def call(self, image_bytes: bytes, prompt: str) -> str:
        """
        调用AI API

        Args:
            image_bytes: 图片字节数据
            prompt: 提示词

        Returns:
            AI返回的原始响应文本
        """
        if self.provider == 'anthropic':
            return self._call_anthropic(image_bytes, prompt)
        elif self.provider == 'zhipu':
            return self._call_zhipu(image_bytes, prompt)
        elif self.provider == 'openai':
            return self._call_openai(image_bytes, prompt)
        else:
            raise ValueError(f"不支持的AI提供商: {self.provider}")

    @staticmethod
    def _is_retryable(error: Exception) -> bool:
        """判断错误是否可重试（限流/网络错误）"""
        error_str = str(error)
        return any(kw in error_str for kw in ('429', 'Too Many Requests', '1305', '503', '502'))

    def _retry_call(self, func, max_retries: int = 3, base_delay: float = 2) -> str:
        """通用重试包装器，指数退避"""
        for attempt in range(max_retries):
            try:
                return func()
            except Exception as e:
                if self._is_retryable(e) and attempt < max_retries - 1:
                    delay = base_delay * (2 ** attempt)
                    logger.warning(f"API限流 (尝试 {attempt + 1}/{max_retries})，等待 {delay}s后重试...")
                    time.sleep(delay)
                    continue
                raise
        raise RuntimeError(f"API在{max_retries}次重试后仍然失败")

    def _call_anthropic(self, image_bytes: bytes, prompt: str) -> str:
        """调用Anthropic Claude API，带重试"""
        image_b64 = base64.b64encode(image_bytes).decode('utf-8')

        def do_call():
            response = self.client.messages.create(
                model=self.model,
                max_tokens=4096,
                messages=[{
                    "role": "user",
                    "content": [
                        {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": image_b64}},
                        {"type": "text", "text": prompt}
                    ]
                }]
            )
            return response.content[0].text

        return self._retry_call(do_call, max_retries=3)

    def _call_openai(self, image_bytes: bytes, prompt: str) -> str:
        """调用OpenAI GPT-4V API，带重试"""
        image_b64 = base64.b64encode(image_bytes).decode('utf-8')

        def do_call():
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[{
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image_b64}"}}
                    ]
                }],
                max_tokens=4096
            )
            return response.choices[0].message.content

        return self._retry_call(do_call, max_retries=3)

    def _call_zhipu(self, image_bytes: bytes, prompt: str) -> str:
        """调用智谱AI GLM-4V API，带重试（5次）"""
        image_b64 = base64.b64encode(image_bytes).decode('utf-8')

        def do_call():
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[{
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image_b64}"}}
                    ]
                }]
            )
            return response.choices[0].message.content

        return self._retry_call(do_call, max_retries=5, base_delay=5)
