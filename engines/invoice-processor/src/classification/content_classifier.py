#!/usr/bin/env python3
"""
基于PDF内容的混合分类器
实现三层分类策略：文件名 -> OCR文本 -> AI视觉
"""

import re
import logging
from pathlib import Path
from typing import Dict, Optional, Tuple
import fitz  # PyMuPDF
import pdfplumber

from .classification_rules import CLASSIFICATION_RULES, TEXT_CLASSIFICATION_RULES, classify_file as classify_by_filename
from utils.pdf_converter import pdf_page_to_png_bytes
from config import get_config

logger = logging.getLogger(__name__)

# 加载配置
_config = get_config()
_content_config = _config.load_content_classification_config()
_thresholds = _content_config.get('thresholds', {})


class TextClassifier:
    """基于OCR文本的分类器"""

    @staticmethod
    def extract_text_from_pdf(pdf_path: str, max_pages: int = 2) -> str:
        """
        从PDF提取文本内容

        Args:
            pdf_path: PDF文件路径
            max_pages: 最多提取前N页（默认2页，提高速度）

        Returns:
            提取的文本内容
        """
        text_parts = []

        try:
            # 方法1: 使用pdfplumber（更准确）
            with pdfplumber.open(pdf_path) as pdf:
                for i, page in enumerate(pdf.pages[:max_pages]):
                    page_text = page.extract_text()
                    if page_text:
                        text_parts.append(page_text)
        except Exception as e:
            logger.warning(f"pdfplumber提取失败: {e}，尝试PyMuPDF")

            # 方法2: 使用PyMuPDF作为备选
            try:
                doc = fitz.open(pdf_path)
                for i in range(min(max_pages, len(doc))):
                    page = doc[i]
                    text_parts.append(page.get_text())
                doc.close()
            except Exception as e2:
                logger.error(f"PyMuPDF提取也失败: {e2}")
                return ""

        return "\n".join(text_parts)

    @staticmethod
    def classify_by_text(text: str) -> Tuple[str, float]:
        """
        基于文本内容分类

        Args:
            text: PDF文本内容

        Returns:
            (分类类别, 置信度)
        """
        if not text or len(text.strip()) < 10:
            return "5_其他", 0.0

        text_lower = text.lower()
        best_category = "5_其他"
        best_score = 0.0

        for category, rules in TEXT_CLASSIFICATION_RULES.items():
            keywords = rules["keywords"]
            required_count = rules["required_count"]

            # 统计匹配的关键词数量
            matched_count = sum(
                1 for keyword in keywords
                if keyword.lower() in text_lower
            )

            # 计算置信度
            if matched_count >= required_count:
                confidence = min(matched_count / len(keywords), 1.0)
                if confidence > best_score:
                    best_score = confidence
                    best_category = category

        return best_category, best_score


class AIVisionClassifier:
    """基于AI视觉模型的分类器"""

    def __init__(self):
        """延迟导入，避免未配置API时报错"""
        self.extractor = None
        self._initialized = False

    def _ensure_initialized(self):
        """确保AI提取器已初始化"""
        if not self._initialized:
            try:
                from ai_extractor import AIExtractor
                self.extractor = AIExtractor()
                self._initialized = True
            except Exception as e:
                logger.error(f"AI提取器初始化失败: {e}")
                raise

    def classify_by_vision(self, pdf_path: str) -> Tuple[str, float]:
        """
        使用AI视觉模型分类

        Args:
            pdf_path: PDF文件路径

        Returns:
            (分类类别, 置信度)
        """
        self._ensure_initialized()

        try:
            # 转换第一页为图像
            image_bytes = pdf_page_to_png_bytes(pdf_path, page_num=0)

            # 构造分类提示词
            prompt = """请识别这张发票/票据的类型，从以下选项中选择一个：

1. 报销封面 - 费用报销单封面页
2. 城际交通 - 高铁票、火车票、机票、登机牌
3. 市内交通 - 网约车发票（滴滴、曹操等）、地铁票、公交票
4. 酒店住宿 - 酒店发票、住宿费发票
5. 其他 - 以上都不是

请只返回类别编号和名称，格式：编号. 类别名称
例如：2. 城际交通"""

            # 调用视觉模型
            if self.extractor.provider == 'zhipu':
                response = self._call_zhipu_vision(image_bytes, prompt)
            elif self.extractor.provider == 'openai':
                response = self._call_openai_vision(image_bytes, prompt)
            elif self.extractor.provider == 'anthropic':
                response = self._call_anthropic_vision(image_bytes, prompt)
            else:
                raise ValueError(f"不支持的AI提供商: {self.extractor.provider}")

            # 解析分类结果
            category, confidence = self._parse_classification_response(response)
            return category, confidence

        except (RuntimeError, ConnectionError, TimeoutError) as e:
            logger.error(f"AI服务异常: {e}")
            raise
        except Exception as e:
            logger.error(f"AI视觉分类失败: {e}")
            return "5_其他", 0.0

    def _call_zhipu_vision(self, image_bytes: bytes, prompt: str) -> str:
        """调用智谱AI视觉模型"""
        import base64

        image_base64 = base64.b64encode(image_bytes).decode('utf-8')

        response = self.extractor.client.chat.completions.create(
            model=self.extractor.model,
            messages=[{
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image_base64}"}}
                ]
            }]
        )

        return response.choices[0].message.content

    def _call_openai_vision(self, image_bytes: bytes, prompt: str) -> str:
        """调用OpenAI视觉模型"""
        import base64

        image_base64 = base64.b64encode(image_bytes).decode('utf-8')

        response = self.extractor.client.chat.completions.create(
            model=self.extractor.model,
            messages=[{
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image_base64}"}}
                ]
            }]
        )

        return response.choices[0].message.content

    def _call_anthropic_vision(self, image_bytes: bytes, prompt: str) -> str:
        """调用Anthropic视觉模型"""
        import base64

        image_base64 = base64.b64encode(image_bytes).decode('utf-8')

        response = self.extractor.client.messages.create(
            model=self.extractor.model,
            max_tokens=1024,
            messages=[{
                "role": "user",
                "content": [
                    {"type": "image", "source": {
                        "type": "base64",
                        "media_type": "image/png",
                        "data": image_base64
                    }},
                    {"type": "text", "text": prompt}
                ]
            }]
        )

        return response.content[0].text

    @staticmethod
    def _parse_classification_response(response: str) -> Tuple[str, float]:
        """
        解析AI返回的分类结果

        Args:
            response: AI返回的文本

        Returns:
            (分类类别, 置信度)
        """
        # 映射：编号 -> 类别
        category_map = {
            "1": "0_封面",
            "2": "1_城际交通",
            "3": "2_市内交通",
            "4": "3_酒店住宿",
            "5": "5_其他",
        }

        # 尝试匹配 "数字. 类别名称" 格式
        match = re.search(r'(\d+)\.\s*(\S+)', response)
        if match:
            number = match.group(1)
            category = category_map.get(number, "5_其他")
            # "其他"类别的置信度应低于有效分类
            if category == "5_其他":
                return category, _thresholds.get('ai_unrecognized', 0.4)
            return category, _thresholds.get('ai_high', 0.9)

        # 尝试直接匹配类别名称
        for keyword, category in [
            ("封面", "0_封面"),
            ("城际", "1_城际交通"),
            ("市内", "2_市内交通"),
            ("酒店", "3_酒店住宿"),
        ]:
            if keyword in response:
                return category, _thresholds.get('ai_medium', 0.8)

        return "5_其他", _thresholds.get('ai_low', 0.3)


