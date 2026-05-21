import re
import logging
from typing import List, Tuple, Optional

logger = logging.getLogger(__name__)


class LocationParser:
    """地点信息解析器"""
    
    def __init__(self, separators: List[str], keywords: List[str]):
        self.separators = separators
        self.keywords = keywords
        
    def parse_locations(self, location_text: str, city: str = "") -> Tuple[str, str]:
        """
        解析起点和终点信息
        
        Args:
            location_text: 地点文本
            city: 城市名称（用于清理重复信息）
            
        Returns:
            (起点, 终点) 元组
        """
        if not location_text:
            return "", ""
        
        # 尝试使用分隔符分割
        start_location, end_location = self._try_separator_split(location_text)
        if start_location and end_location:
            return self._clean_locations(start_location, end_location, city)
        
        # 尝试使用关键词匹配
        start_location, end_location = self._try_keyword_matching(location_text)
        if start_location and end_location:
            return self._clean_locations(start_location, end_location, city)
        
        # 使用简单分割作为最后手段
        start_location, end_location = self._simple_split(location_text)
        return self._clean_locations(start_location, end_location, city)
    
    def _try_separator_split(self, text: str) -> Tuple[str, str]:
        """尝试使用分隔符分割"""
        for separator in self.separators:
            if separator in text:
                # 首先按空格分割，处理多个地址段的情况
                space_parts = text.split()
                
                logger.debug(f"空格分割结果: {space_parts}")
                
                # 查找包含分隔符的部分
                parts_with_separator = []
                current_part = ""
                
                for part in space_parts:
                    if separator in part:
                        if current_part:
                            parts_with_separator.append(current_part.strip())
                            current_part = ""
                        parts_with_separator.append(part.strip())
                    else:
                        if current_part:
                            current_part += " " + part
                        else:
                            current_part = part
                
                if current_part:
                    parts_with_separator.append(current_part.strip())
                
                logger.debug(f"包含分隔符的部分: {parts_with_separator}")
                
                if len(parts_with_separator) >= 2:
                    # 第一个部分作为起点
                    start_part = parts_with_separator[0]
                    # 最后一个部分作为终点
                    end_part = parts_with_separator[-1]
                    
                    logger.debug(f"使用分隔符 '{separator}' 分割: '{start_part}' -> '{end_part}'")
                    return start_part.strip(), end_part.strip()
                
                # 备用方案：如果没有找到合适的分隔部分，尝试传统分割
                parts = text.split(separator)
                if len(parts) >= 2:
                    # 智能分割：找到中间的分割点
                    mid_index = len(parts) // 2
                    start_part = separator.join(parts[:mid_index]).strip()
                    end_part = separator.join(parts[mid_index:]).strip()
                    
                    # 如果分割后的部分太短，尝试调整
                    if len(start_part) < 3:
                        start_part = parts[0] + separator + parts[1] if len(parts) > 2 else parts[0]
                    if len(end_part) < 3:
                        end_part = parts[-2] + separator + parts[-1] if len(parts) > 2 else parts[-1]
                    
                    logger.debug(f"使用智能分隔符分割: '{start_part}' -> '{end_part}'")
                    return start_part.strip(), end_part.strip()
        
        return "", ""
    
    def _try_keyword_matching(self, text: str) -> Tuple[str, str]:
        """尝试使用关键词匹配"""
        # 提取包含关键词的短语
        location_pattern = r'([^\s]*[门站路街区广场大厦中心小区园院楼厤厅店][^\s]*)'
        matches = re.findall(location_pattern, text)
        
        if len(matches) >= 2:
            start_location = matches[0]
            end_location = matches[1]
            logger.debug(f"使用关键词匹配: '{start_location}' -> '{end_location}'")
            return start_location, end_location
        elif len(matches) == 1:
            start_location = matches[0]
            # 在剩余文本中查找其他可能的终点
            remaining_text = text.replace(start_location, '').strip()
            end_matches = re.findall(location_pattern, remaining_text)
            if end_matches:
                end_location = end_matches[0]
                logger.debug(f"关键词匹配(单起点): '{start_location}' -> '{end_location}'")
                return start_location, end_location
        
        return "", ""
    
    def _simple_split(self, text: str) -> Tuple[str, str]:
        """简单分割"""
        words = text.split()
        if len(words) >= 2:
            mid = len(words) // 2
            start_location = ' '.join(words[:mid]).strip()
            end_location = ' '.join(words[mid:]).strip()
            logger.debug(f"使用简单分割: '{start_location}' -> '{end_location}'")
            return start_location, end_location
        elif len(words) == 1:
            logger.debug(f"只有一个地点: '{words[0]}'")
            return words[0], ""
        
        return text, ""
    
    def _clean_locations(self, start_location: str, end_location: str, city: str) -> Tuple[str, str]:
        """清理地点信息，移除重复的城市名称"""
        if city:
            # 移除起点中的城市名重复
            if city in start_location:
                start_location = start_location.replace(city, '').strip()
                # 清理多余的连接符
                start_location = re.sub(r'^[\|\-\→\s]+', '', start_location)
            
            # 移除终点中的城市名重复
            if city in end_location:
                end_location = end_location.replace(city, '').strip()
                # 清理多余的连接符
                end_location = re.sub(r'^[\|\-\→\s]+', '', end_location)
        
        # 通用清理
        start_location = start_location.strip(' |->→')
        end_location = end_location.strip(' |->→')
        
        logger.debug(f"清理后的地点: 起点='{start_location}', 终点='{end_location}'")
        return start_location, end_location
    
    def extract_location_from_line(self, line: str, line_index: int, next_line: str = "") -> str:
        """
        从单行文本中提取完整的地点信息
        
        Args:
            line: 当前行
            line_index: 当前行索引
            next_line: 下一行（用于拼接获取完整信息）
            
        Returns:
            完整的地点信息
        """
        full_text = line.strip()
        
        # 如果当前行信息不完整，尝试拼接下一行
        if next_line and len(full_text.split()) < 6:
            full_text += " " + next_line.strip()
            logger.debug(f"拼接行 {line_index} 和 {line_index + 1}: {full_text}")
        
        return full_text