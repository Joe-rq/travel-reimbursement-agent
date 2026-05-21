#!/usr/bin/env python3
"""
AI客户端初始化模块
支持多个AI提供商：Anthropic, OpenAI, ZhipuAI
"""

import os
import logging
from typing import Tuple, Any

logger = logging.getLogger(__name__)


def create_ai_client(provider: str = None) -> Tuple[Any, str, str]:
    """
    创建AI客户端

    Args:
        provider: AI提供商名称 ('anthropic', 'openai', 'zhipu')
                 如果为None，则从环境变量AI_PROVIDER读取

    Returns:
        (client, model, provider) 元组

    Raises:
        ValueError: 不支持的AI提供商
    """
    if provider is None:
        provider = os.getenv('AI_PROVIDER', 'zhipu')

    provider = provider.lower()

    if provider == 'anthropic':
        from anthropic import Anthropic
        client = Anthropic(api_key=os.getenv('ANTHROPIC_API_KEY'))
        model = os.getenv('ANTHROPIC_MODEL', 'claude-3-5-sonnet-20241022')
        logger.info(f"初始化Anthropic客户端: {model}")
        return client, model, provider

    elif provider == 'openai':
        from openai import OpenAI
        client = OpenAI(api_key=os.getenv('OPENAI_API_KEY'))
        model = os.getenv('OPENAI_MODEL', 'gpt-4o')
        logger.info(f"初始化OpenAI客户端: {model}")
        return client, model, provider

    elif provider == 'zhipu':
        from zhipuai import ZhipuAI
        client = ZhipuAI(api_key=os.getenv('ZHIPU_API_KEY'))
        model = os.getenv('ZHIPU_MODEL', 'glm-4.1v-thinking-flash')
        logger.info(f"初始化ZhipuAI客户端: {model}")
        return client, model, provider

    else:
        raise ValueError(f"不支持的AI提供商: {provider}")
