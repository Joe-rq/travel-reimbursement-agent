import pdfplumber
import logging
import re
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple
from pathlib import Path

from utils.pattern_loader import PatternLoader
from .city_extractor import CityExtractor
from .location_parser import LocationParser
from validation.data_validator import DataValidator
from utils.reason_inference import infer_reason_from_location

logger = logging.getLogger(__name__)


class ItineraryExtractor:
    """滴滴行程单信息提取器"""
    
    def __init__(self, config_path: str = "config.yaml", dump_text_dir: Optional[str] = None):
        self.pattern_loader = PatternLoader(config_path)
        self.pattern_loader.validate_config()
        
        # 初始化各模块
        city_config = self.pattern_loader.get_city_config()
        self.city_extractor = CityExtractor(
            city_patterns=city_config['city_patterns'],
            filter_keywords=city_config['filter_keywords']
        )
        
        location_config = self.pattern_loader.get_location_config()
        self.location_parser = LocationParser(
            separators=location_config['separators'],
            keywords=location_config['keywords']
        )
        
        business_rules = self.pattern_loader.get_business_rules()
        self.validator = DataValidator(business_rules)
        self.dump_text_dir = Path(dump_text_dir) if dump_text_dir else None
        if self.dump_text_dir:
            self.dump_text_dir.mkdir(parents=True, exist_ok=True)
        
        logger.info("行程提取器初始化完成")
    
    def extract_from_pdf(self, pdf_path: str) -> List[Dict[str, Any]]:
        """
        从PDF文件中提取行程信息
        
        Args:
            pdf_path: PDF文件路径
            
        Returns:
            行程信息列表
        """
        logger.info(f"开始处理PDF文件: {pdf_path}")
        all_data = []
        
        try:
            with pdfplumber.open(pdf_path) as pdf:
                for page_num, page in enumerate(pdf.pages, 1):
                    logger.info(f"处理第 {page_num} 页")
                    
                    text = page.extract_text()
                    self._dump_page_text(pdf_path, page_num, text)
                    if not text:
                        logger.warning(f"第 {page_num} 页未提取到文本")
                        continue
                    
                    page_data = self._extract_from_text(text, page_num)
                    all_data.extend(page_data)
                    
                    logger.info(f"第 {page_num} 页提取到 {len(page_data)} 条记录")
            
            logger.info(f"PDF处理完成，共提取 {len(all_data)} 条记录")
            return all_data
            
        except Exception as e:
            logger.error(f"处理PDF文件时出错: {e}")
            raise
    
    def _dump_page_text(self, pdf_path: str, page_num: int, text: Optional[str]) -> None:
        if not self.dump_text_dir:
            return
        pdf_name = Path(pdf_path).stem
        output_path = self.dump_text_dir / f"{pdf_name}_page_{page_num}.txt"
        output_path.write_text(text or "", encoding="utf-8")
    
    def _extract_from_text(self, text: str, page_num: int) -> List[Dict[str, Any]]:
        """从文本中提取行程信息"""
        text = self._normalize_extracted_text(text)
        # 首先尝试使用正则表达式模式匹配
        pattern_match = self.pattern_loader.match_trip_patterns(text)
        
        if pattern_match:
            return self._process_pattern_matches(pattern_match, text, page_num)
        else:
            # 如果模式匹配失败，使用逐行分析
            logger.info(f"第 {page_num} 页未匹配到模式，尝试逐行分析")
            return self._process_line_by_line(text, page_num)

    def _normalize_extracted_text(self, text: str) -> str:
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        if not lines:
            return text
        
        for i, line in enumerate(lines):
            if line.startswith("序号"):
                lines = lines[i + 1:]
                break
        
        if not any(re.match(r'^\d+\s', line) for line in lines):
            return text
        
        records = []
        current = ""
        for line in lines:
            if line.startswith("页码") or line.startswith("页码：") or line.startswith("页码:"):
                continue
            if re.match(r'^\d+\s', line):
                if current:
                    records.append(current.strip())
                current = line
            else:
                if not current:
                    continue
                current += " " + line
        
        if current:
            records.append(current.strip())
        
        normalized_records = [self._normalize_record_text(record) for record in records]
        return "\n".join(normalized_records)

    def _normalize_record_text(self, record: str) -> str:
        record = re.sub(r"曹操出\s+行", "曹操出行", record)
        record = re.sub(r"周\s+([一-龥]{2,6})\s+([一二三四五六日天])\s+市", r"周\2 \1市", record)
        record = re.sub(r"周\s*([一二三四五六日天])\s+([一-龥]{2,6})\s+市", r"周\1 \2市", record)
        record = re.sub(r"\b([一-龥]{2,6})\s+市\b", r"\1市", record)
        record = re.sub(r"\b([一-龥]{2,6})\s+区\b", r"\1区", record)
        record = re.sub(r"\b([一-龥]{2,6})\s+县\b", r"\1县", record)
        
        tokens = record.split()
        num_idxs = [i for i, tok in enumerate(tokens) if re.match(r'^\d+(?:\.\d+)?$', tok)]
        if len(num_idxs) >= 2:
            dist_idx, amt_idx = num_idxs[-2], num_idxs[-1]
            trailing = tokens[amt_idx + 1:]
            if trailing:
                before_dist = tokens[:dist_idx]
                dist_amount = tokens[dist_idx:amt_idx + 1]
                tokens = before_dist + trailing + dist_amount
                record = " ".join(tokens)
        
        return record
    
    def _process_pattern_matches(self, pattern_match: Dict[str, Any], text: str, page_num: int) -> List[Dict[str, Any]]:
        """处理模式匹配结果"""
        matches = pattern_match['matches']
        cities = self.city_extractor.extract_cities_from_text(text)
        
        logger.info(f"第 {page_num} 页找到 {len(cities)} 个城市信息")
        
        page_data = []
        for i, match in enumerate(matches):
            try:
                trip_data = self._parse_pattern_match(match, cities, text, i)
                if trip_data:
                    page_data.append(trip_data)
            except Exception as e:
                logger.error(f"解析第 {i+1} 条记录时出错: {e}")
                continue
        
        return page_data
    
    def _parse_pattern_match(self, match: tuple, cities: List[Tuple[str, int]], text: str, record_index: int) -> Optional[Dict[str, Any]]:
        """解析单个模式匹配结果"""
        try:
            # 根据匹配结果的长度判断格式类型
            if len(match) == 8:
                # 新格式：序号, 车型, 日期, 时间, 城市, 起点终点信息, 里程, 金额
                seq_no, vehicle_type, date, start_time, city, location_info, distance, amount = match
                # 如果车型是"特惠快"，修正为"特惠快车"
                if vehicle_type == "特惠快":
                    vehicle_type = "特惠快车"
            elif len(match) == 6:
                # 宽松模式：序号, 车型, 日期, 时间, 里程, 金额
                seq_no, vehicle_type, date, start_time, distance, amount = match
                # 分配城市
                city = self.city_extractor.get_city_for_record(cities, 0, record_index)
                # 对于宽松模式，地点信息需要从原始文本中提取
                location_info = self._extract_location_from_context(text, record_index)
            elif len(match) == 7:
                # 旧格式：序号, 车型, 日期, 时间, 地点信息, 里程, 金额
                seq_no, vehicle_type, date, start_time, location_info, distance, amount = match
                # 分配城市
                city = self.city_extractor.get_city_for_record(cities, 0, record_index)
            else:
                logger.error(f"模式匹配结果格式不正确: {match}")
                return None
            
            # 解析地点信息
            start_location, end_location = self.location_parser.parse_locations(location_info, city)
            
            # 处理城市名称 - 如果城市名没有后缀，添加合适的后缀
            city = self._normalize_city_name(city)
            
            # 处理日期
            processed_date = self._process_date(date)
            
            # 计算结束时间
            end_time = self._calculate_end_time(processed_date, start_time, float(distance))
            
            trip_data = {
                '乘车日期': processed_date,
                '出发城市': city,
                '起始地点': start_location,
                '起始时间': start_time,
                '结束地点': end_location,
                '结束时间': end_time,
                '单据张数': 1,
                '申报金额': float(amount),
                '事由': infer_reason_from_location(end_location)
            }
            
            # 验证数据
            is_valid, errors, warnings = self.validator.validate_trip_data(trip_data)
            
            if not is_valid:
                logger.warning(f"数据验证失败: {errors}")
            elif warnings:
                logger.info(f"数据验证警告: {warnings}")
            
            return trip_data
            
        except Exception as e:
            logger.error(f"解析模式匹配结果时出错: {e}")
            return None
    
    def _process_line_by_line(self, text: str, page_num: int) -> List[Dict[str, Any]]:
        """逐行分析文本"""
        lines = text.split('\n')
        cities = self.city_extractor.extract_cities_from_text(text)
        page_data = []
        current_city = ""
        
        for i, line in enumerate(lines):
            line = line.strip()
            if not line:
                continue
            
            # 更新当前城市
            for city_name, city_line in cities:
                if abs(city_line - i) < 3:  # 城市信息在当前行附近
                    current_city = city_name
                    break
            
            # 检查是否是行程记录行
            if self._is_trip_record_line(line):
                try:
                    trip_data = self._parse_line_record(line, i, lines, current_city, cities, text)
                    if trip_data:
                        page_data.append(trip_data)
                except Exception as e:
                    logger.error(f"解析行 {i} 时出错: {e}")
                    continue
        
        return page_data
    
    def _is_trip_record_line(self, line: str) -> bool:
        """检查是否是行程记录行"""
        vehicle_types = self.pattern_loader.get_vehicle_types()
        pattern = r'^\d+\s+(' + '|'.join(re.escape(vt) for vt in vehicle_types) + ')'
        return bool(re.match(pattern, line))
    
    def _parse_line_record(self, line: str, line_index: int, all_lines: List[str], 
                          current_city: str, cities: List[Tuple[str, int]], text: str) -> Optional[Dict[str, Any]]:
        """解析单行记录"""
        # 尝试拼接下一行获取完整信息
        full_line = self.location_parser.extract_location_from_line(
            line, line_index, 
            all_lines[line_index + 1] if line_index + 1 < len(all_lines) else ""
        )
        
        parts = full_line.split()
        if len(parts) < 8:
            logger.warning(f"行 {line_index} 信息不完整: {parts}")
            return None
        
        try:
            seq_no = parts[0]
            vehicle_type = parts[1]
            date = parts[2]
            start_time = parts[3]
            
            # 确定城市
            city = current_city
            if not city:
                city = self.city_extractor.find_city_in_context(text, line_index)
            
            # 提取数字部分（里程和金额）
            numbers = []
            location_parts = []
            
            for part in parts[5:]:  # 从第6个元素开始
                if re.match(r'[\d.]+$', part):
                    numbers.append(part)
                else:
                    location_parts.append(part)
            
            if len(numbers) < 2:
                logger.error(f"行 {line_index} 无法提取里程和金额")
                return None
            
            distance = float(numbers[-2])
            amount = numbers[-1]
            
            # 解析地点信息
            location_text = ' '.join(location_parts)
            start_location, end_location = self.location_parser.parse_locations(location_text, city)
            
            # 处理日期和时间
            processed_date = self._process_date(date)
            end_time = self._calculate_end_time(processed_date, start_time, distance)
            
            trip_data = {
                '乘车日期': processed_date,
                '出发城市': city,
                '起始地点': start_location,
                '起始时间': start_time,
                '结束地点': end_location,
                '结束时间': end_time,
                '单据张数': 1,
                '申报金额': float(amount),
                '事由': infer_reason_from_location(end_location)
            }
            
            # 验证数据
            is_valid, errors, warnings = self.validator.validate_trip_data(trip_data)
            
            if not is_valid:
                logger.warning(f"数据验证失败: {errors}")
            elif warnings:
                logger.info(f"数据验证警告: {warnings}")
            
            return trip_data
            
        except Exception as e:
            logger.error(f"解析行记录时出错: {e}")
            return None
    
    def _process_date(self, date_str: str) -> str:
        """处理日期字符串"""
        if len(date_str) == 5:  # 格式为MM-DD
            default_year = self.pattern_loader.get_business_rules().get('default_year', 2025)
            return f'{default_year}-{date_str}'
        return date_str
    
    def _calculate_end_time(self, date_str: str, start_time: str, distance: float) -> str:
        """计算行程结束时间"""
        try:
            start_datetime = datetime.strptime(f'{date_str} {start_time}', '%Y-%m-%d %H:%M')
            
            # 使用配置的平均速度
            avg_speed = self.pattern_loader.get_business_rules().get('average_speed_kmh', 25)
            travel_hours = distance / avg_speed
            travel_minutes = int(travel_hours * 60)
            
            end_datetime = start_datetime + timedelta(minutes=travel_minutes)
            return end_datetime.strftime('%H:%M')
            
        except Exception as e:
            logger.error(f"计算结束时间时出错: {e}")
            return ""
    
    def _normalize_city_name(self, city: str) -> str:
        """
        规范化城市名称 - 添加合适的后缀
        
        Args:
            city: 原始城市名称
            
        Returns:
            规范化后的城市名称
        """
        if not city:
            return city
        
        # 如果已经有后缀，直接返回
        if city.endswith('市') or city.endswith('县') or city.endswith('区'):
            return city
        
        # 根据城市名称长度和特征判断添加什么后缀
        # 一般2-4个字符的地级市添加"市"
        if 2 <= len(city) <= 4:
            # 特殊处理一些已知的地级市
            prefecture_cities = {
                '北京', '上海', '天津', '重庆', '广州', '深圳', '杭州', '南京', '武汉', '成都',
                '西安', '沈阳', '青岛', '大连', '宁波', '厦门', '福州', '济南', '石家庄', '长春',
                '哈尔滨', '呼和浩特', '太原', '郑州', '合肥', '南昌', '长沙', '贵阳', '昆明',
                '拉萨', '兰州', '西宁', '银川', '乌鲁木齐', '南宁', '海口', '台北', '香港', '澳门'
            }
            
            if city in prefecture_cities:
                return city + '市'
            
            # 对于其他情况，默认添加"市"
            return city + '市'
        elif len(city) > 4:
            # 较长的可能是区县，尝试判断是否以区县结尾
            if city.endswith('新区') or city.endswith('开发区'):
                return city
            # 默认添加"区"
            return city + '区'
        
        return city + '市'  # 默认添加"市"

    def _extract_location_from_context(self, text: str, match_index: int) -> str:
        """
        从文本上下文中提取地点信息（用于宽松模式）
        
        Args:
            text: 完整文本
            match_index: 匹配结果的索引
            
        Returns:
            提取的地点信息
        """
        lines = text.split('\n')
        
        # 查找包含车辆类型的行
        vehicle_types = self.pattern_loader.get_vehicle_types()
        vehicle_pattern = r'^\d+\s+(' + '|'.join(re.escape(vt) for vt in vehicle_types) + ')'
        
        record_lines = []
        for i, line in enumerate(lines):
            if re.match(vehicle_pattern, line):
                record_lines.append((i, line.strip()))
        
        # 获取当前记录的行
        if match_index < len(record_lines):
            line_num, line_text = record_lines[match_index]
            
            # 尝试从这一行中提取地点信息
            # 移除已知的固定部分：序号、车型、时间、周X、市、城市、里程、金额
            parts = line_text.split()
            if len(parts) >= 8:
                # 假设地点信息在中间部分
                # 格式：序号 车型 日期 时间 周X 市 城市 [地点信息] 里程 金额
                location_parts = parts[7:-2]  # 去掉前后的固定部分
                return ' '.join(location_parts)
        
        return ""
    
    def extract_and_validate(self, pdf_path: str) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
        """
        提取数据并进行验证
        
        Args:
            pdf_path: PDF文件路径
            
        Returns:
            (提取的数据列表, 验证统计信息)
        """
        logger.info(f"开始提取和验证: {pdf_path}")
        
        # 提取数据
        data = self.extract_from_pdf(pdf_path)
        
        # 批量验证
        valid_data, invalid_data = self.validator.validate_batch(data)
        
        # 获取验证统计
        validation_summary = self.validator.get_validation_summary(data)
        
        logger.info(f"提取完成: 总共 {len(data)} 条，有效 {len(valid_data)} 条，无效 {len(invalid_data)} 条")
        
        return valid_data, validation_summary
