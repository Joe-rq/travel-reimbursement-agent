#!/usr/bin/env python3
"""
时间计算模块
提供行程时长估算和结束时间计算功能
"""

import logging
import re
from datetime import datetime, timedelta
from typing import Optional, Tuple

logger = logging.getLogger(__name__)


def estimate_trip_duration(distance_km: float) -> int:
    """
    智能估算行程时长（分钟）

    基于距离分段估算，考虑市区交通状况：
    - 短途（≤3km）：按15km/h + 5分钟缓冲（考虑等红绿灯、停车）
    - 中途（3-10km）：按20km/h + 3分钟缓冲
    - 长途（>10km）：按30km/h（可能上快速路）

    Args:
        distance_km: 行程距离（公里）

    Returns:
        估算的行程时长（分钟）
    """
    if distance_km <= 0:
        return 10  # 默认最少10分钟

    if distance_km <= 3:
        # 短途：考虑等灯、停车，按15km/h + 5分钟缓冲
        duration = int(distance_km / 15 * 60) + 5
    elif distance_km <= 10:
        # 中途：按20km/h + 3分钟缓冲
        duration = int(distance_km / 20 * 60) + 3
    else:
        # 长途：可能上快速路，按30km/h
        duration = int(distance_km / 30 * 60)

    # 确保至少10分钟
    return max(duration, 10)


def calculate_end_time(start_time: str, distance_km: float) -> str:
    """
    根据起始时间和距离计算结束时间

    Args:
        start_time: 起始时间，格式 "HH:MM"
        distance_km: 距离（公里）

    Returns:
        结束时间，格式 "HH:MM"
    """
    try:
        # 解析起始时间
        start = datetime.strptime(start_time, "%H:%M")

        # 估算行程时长
        duration_minutes = estimate_trip_duration(distance_km)

        # 计算结束时间
        end = start + timedelta(minutes=duration_minutes)

        return end.strftime("%H:%M")

    except Exception as e:
        logger.warning(f"计算结束时间失败: {e}, start_time={start_time}, distance={distance_km}")
        # 失败时返回起始时间+15分钟作为默认
        try:
            start = datetime.strptime(start_time, "%H:%M")
            end = start + timedelta(minutes=15)
            return end.strftime("%H:%M")
        except:
            return start_time  # 实在不行就返回起始时间


def parse_time_range(time_str: str) -> Optional[Tuple[str, str]]:
    """
    解析时间范围字符串

    Args:
        time_str: 时间字符串，如 "08:30-09:00" 或 "08:30"

    Returns:
        (start_time, end_time) 元组，如果解析失败返回None
    """
    if not time_str:
        return None

    # 尝试匹配 "HH:MM-HH:MM" 格式
    match = re.match(r'(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})', time_str)
    if match:
        return match.group(1), match.group(2)

    # 尝试匹配单个时间 "HH:MM"
    match = re.match(r'(\d{1,2}:\d{2})', time_str)
    if match:
        return match.group(1), None

    return None
