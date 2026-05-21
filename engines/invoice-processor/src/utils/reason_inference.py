#!/usr/bin/env python3
"""
事由推断工具函数
根据终点地址推断行程事由
"""

import re


def infer_reason_from_location(end_location: str) -> str:
    """
    根据终点地址推断事由

    Args:
        end_location: 终点地址

    Returns:
        推断的事由，匹配不上则返回空字符串
    """
    if not end_location:
        return ''

    # 车站/机场关键词 → 前往车站、机场
    station_airport_pattern = re.compile(
        r'(火车站|高铁站|动车站|地铁站|汽车站|客运站|'
        r'机场|航站楼|T1|T2|T3|首都机场|大兴机场|虹桥机场|浦东机场)'
    )
    if station_airport_pattern.search(end_location):
        return '前往车站、机场'

    # 酒店关键词 → 前往项目酒店
    hotel_pattern = re.compile(
        r'(酒店|宾馆|饭店|旅社|旅店|旅馆|民宿|客栈|'
        r'公寓酒店|精选酒店|快捷酒店|商务酒店|度假酒店|'
        r'希尔顿|万豪|喜来登|洲际|凯悦|香格里拉|如家|汉庭|7天|全季|亚朵)'
    )
    if hotel_pattern.search(end_location):
        return '前往项目酒店'

    # 医院/项目地关键词 → 前往项目地（优先于小区规则，避免"院"字误匹配）
    hospital_pattern = re.compile(
        r'(医院|诊所|卫生院|医疗中心|门诊部|急诊|体检中心|泰康)'
    )
    if hospital_pattern.search(end_location):
        return '前往项目地'

    # 小区/住宅关键词 → 前往项目宿舍
    residential_pattern = re.compile(
        r'(小区|花园|公寓|苑|家园|社区|新村|里弄|弄堂|'
        r'庄园|别墅|雅苑|华府|名邸|豪庭|居|寓|阁|轩|府邸)'
    )
    if residential_pattern.search(end_location):
        return '前往项目宿舍'

    # 匹配不上则返回空字符串
    return ''
