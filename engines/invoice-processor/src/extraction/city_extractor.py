import re
import logging
from typing import List, Tuple, Optional

logger = logging.getLogger(__name__)


class CityExtractor:
    """城市信息提取器"""
    
    def __init__(self, city_patterns: List[str], filter_keywords: List[str]):
        self.city_patterns = city_patterns
        self.filter_keywords = filter_keywords
        self.compiled_patterns = [re.compile(pattern) for pattern in city_patterns]
    
    def extract_cities_from_text(self, text: str) -> List[Tuple[str, int]]:
        """
        从文本中提取城市信息
        
        Args:
            text: 输入文本
            
        Returns:
            城市信息列表，每个元素是(城市名, 行号)的元组
        """
        cities = []
        lines = text.split('\n')
        
        for line_num, line in enumerate(lines):
            line = line.strip()
            if not line:
                continue
                
            for pattern in self.compiled_patterns:
                matches = pattern.finditer(line)
                for match in matches:
                    potential_city = match.group(1)
                    
                    # 过滤不合理的匹配
                    if self._is_valid_city(potential_city):
                        cities.append((potential_city, line_num))
                        logger.debug(f"找到城市: {potential_city} 在第{line_num}行")
                        break
        
        return cities
    
    def _is_valid_city(self, city_name: str) -> bool:
        """检查城市名是否有效"""
        if not city_name or len(city_name) < 2:
            return False
            
        # 过滤包含不合理关键词的城市名
        for keyword in self.filter_keywords:
            if keyword in city_name:
                return False
                
        return True
    
    def get_city_for_record(self, cities: List[Tuple[str, int]], record_line: int, record_index: int) -> str:
        """
        为特定记录分配合适的城市
        
        Args:
            cities: 城市列表
            record_line: 记录所在行号
            record_index: 记录在页面中的索引
            
        Returns:
            分配的城市名
        """
        if not cities:
            return ""
        
        # 找到距离记录最近的已知城市
        nearest_city = ""
        min_distance = float('inf')
        
        for city_name, city_line in cities:
            distance = abs(city_line - record_line)
            if distance < min_distance:
                min_distance = distance
                nearest_city = city_name
        
        # 如果最近的距离也太远，使用页面中第一个城市
        if min_distance > 20 and len(cities) > 0:
            nearest_city = cities[0][0]
            
        return nearest_city
    
    def find_city_in_context(self, text: str, target_line: int, context_range: int = 3) -> str:
        """
        在目标行周围查找城市信息
        
        Args:
            text: 完整文本
            target_line: 目标行号
            context_range: 查找范围（前后几行）
            
        Returns:
            找到的城市名
        """
        lines = text.split('\n')
        start_line = max(0, target_line - context_range)
        end_line = min(len(lines), target_line + context_range + 1)
        
        for line_num in range(start_line, end_line):
            line = lines[line_num].strip()
            
            for pattern in self.compiled_patterns:
                match = pattern.search(line)
                if match:
                    potential_city = match.group(1)
                    if self._is_valid_city(potential_city):
                        return potential_city
        
        return ""