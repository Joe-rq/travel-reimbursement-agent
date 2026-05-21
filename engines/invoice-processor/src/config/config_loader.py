#!/usr/bin/env python3
"""
统一配置加载器

提供集中的配置管理，支持从 config.yaml 加载配置，
并提供默认值以保持向后兼容性。
"""

import yaml
import logging
from pathlib import Path
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)


class ConfigLoader:
    """统一的配置加载器"""

    def __init__(self, config_path: str = "config.yaml"):
        """
        初始化配置加载器

        Args:
            config_path: 配置文件路径，默认为 config.yaml
        """
        self.config_path = Path(config_path)
        self._config: Optional[Dict[str, Any]] = None
        self._load_config()

    def _load_config(self) -> None:
        """加载配置文件"""
        if not self.config_path.exists():
            logger.warning(f"配置文件不存在: {self.config_path}，将使用默认配置")
            self._config = {}
            return

        try:
            with open(self.config_path, 'r', encoding='utf-8') as f:
                self._config = yaml.safe_load(f) or {}
            logger.info(f"成功加载配置文件: {self.config_path}")
        except Exception as e:
            logger.error(f"加载配置文件失败: {e}，将使用默认配置")
            self._config = {}

    def get(self, key: str, default: Any = None) -> Any:
        """
        获取配置项

        Args:
            key: 配置键，支持点号分隔的嵌套键（如 "pdf_layout.render_dpi"）
            default: 默认值

        Returns:
            配置值或默认值
        """
        if self._config is None:
            return default

        keys = key.split('.')
        value = self._config

        for k in keys:
            if isinstance(value, dict) and k in value:
                value = value[k]
            else:
                return default

        return value

    def load_classification_rules(self) -> Dict[str, Dict[str, Any]]:
        """
        加载文件名分类规则

        Returns:
            分类规则字典，格式：
            {
                "0_封面": {
                    "patterns": [...],
                    "keywords": [...],
                    "rename": False
                },
                ...
            }
        """
        rules_config = self.get('classification_rules', {})

        # 转换为代码期望的格式
        rules = {}
        for name, config in rules_config.items():
            category = config.get('category', f"5_其他")
            rules[category] = {
                'patterns': config.get('patterns', []),
                'keywords': config.get('keywords', []),
                'rename': config.get('rename', True)
            }

        # 如果配置为空，返回默认规则
        if not rules:
            rules = self._get_default_classification_rules()

        return rules

    def load_text_classification_rules(self) -> Dict[str, Dict[str, Any]]:
        """
        加载文本内容分类规则

        Returns:
            文本分类规则字典，格式：
            {
                "0_封面": {
                    "keywords": [...],
                    "required_count": 1
                },
                ...
            }
        """
        rules_config = self.get('text_classification_rules', {})

        # 转换为代码期望的格式
        rules = {}
        for name, config in rules_config.items():
            category = config.get('category', f"5_其他")
            rules[category] = {
                'keywords': config.get('keywords', []),
                'required_count': config.get('required_count', 1)
            }

        # 如果配置为空，返回默认规则
        if not rules:
            rules = self._get_default_text_classification_rules()

        return rules

    def load_pdf_layout_config(self) -> Dict[str, Any]:
        """
        加载 PDF 布局配置

        Returns:
            PDF 布局配置字典
        """
        layout_config = self.get('pdf_layout', {})

        # 如果配置为空，返回默认配置
        if not layout_config:
            layout_config = self._get_default_pdf_layout_config()

        return layout_config

    def load_content_classification_config(self) -> Dict[str, Any]:
        """
        加载内容分类配置（包括阈值）

        Returns:
            内容分类配置字典
        """
        content_config = self.get('content_classification', {})

        # 如果配置为空，返回默认配置
        if not content_config:
            content_config = self._get_default_content_classification_config()

        return content_config

    def _get_default_classification_rules(self) -> Dict[str, Dict[str, Any]]:
        """获取默认的文件名分类规则"""
        return {
            "0_封面": {
                "patterns": [r"^ReportServer"],
                "keywords": ["报销单", "费用报销"],
                "rename": False,
            },
            "1_城际交通": {
                "patterns": [],
                "keywords": ["铁路电子客票", "机票", "航空", "火车票", "高铁", "行程单-", "航班"],
                "rename": True,
            },
            "2_市内交通": {
                "patterns": [r"^finreimTaxi_"],
                "keywords": ["滴滴", "曹操", "高德", "吉利优行", "首汽", "神州", "T3出行", "花小猪", "地铁", "公交", "京城地铁", "地铁运营"],
                "rename": True,
            },
            "3_酒店住宿": {
                "patterns": [r"^DispatchHotelInfo_"],
                "keywords": ["酒店", "宾馆", "旅馆", "住宿", "客房", "假日", "如家", "汉庭", "维也纳", "泰康之家", "骊京"],
                "rename": True,
            },
        }

    def _get_default_text_classification_rules(self) -> Dict[str, Dict[str, Any]]:
        """获取默认的文本分类规则"""
        return {
            "0_封面": {
                "keywords": ["报销单", "费用报销", "差旅费", "Expense Report", "ReportServer"],
                "required_count": 1,
            },
            "1_城际交通": {
                "keywords": [
                    "铁路电子客票", "中国铁路", "火车票", "动车", "高铁",
                    "航空运输电子客票", "机票", "登机牌", "航班", "航空", "行程单",
                    "TRAIN TICKET", "FLIGHT", "BOARDING PASS", "东华医为"
                ],
                "required_count": 1,
            },
            "2_市内交通": {
                "keywords": [
                    "滴滴出行", "行程明细", "网约车",
                    "曹操出行", "高德打车", "T3出行", "首汽约车", "吉利优行",
                    "地铁", "轨道交通", "公交", "一卡通",
                    "快车", "专车", "出租车"
                ],
                "required_count": 1,
            },
            "3_酒店住宿": {
                "keywords": [
                    "酒店", "宾馆", "旅馆", "住宿费", "客房费",
                    "如家", "汉庭", "7天", "锦江", "维也纳",
                    "希尔顿", "万豪", "洲际", "喜来登", "骊京",
                    "HOTEL", "ACCOMMODATION"
                ],
                "required_count": 1,
            },
        }

    def _get_default_pdf_layout_config(self) -> Dict[str, Any]:
        """获取默认的 PDF 布局配置"""
        return {
            'a4_width_cm': 21.0,
            'a4_height_cm': 29.7,
            'binding_margin_cm': 3.0,
            'cutline_from_top_cm': 11.5,
            'cutline_extend_cm': 0.5,
            'render_dpi': 300,
            'scale_factor': 0.95,
            'invoices_per_page': 2,
        }

    def _get_default_content_classification_config(self) -> Dict[str, Any]:
        """获取默认的内容分类配置"""
        return {
            'enabled': False,
            'use_ai': False,
            'thresholds': {
                'filename_high': 0.75,
                'text_medium': 0.6,
                'ai_high': 0.9,
                'ai_medium': 0.8,
                'ai_low': 0.3,
                'ai_unrecognized': 0.4,
                'default_low': 0.5,
                'keyword_base': 0.7,
                'keyword_increment': 0.1,
                'keyword_max': 0.9,
            }
        }


# 全局配置实例
_global_config: Optional[ConfigLoader] = None


def get_config(config_path: str = "config.yaml") -> ConfigLoader:
    """
    获取全局配置实例（单例模式）

    Args:
        config_path: 配置文件路径

    Returns:
        ConfigLoader 实例
    """
    global _global_config
    if _global_config is None:
        _global_config = ConfigLoader(config_path)
    return _global_config