class ContentClassifier:
    """混合内容分类器 - 三层分类策略"""

    def __init__(self, use_ai: bool = True):
        """
        Args:
            use_ai: 是否启用AI视觉分类（第三层）
        """
        self.text_classifier = TextClassifier()
        self.ai_classifier = AIVisionClassifier() if use_ai else None
        self.use_ai = use_ai

    def classify(self, pdf_path: str, filename: str = None) -> Dict:
        """
        混合分类主函数

        Args:
            pdf_path: PDF文件路径
            filename: 文件名（可选，不提供则从路径提取）

        Returns:
            {
                "category": "2_市内交通",
                "confidence": 0.95,
                "method": "filename|text|ai",
                "details": "分类详情"
            }
        """
        if filename is None:
            filename = Path(pdf_path).name

        # 第1层：文件名快速匹配
        category = classify_by_filename(filename)
        if category != "5_其他":
            confidence = self._calculate_filename_confidence(filename, category)
            if confidence >= _thresholds.get('filename_high', 0.75):
                return {
                    "category": category,
                    "confidence": confidence,
                    "method": "filename",
                    "details": f"文件名匹配: {filename}"
                }

        # 第2层：OCR文本匹配
        try:
            text = self.text_classifier.extract_text_from_pdf(pdf_path)
            text_category, text_confidence = self.text_classifier.classify_by_text(text)

            if text_category != "5_其他" and text_confidence >= _thresholds.get('text_medium', 0.6):
                return {
                    "category": text_category,
                    "confidence": text_confidence,
                    "method": "text",
                    "details": f"文本内容匹配 (置信度: {text_confidence:.2f})"
                }
        except Exception as e:
            logger.warning(f"文本分类失败: {e}")

        # 第3层：AI视觉模型（仅在启用且前两层失败时使用）
        if self.use_ai and self.ai_classifier:
            try:
                ai_category, ai_confidence = self.ai_classifier.classify_by_vision(pdf_path)
                return {
                    "category": ai_category,
                    "confidence": ai_confidence,
                    "method": "ai",
                    "details": f"AI视觉识别 (置信度: {ai_confidence:.2f})"
                }
            except (RuntimeError, ConnectionError, TimeoutError):
                raise
            except Exception as e:
                logger.error(f"AI视觉分类失败: {e}")

        # 所有方法都失败，返回默认分类
        return {
            "category": "5_其他",
            "confidence": 0.0,
            "method": "default",
            "details": "无法识别，归为其他类别"
        }

    @staticmethod
    def _calculate_filename_confidence(filename: str, category: str) -> float:
        """
        计算文件名匹配的置信度

        Args:
            filename: 文件名
            category: 匹配的类别

        Returns:
            置信度 (0.0-1.0)
        """
        rules = CLASSIFICATION_RULES.get(category, {})
        filename_lower = filename.lower()

        # 正则模式匹配 -> 高置信度
        for pattern in rules.get("patterns", []):
            if re.search(pattern, filename, re.IGNORECASE):
                return 0.95

        # 关键词匹配 -> 中等置信度
        matched_keywords = [
            kw for kw in rules.get("keywords", [])
            if kw.lower() in filename_lower
        ]

        if matched_keywords:
            # 匹配的关键词越多，置信度越高
            base = _thresholds.get('keyword_base', 0.7)
            increment = _thresholds.get('keyword_increment', 0.1)
            max_conf = _thresholds.get('keyword_max', 0.9)
            confidence = min(base + len(matched_keywords) * increment, max_conf)
            return confidence

        return _thresholds.get('default_low', 0.5)
