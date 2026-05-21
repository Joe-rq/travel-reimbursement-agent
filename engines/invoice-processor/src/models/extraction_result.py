#!/usr/bin/env python3
"""
提取结果数据类
"""

from dataclasses import dataclass
from typing import Optional, List
from .trip_record import TripRecord


@dataclass
class ExtractionResult:
    """统一的提取结果数据结构"""
    success: bool
    records: List[TripRecord]
    error_message: Optional[str] = None
    total_amount: Optional[float] = None

    def __post_init__(self):
        """计算总金额"""
        if self.total_amount is None and self.records:
            self.total_amount = sum(record.申报金额 for record in self.records)

    def to_dict(self) -> dict:
        """转换为字典"""
        return {
            "success": self.success,
            "records": [record.to_dict() for record in self.records],
            "error_message": self.error_message,
            "total_amount": self.total_amount,
        }

    @classmethod
    def from_dict(cls, data: dict) -> 'ExtractionResult':
        """从字典创建"""
        return cls(
            success=data.get("success", False),
            records=[TripRecord.from_dict(r) for r in data.get("records", [])],
            error_message=data.get("error_message"),
            total_amount=data.get("total_amount"),
        )
