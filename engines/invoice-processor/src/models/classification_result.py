#!/usr/bin/env python3
"""
分类结果数据类
"""

from dataclasses import dataclass
from typing import Literal

ClassificationCategory = Literal["0_封面", "1_城际交通", "2_市内交通", "3_酒店住宿", "5_其他"]
ClassificationMethod = Literal["filename", "text", "ai_vision"]


@dataclass
class ClassificationResult:
    """分类结果数据类"""
    category: ClassificationCategory
    confidence: float
    method: ClassificationMethod

    def __str__(self) -> str:
        return f"{self.category} (置信度: {self.confidence:.2f}, 方法: {self.method})"
