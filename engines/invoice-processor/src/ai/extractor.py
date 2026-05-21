#!/usr/bin/env python3
"""
AI提取器协调模块
负责协调AI客户端、响应解析器和PDF转换等组件，完成PDF数据提取
"""

import logging
import time
from pathlib import Path
from typing import List, Dict, Any, Optional

import fitz  # PyMuPDF
from dotenv import load_dotenv

from ai.ai_client import create_ai_client
from ai.api_caller import AIAPICaller
from ai.response_parser import AIResponseParser
from ai.prompts import EXTRACTION_PROMPT
from utils.pdf_converter import pdf_page_to_image
from utils.audit_logger import get_audit_logger

# 加载环境变量
load_dotenv()

logger = logging.getLogger(__name__)


class AIExtractor:
    """使用AI视觉模型提取PDF数据的协调器"""

    def __init__(self):
        """初始化AI提取器，创建AI客户端和响应解析器"""
        client, model, provider = create_ai_client()
        self.api_caller = AIAPICaller(client, model, provider)
        self.response_parser = AIResponseParser()
        self.audit_logger = get_audit_logger()
        self.provider = provider
        self.model = model
        self._current_pdf_name = ""
        logger.info(f"初始化AI提取器: {provider} - {model}")

    def extract_from_pdf(self, pdf_path: str, pages: Optional[List[int]] = None) -> List[Dict[str, Any]]:
        """
        从PDF提取所有数据（主入口）

        Args:
            pdf_path: PDF文件路径
            pages: 要处理的页码列表（从0开始），None表示处理所有页

        Returns:
            所有提取的数据
        """
        logger.info(f"开始处理PDF: {pdf_path}")
        self._current_pdf_name = Path(pdf_path).name

        # 获取PDF总页数
        doc = fitz.open(pdf_path)
        total_pages = len(doc)
        doc.close()
        logger.info(f"PDF共 {total_pages} 页")

        # 确定要处理的页面
        if pages is None:
            pages = list(range(total_pages))

        all_data = []
        for page_num in pages:
            if page_num >= total_pages:
                logger.warning(f"页码 {page_num} 超出范围，跳过")
                continue

            try:
                # 转换为图片并提取
                logger.info(f"转换第 {page_num + 1} 页为图片...")
                image_bytes = pdf_page_to_image(pdf_path, page_num)
                page_data = self.extract_with_vision_model(image_bytes, page_num)

                # 添加页码信息
                for record in page_data:
                    record['_page_num'] = page_num + 1

                all_data.extend(page_data)
                logger.info(f"第 {page_num + 1} 页完成，提取 {len(page_data)} 条记录")

                # 每页处理后等待3秒，避免触发API限流
                if page_num < len(pages) - 1:
                    logger.debug("等待3秒避免API限流...")
                    time.sleep(3)

            except Exception as e:
                logger.error(f"处理第 {page_num + 1} 页时出错: {e}", exc_info=True)
                continue

        logger.info(f"PDF处理完成，共提取 {len(all_data)} 条记录")
        self._log_extraction(pdf_path, all_data)
        return all_data

    def extract_with_vision_model(self, image_bytes: bytes, page_num: int) -> List[Dict[str, Any]]:
        """
        使用视觉模型提取数据

        Args:
            image_bytes: 图片字节数据
            page_num: 页码（从0开始）

        Returns:
            提取的行程数据列表
        """
        logger.info(f"正在使用AI模型分析第 {page_num + 1} 页...")

        # 调用AI API获取响应
        raw_response = self.api_caller.call(image_bytes, EXTRACTION_PROMPT)

        # 解析响应
        parsed_data, normalized_data = self.response_parser.parse_response(raw_response, self.provider)

        # 记录审核日志
        self._log_ai_response(page_num, raw_response, parsed_data, normalized_data)

        return normalized_data

    def _log_ai_response(self, page_num: int, raw_response: str,
                        parsed_data: List[Dict[str, Any]],
                        normalized_data: List[Dict[str, Any]]) -> None:
        """记录AI响应的审核日志"""
        try:
            self.audit_logger.log_ai_response(
                pdf_name=self._current_pdf_name,
                page_num=page_num + 1,
                raw_response=raw_response,
                parsed_data=parsed_data,
                normalized_data=normalized_data,
                provider=self.provider,
                model=self.model
            )
        except Exception as e:
            logger.warning(f"记录审核日志失败: {e}")

    def _log_extraction(self, pdf_path: str, records: List[Dict[str, Any]]) -> None:
        """记录PDF提取完成的汇总日志"""
        try:
            self.audit_logger.log_extraction_complete(
                pdf_name=self._current_pdf_name,
                total_records=records
            )
        except Exception as e:
            logger.warning(f"记录PDF汇总日志失败: {e}")
