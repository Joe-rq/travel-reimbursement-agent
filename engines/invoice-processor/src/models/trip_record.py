#!/usr/bin/env python3
"""
行程记录数据类
"""

from dataclasses import dataclass
from typing import Optional


@dataclass
class TripRecord:
    """行程记录数据类"""
    乘车日期: str
    出发城市: str
    起始地点: str
    起始时间: str
    结束地点: str
    里程: float
    申报金额: float
    结束时间: Optional[str] = None
    事由: Optional[str] = None
    _page_num: Optional[int] = None

    def to_dict(self) -> dict:
        """转换为字典"""
        return {
            "乘车日期": self.乘车日期,
            "出发城市": self.出发城市,
            "起始地点": self.起始地点,
            "起始时间": self.起始时间,
            "结束地点": self.结束地点,
            "结束时间": self.结束时间,
            "里程": self.里程,
            "申报金额": self.申报金额,
            "事由": self.事由,
            "_page_num": self._page_num,
        }

    @classmethod
    def from_dict(cls, data: dict) -> 'TripRecord':
        """从字典创建"""
        return cls(
            乘车日期=data.get("乘车日期", ""),
            出发城市=data.get("出发城市", ""),
            起始地点=data.get("起始地点", ""),
            起始时间=data.get("起始时间", ""),
            结束地点=data.get("结束地点", ""),
            里程=data.get("里程", 0.0),
            申报金额=data.get("申报金额", 0.0),
            结束时间=data.get("结束时间"),
            事由=data.get("事由"),
            _page_num=data.get("_page_num"),
        )
