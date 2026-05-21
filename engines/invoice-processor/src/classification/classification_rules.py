#!/usr/bin/env python3
"""
分类规则配置模块
包含文件名分类规则和文本内容分类规则

规则从 config.yaml 加载，如果配置文件不存在则使用默认值
"""

import re
from config import get_config

# 加载配置
_config = get_config()

# 文件名分类规则（从配置加载）
CLASSIFICATION_RULES = _config.load_classification_rules()

# 文本分类规则（从配置加载）
TEXT_CLASSIFICATION_RULES = _config.load_text_classification_rules()


def classify_file(filename: str) -> str:
    """根据文件名判断分类"""
    filename_lower = filename.lower()

    for category, rules in CLASSIFICATION_RULES.items():
        for pattern in rules["patterns"]:
            if re.search(pattern, filename, re.IGNORECASE):
                return category
        for keyword in rules["keywords"]:
            if keyword.lower() in filename_lower:
                return category

    return "5_其他"

