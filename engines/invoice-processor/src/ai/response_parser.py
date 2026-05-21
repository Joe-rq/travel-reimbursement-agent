#!/usr/bin/env python3
"""
AI响应解析器
负责解析不同AI提供商的响应并标准化数据格式
"""

import json
import logging
from typing import Dict, Any, Optional, List, Tuple
from datetime import datetime, timedelta

from utils.reason_inference import infer_reason_from_location
from ai.time_calculator import estimate_trip_duration

logger = logging.getLogger(__name__)


class AIResponseParser:
    """AI响应解析器，支持多种AI提供商的响应格式"""

    @staticmethod
    def parse_response(content: str, provider: str = 'zhipu') -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """解析AI返回的响应内容，返回(parsed_data, normalized_data)"""
        try:
            json_str = AIResponseParser._extract_json(content)
            data = json.loads(json_str)
            if not isinstance(data, list):
                logger.warning(f"AI返回的不是数组: {type(data)}")
                return [], []
            parsed_data = data.copy()
            normalized_data = [AIResponseParser.normalize_record(item) for item in data if AIResponseParser.normalize_record(item)]
            logger.info(f"AI成功提取 {len(normalized_data)} 条记录")
            return parsed_data, normalized_data
        except json.JSONDecodeError as e:
            logger.error(f"解析AI响应JSON失败: {e}")
            logger.error(f"响应内容:\n{content[:500]}...")
            return [], []
        except Exception as e:
            logger.error(f"处理AI响应时出错: {e}")
            return [], []

    @staticmethod
    def _extract_json(content: str) -> str:
        """从AI响应中提取JSON字符串"""
        if '```json' in content:
            json_str = content.split('```json')[1].split('```')[0].strip()
        elif '```' in content:
            json_str = content.split('```')[1].split('```')[0].strip()
        else:
            json_str = content.strip()

        # 修复被截断的JSON
        if not json_str.endswith(']'):
            last_complete = json_str.rfind('},')
            if last_complete > 0:
                json_str = json_str[:last_complete + 1] + '\n]'
                logger.warning("检测到JSON被截断，已自动修复")
        return json_str

    @staticmethod
    def normalize_record(item: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """标准化单条记录：将AI返回的各种字段名映射到标准字段"""
        try:
            field_mapping = {
                '乘车日期': ['乘车日期', '上车时间', '日期', '时间', '出发时间'],
                '出发城市': ['出发城市', '城市', '所在城市'],
                '起始地点': ['起始地点', '起点', '出发地', '上车地点'],
                '起始时间': ['起始时间', '上车时间', '出发时间', '开始时间'],
                '结束地点': ['结束地点', '终点', '目的地', '下车地点'],
                '结束时间': ['结束时间', '下车时间', '到达时间'],
                '里程': ['里程', '里程[公里]', '距离', '公里数'],
                '申报金额': ['申报金额', '金额[元]', '金额', '费用', '价格'],
                '单据张数': ['单据张数', '数量'],
                '事由': ['事由', '备注', '说明']
            }

            result = {}
            for standard_field, possible_fields in field_mapping.items():
                value = next((item[f] for f in possible_fields if f in item), None)
                if standard_field == '乘车日期':
                    value = AIResponseParser._parse_date(value, item)
                elif standard_field == '起始时间':
                    value = AIResponseParser._parse_time(value, item)
                elif standard_field == '里程':
                    value = AIResponseParser._parse_distance(value)
                elif standard_field == '出发城市':
                    value = AIResponseParser._parse_location(value)
                elif standard_field == '单据张数':
                    value = value or 1
                result[standard_field] = value or ''

            # 智能计算结束时间
            if not result.get('结束时间') and result.get('起始时间') and result.get('里程'):
                result['结束时间'] = AIResponseParser._calculate_end_time(result['起始时间'], result['里程'])

            # 根据终点推断事由
            if not result.get('事由') and result.get('结束地点'):
                result['事由'] = infer_reason_from_location(result['结束地点'])

            # 清理起终点中的 | 分隔符
            for field in ['起始地点', '结束地点']:
                if result.get(field) and '|' in result[field]:
                    result[field] = result[field].replace('|', '-')

            return result
        except Exception as e:
            logger.error(f"字段标准化失败: {e}, 原始数据: {item}")
            return None

    @staticmethod
    def _parse_date(value: Any, item: Dict[str, Any]) -> str:
        """解析日期字段"""
        if not value or not isinstance(value, str):
            return str(value) if value else ''

        current_year = datetime.now().year
        if len(value) == 5 and '-' in value:
            return f"{current_year}-{value}"
        elif ' ' in value:
            date_part = value.split()[0]
            if len(date_part) == 5:
                return f"{current_year}-{date_part}"
            elif len(date_part) == 10 and date_part[4] == '-':
                try:
                    ai_year = int(date_part[:4])
                    return date_part if abs(ai_year - current_year) <= 1 else f"{current_year}-{date_part[5:]}"
                except ValueError:
                    return f"{current_year}-{date_part[5:]}"
        elif len(value) == 10 and value[4] == '-' and value[7] == '-':
            try:
                ai_year = int(value[:4])
                return value if abs(ai_year - current_year) <= 1 else f"{current_year}-{value[5:]}"
            except ValueError:
                return f"{current_year}-{value[5:]}"
        return str(value)

    @staticmethod
    def _parse_time(value: Any, item: Dict[str, Any]) -> str:
        """解析时间字段"""
        if not value:
            return ''
        if isinstance(value, str):
            if ' ' in value:
                return value.split()[1]
            elif len(value) == 5 and '-' in value:
                for field in ['上车时间', '出发时间', '时间']:
                    if field in item and ' ' in str(item[field]):
                        return str(item[field]).split()[1]
        return str(value)

    @staticmethod
    def _parse_distance(value: Any) -> float:
        """解析里程字段"""
        if value:
            try:
                return float(value)
            except (ValueError, TypeError):
                logger.warning(f"里程数据转换失败: {value}")
        return 0.0

    @staticmethod
    def _parse_location(value: Any) -> str:
        """解析城市字段"""
        if value and isinstance(value, str) and not value.endswith(('市', '县', '区')):
            return value + '市'
        return str(value) if value else ''

    @staticmethod
    def _calculate_end_time(start_time: str, distance_km: float) -> str:
        """根据起始时间和距离计算结束时间"""
        try:
            start = datetime.strptime(start_time, "%H:%M")
            duration = AIResponseParser._estimate_trip_duration(distance_km)
            end = start + timedelta(minutes=duration)
            logger.debug(f"自动计算结束时间: {start_time} + {distance_km}km → {end.strftime('%H:%M')}")
            return end.strftime("%H:%M")
        except Exception as e:
            logger.warning(f"计算结束时间失败: {e}")
            try:
                return (datetime.strptime(start_time, "%H:%M") + timedelta(minutes=15)).strftime("%H:%M")
            except:
                return start_time

    @staticmethod
    def _estimate_trip_duration(distance_km: float) -> int:
        """智能估算行程时长（分钟），委托给 time_calculator 模块"""
        return estimate_trip_duration(distance_km)
