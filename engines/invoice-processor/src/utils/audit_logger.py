#!/usr/bin/env python3
"""
AI识别审核日志模块

功能：
1. 保存AI识别的原始响应内容
2. 保存标准化后的解析数据
3. 支持按时间和PDF文件组织日志
4. 便于人工审核AI识别结果
"""

import os
import json
import logging
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any, Optional

logger = logging.getLogger(__name__)


class AuditLogger:
    """AI识别结果审核日志记录器"""
    
    def __init__(self, log_dir: Optional[str] = None):
        """
        初始化审核日志记录器
        
        Args:
            log_dir: 日志保存目录，默认为项目根目录下的 logs/ai_audit
        """
        if log_dir is None:
            # 默认日志目录：项目根目录/logs/ai_audit
            project_root = Path(__file__).parent.parent
            log_dir = project_root / "logs" / "ai_audit"
        
        self.log_dir = Path(log_dir)
        self.log_dir.mkdir(parents=True, exist_ok=True)
        
        # 当前会话的日志文件
        self.session_id = datetime.now().strftime("%Y%m%d_%H%M%S")
        self.session_dir = self.log_dir / self.session_id
        self.session_dir.mkdir(parents=True, exist_ok=True)
        
        # 会话汇总日志
        self.summary_file = self.session_dir / "summary.json"
        self.summary_data = {
            "session_id": self.session_id,
            "start_time": datetime.now().isoformat(),
            "end_time": None,
            "total_pdfs": 0,
            "total_pages": 0,
            "total_records": 0,
            "files": []
        }
        
        logger.info(f"审核日志目录: {self.session_dir}")
    
    def log_ai_response(
        self,
        pdf_name: str,
        page_num: int,
        raw_response: str,
        parsed_data: List[Dict[str, Any]],
        normalized_data: Optional[List[Dict[str, Any]]] = None,
        provider: str = "",
        model: str = ""
    ) -> str:
        """
        记录AI响应内容
        
        Args:
            pdf_name: PDF文件名
            page_num: 页码（从1开始）
            raw_response: AI返回的原始响应文本
            parsed_data: 解析后的JSON数据（标准化前）
            normalized_data: 标准化后的数据
            provider: AI提供商
            model: AI模型名称
            
        Returns:
            日志文件路径
        """
        timestamp = datetime.now()
        
        # 创建PDF专属日志目录
        safe_pdf_name = Path(pdf_name).stem  # 去掉扩展名
        safe_pdf_name = "".join(c if c.isalnum() or c in ('_', '-', '.') else '_' for c in safe_pdf_name)
        pdf_log_dir = self.session_dir / safe_pdf_name
        pdf_log_dir.mkdir(parents=True, exist_ok=True)
        
        # 日志文件名
        log_filename = f"page_{page_num:03d}_{timestamp.strftime('%H%M%S')}.json"
        log_path = pdf_log_dir / log_filename
        
        # 构建日志内容
        log_entry = {
            "metadata": {
                "timestamp": timestamp.isoformat(),
                "pdf_name": pdf_name,
                "page_num": page_num,
                "provider": provider,
                "model": model
            },
            "raw_response": raw_response,
            "parsed_data": parsed_data,
            "normalized_data": normalized_data or [],
            "record_count": len(normalized_data) if normalized_data else len(parsed_data)
        }
        
        # 写入日志文件
        with open(log_path, 'w', encoding='utf-8') as f:
            json.dump(log_entry, f, ensure_ascii=False, indent=2)
        
        logger.debug(f"审核日志已保存: {log_path}")
        
        # 更新汇总信息
        self._update_summary(pdf_name, page_num, log_entry["record_count"])
        
        return str(log_path)
    
    def log_extraction_complete(
        self,
        pdf_name: str,
        total_records: List[Dict[str, Any]]
    ) -> str:
        """
        记录单个PDF提取完成的汇总信息
        
        Args:
            pdf_name: PDF文件名
            total_records: 该PDF所有提取的记录
            
        Returns:
            汇总日志文件路径
        """
        safe_pdf_name = Path(pdf_name).stem
        safe_pdf_name = "".join(c if c.isalnum() or c in ('_', '-', '.') else '_' for c in safe_pdf_name)
        pdf_log_dir = self.session_dir / safe_pdf_name
        
        # PDF汇总文件
        pdf_summary_path = pdf_log_dir / "_summary.json"
        
        pdf_summary = {
            "pdf_name": pdf_name,
            "extraction_time": datetime.now().isoformat(),
            "total_records": len(total_records),
            "records": total_records
        }
        
        with open(pdf_summary_path, 'w', encoding='utf-8') as f:
            json.dump(pdf_summary, f, ensure_ascii=False, indent=2)
        
        logger.info(f"PDF提取汇总已保存: {pdf_summary_path}")
        
        return str(pdf_summary_path)
    
    def _update_summary(self, pdf_name: str, page_num: int, record_count: int):
        """更新会话汇总信息"""
        # 查找或创建PDF条目
        pdf_entry = None
        for entry in self.summary_data["files"]:
            if entry["pdf_name"] == pdf_name:
                pdf_entry = entry
                break
        
        if pdf_entry is None:
            pdf_entry = {
                "pdf_name": pdf_name,
                "pages": [],
                "total_records": 0
            }
            self.summary_data["files"].append(pdf_entry)
            self.summary_data["total_pdfs"] += 1
        
        # 添加页面信息
        pdf_entry["pages"].append({
            "page_num": page_num,
            "record_count": record_count
        })
        pdf_entry["total_records"] += record_count
        
        self.summary_data["total_pages"] += 1
        self.summary_data["total_records"] += record_count
        
        # 保存汇总文件
        self._save_summary()
    
    def _save_summary(self):
        """保存汇总信息到文件"""
        self.summary_data["end_time"] = datetime.now().isoformat()
        
        with open(self.summary_file, 'w', encoding='utf-8') as f:
            json.dump(self.summary_data, f, ensure_ascii=False, indent=2)
    
    def finalize(self):
        """完成日志记录会话"""
        self.summary_data["end_time"] = datetime.now().isoformat()
        self._save_summary()
        
        logger.info(f"审核日志会话完成: {self.session_id}")
        logger.info(f"  - 处理PDF: {self.summary_data['total_pdfs']} 个")
        logger.info(f"  - 处理页面: {self.summary_data['total_pages']} 页")
        logger.info(f"  - 提取记录: {self.summary_data['total_records']} 条")
        logger.info(f"  - 日志目录: {self.session_dir}")
    


# 全局审核日志实例（懒加载）
_audit_logger: Optional[AuditLogger] = None


def get_audit_logger() -> AuditLogger:
    """获取全局审核日志实例"""
    global _audit_logger
    if _audit_logger is None:
        _audit_logger = AuditLogger()
    return _audit_logger


