import re
import logging
from typing import List, Dict, Any, Optional
from config import get_config

logger = logging.getLogger(__name__)


class PatternLoader:
    """模式加载器，管理正则表达式模式"""

    def __init__(self, config_path: str = "config.yaml"):
        self.config_path = config_path
        self.config_loader = get_config(config_path)
        self.config = self.config_loader._config  # 获取原始配置字典
        self.trip_patterns = self._compile_trip_patterns()
        self.city_patterns = self._compile_city_patterns()
    
    def _compile_trip_patterns(self) -> List[Dict[str, Any]]:
        """编译行程匹配模式"""
        patterns = []
        trip_config = self.config.get('trip_patterns', [])
        
        for pattern_config in trip_config:
            try:
                compiled_pattern = {
                    'name': pattern_config['name'],
                    'pattern': re.compile(pattern_config['pattern'], re.MULTILINE),
                    'description': pattern_config.get('description', ''),
                    'compiled': True
                }
                patterns.append(compiled_pattern)
                logger.debug(f"编译行程模式: {pattern_config['name']}")
            except re.error as e:
                logger.error(f"编译行程模式失败 '{pattern_config['name']}': {e}")
                continue
        
        return patterns
    
    def _compile_city_patterns(self) -> List[re.Pattern]:
        """编译城市匹配模式"""
        patterns = []
        city_config = self.config.get('city_patterns', [])
        
        for pattern_str in city_config:
            try:
                compiled_pattern = re.compile(pattern_str)
                patterns.append(compiled_pattern)
                logger.debug(f"编译城市模式: {pattern_str}")
            except re.error as e:
                logger.error(f"编译城市模式失败 '{pattern_str}': {e}")
                continue
        
        return patterns
    
    def match_trip_patterns(self, text: str) -> Optional[Dict[str, Any]]:
        """
        尝试匹配行程模式
        
        Args:
            text: 输入文本
            
        Returns:
            匹配结果字典，如果没有匹配则返回None
        """
        for pattern_info in self.trip_patterns:
            try:
                matches = pattern_info['pattern'].findall(text)
                if matches:
                    logger.info(f"使用模式 '{pattern_info['name']}' 匹配到 {len(matches)} 条记录")
                    return {
                        'pattern_name': pattern_info['name'],
                        'matches': matches,
                        'pattern_info': pattern_info
                    }
            except Exception as e:
                logger.error(f"模式匹配出错 '{pattern_info['name']}': {e}")
                continue
        
        logger.debug("没有匹配到任何行程模式")
        return None
    
    def get_business_rules(self) -> Dict[str, Any]:
        """获取业务规则配置"""
        return self.config.get('business_rules', {})
    
    def get_city_config(self) -> Dict[str, Any]:
        """获取城市提取配置"""
        return {
            'city_patterns': self.city_patterns,
            'filter_keywords': self.config.get('city_filter_keywords', [])
        }
    
    def get_location_config(self) -> Dict[str, Any]:
        """获取地点解析配置"""
        return {
            'separators': self.config.get('location_separators', []),
            'keywords': self.config.get('location_keywords', [])
        }
    
    def get_excel_config(self) -> Dict[str, Any]:
        """获取Excel配置"""
        return self.config.get('excel_config', {})
    
    def get_vehicle_types(self) -> List[str]:
        """获取支持的车辆类型"""
        return self.config.get('vehicle_types', [])
    
    def reload_config(self):
        """重新加载配置文件"""
        logger.info("重新加载配置文件")
        self.config = self._load_config()
        self.trip_patterns = self._compile_trip_patterns()
        self.city_patterns = self._compile_city_patterns()
    
    def validate_config(self) -> bool:
        """验证配置文件的完整性"""
        required_sections = ['trip_patterns', 'city_patterns', 'business_rules']
        
        for section in required_sections:
            if section not in self.config:
                logger.error(f"配置文件缺少必要部分: {section}")
                return False
        
        # 验证行程模式
        if not self.trip_patterns:
            logger.error("没有有效的行程匹配模式")
            return False
        
        # 验证城市模式
        if not self.city_patterns:
            logger.error("没有有效的城市匹配模式")
            return False
        
        logger.info("配置文件验证通过")
        return True