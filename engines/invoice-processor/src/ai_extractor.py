#!/usr/bin/env python3
"""
向后兼容包装器 - 重新导出 AIExtractor
此文件保持向后兼容性，实际实现已移至 ai.extractor 模块
"""

from ai.extractor import AIExtractor

__all__ = ['AIExtractor']
