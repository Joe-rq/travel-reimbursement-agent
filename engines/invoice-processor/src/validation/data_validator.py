import logging
from datetime import datetime
from typing import Dict, Any, List, Tuple

logger = logging.getLogger(__name__)


class DataValidator:
    """数据验证器，增强数据质量检查"""
    
    def __init__(self, business_rules: Dict[str, Any]):
        self.rules = business_rules
        self.validation_errors = []
        self.validation_warnings = []
    
    def validate_trip_data(self, data: Dict[str, Any]) -> Tuple[bool, List[str], List[str]]:
        """
        验证行程数据
        
        Args:
            data: 行程数据字典
            
        Returns:
            (是否有效, 错误列表, 警告列表)
        """
        self.validation_errors = []
        self.validation_warnings = []
        
        # 验证日期
        self._validate_date(data.get('乘车日期'))
        
        # 验证时间
        self._validate_time(data.get('起始时间'))
        self._validate_time(data.get('结束时间'))
        
        # 验证金额
        self._validate_amount(data.get('申报金额'))
        
        # 验证地点
        self._validate_location(data.get('起始地点'), "起始地点")
        self._validate_location(data.get('结束地点'), "结束地点")
        
        # 验证城市
        self._validate_city(data.get('出发城市'))
        
        # 验证单据张数
        self._validate_document_count(data.get('单据张数'))
        
        is_valid = len(self.validation_errors) == 0
        
        return is_valid, self.validation_errors.copy(), self.validation_warnings.copy()
    
    def _validate_date(self, date_str: str):
        """验证日期格式"""
        if not date_str:
            self.validation_errors.append("乘车日期不能为空")
            return
        
        try:
            datetime.strptime(date_str, '%Y-%m-%d')
        except ValueError:
            try:
                datetime.strptime(date_str, '%m-%d')
            except ValueError:
                self.validation_errors.append(f"无效的日期格式: {date_str}")
    
    def _validate_time(self, time_str: str):
        """验证时间格式"""
        if not time_str:
            self.validation_errors.append("时间不能为空")
            return
        
        try:
            datetime.strptime(time_str, '%H:%M')
        except ValueError:
            self.validation_errors.append(f"无效的时间格式: {time_str}")
    
    def _validate_amount(self, amount):
        """验证金额合理性"""
        if amount is None:
            self.validation_errors.append("申报金额不能为空")
            return
        
        try:
            amount_float = float(amount)
            
            max_amount = self.rules.get('max_reasonable_amount', 1000)
            min_amount = self.rules.get('min_reasonable_amount', 1)
            
            if amount_float > max_amount:
                self.validation_warnings.append(f"申报金额过高: {amount}元 (超过{max_amount}元)")
            elif amount_float < min_amount:
                self.validation_warnings.append(f"申报金额过低: {amount}元 (低于{min_amount}元)")
                
        except (ValueError, TypeError):
            self.validation_errors.append(f"无效的金额格式: {amount}")
    
    def _validate_location(self, location: str, field_name: str):
        """验证地点信息"""
        if not location:
            self.validation_warnings.append(f"{field_name}为空")
            return
        
        if len(location) < 2:
            self.validation_warnings.append(f"{field_name}过短: {location}")
        elif len(location) > 100:
            self.validation_warnings.append(f"{field_name}过长: {location}")
    
    def _validate_city(self, city: str):
        """验证城市信息"""
        if not city:
            self.validation_warnings.append("出发城市为空")
            return
        
        if len(city) < 2 or len(city) > 10:
            self.validation_warnings.append(f"城市名长度异常: {city}")
    
    def _validate_document_count(self, count):
        """验证单据张数"""
        if count is None:
            self.validation_errors.append("单据张数不能为空")
            return
        
        try:
            count_int = int(count)
            if count_int <= 0:
                self.validation_errors.append(f"单据张数必须大于0: {count}")
            elif count_int > 10:
                self.validation_warnings.append(f"单据张数过多: {count}")
        except (ValueError, TypeError):
            self.validation_errors.append(f"无效的单据张数格式: {count}")
    
    def validate_batch(self, data_list: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """
        批量验证数据
        
        Args:
            data_list: 数据列表
            
        Returns:
            (有效数据列表, 无效数据列表)
        """
        valid_data = []
        invalid_data = []
        
        for i, data in enumerate(data_list):
            is_valid, errors, warnings = self.validate_trip_data(data)
            
            # 添加验证结果到数据
            data['_validation_result'] = {
                'is_valid': is_valid,
                'errors': errors,
                'warnings': warnings,
                'index': i
            }
            
            if is_valid:
                valid_data.append(data)
            else:
                invalid_data.append(data)
                logger.warning(f"数据验证失败 (索引 {i}): {errors}")
            
            # 记录警告
            if warnings:
                logger.info(f"数据验证警告 (索引 {i}): {warnings}")
        
        logger.info(f"批量验证完成: 有效 {len(valid_data)} 条, 无效 {len(invalid_data)} 条")
        return valid_data, invalid_data
    
    def get_validation_summary(self, data_list: List[Dict[str, Any]]) -> Dict[str, Any]:
        """获取验证统计信息"""
        total_count = len(data_list)
        valid_count = 0
        error_count = 0
        warning_count = 0
        
        error_types = {}
        warning_types = {}
        
        for data in data_list:
            validation_result = data.get('_validation_result', {})
            
            if validation_result.get('is_valid', False):
                valid_count += 1
            else:
                error_count += 1
            
            # 统计错误类型
            for error in validation_result.get('errors', []):
                error_types[error] = error_types.get(error, 0) + 1
            
            # 统计警告类型
            for warning in validation_result.get('warnings', []):
                warning_types[warning] = warning_types.get(warning, 0) + 1
                warning_count += 1
        
        return {
            'total_count': total_count,
            'valid_count': valid_count,
            'error_count': error_count,
            'warning_count': warning_count,
            'valid_rate': valid_count / total_count if total_count > 0 else 0,
            'error_types': error_types,
            'warning_types': warning_types
        }