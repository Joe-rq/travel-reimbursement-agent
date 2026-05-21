import pandas as pd
import logging
from pathlib import Path
from typing import List, Dict, Any
import openpyxl
from openpyxl.styles import Font, Alignment, NamedStyle
from datetime import datetime

logger = logging.getLogger(__name__)


class ExcelExporter:
    """Excel导出器"""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.sheet_name = config.get('sheet_name', '行程信息')
        self.column_widths = config.get('column_widths', {})
        self.date_format = config.get('date_format', 'yyyy-mm-dd')
        self.time_format = config.get('time_format', 'hh:mm')
        self.amount_format = config.get('amount_format', '#,##0.00')
    
    def export_to_excel(self, data: List[Dict[str, Any]], output_path: str, 
                       include_invalid: bool = False) -> str:
        """
        导出数据到Excel文件
        
        Args:
            data: 行程数据列表
            output_path: 输出文件路径
            include_invalid: 是否包含无效数据
            
        Returns:
            输出文件路径
        """
        if not data:
            logger.warning("没有数据需要导出")
            return ""
        
        try:
            # 分离有效和无效数据
            valid_data = [item for item in data if item.get('_validation_result', {}).get('is_valid', True)]
            invalid_data = [item for item in data if not item.get('_validation_result', {}).get('is_valid', True)]
            
            logger.info(f"准备导出: 有效 {len(valid_data)} 条, 无效 {len(invalid_data)} 条")
            
            # 创建DataFrame
            df = pd.DataFrame(valid_data)
            
            # 移除内部验证字段
            columns_to_export = [col for col in df.columns if not col.startswith('_')]
            df = df[columns_to_export]
            
            # 按日期和时间排序
            if '乘车日期' in df.columns and '起始时间' in df.columns:
                df = df.sort_values(by=['乘车日期', '起始时间'])
            
            # 创建Excel文件
            with pd.ExcelWriter(output_path, engine='openpyxl') as writer:
                # 导出有效数据
                df.to_excel(writer, index=False, sheet_name=self.sheet_name)
                worksheet = writer.sheets[self.sheet_name]
                
                # 设置样式
                self._setup_worksheet_styles(worksheet, df)
                
                # 如果需要，导出无效数据到单独的工作表
                if include_invalid and invalid_data:
                    invalid_df = pd.DataFrame(invalid_data)
                    # 移除内部验证字段
                    invalid_columns = [col for col in invalid_df.columns if not col.startswith('_')]
                    invalid_df = invalid_df[invalid_columns]
                    
                    invalid_sheet_name = f"{self.sheet_name}_无效数据"
                    invalid_df.to_excel(writer, index=False, sheet_name=invalid_sheet_name)
                    invalid_worksheet = writer.sheets[invalid_sheet_name]
                    self._setup_worksheet_styles(invalid_worksheet, invalid_df, is_invalid=True)
                    
                    logger.info(f"无效数据已导出到工作表: {invalid_sheet_name}")
            
            logger.info(f"Excel文件已导出: {output_path}")
            return output_path
            
        except Exception as e:
            logger.error(f"导出Excel文件时出错: {e}")
            raise
    
    def _setup_worksheet_styles(self, worksheet, df: pd.DataFrame, is_invalid: bool = False):
        """设置工作表样式"""
        try:
            # 设置列宽
            for col_idx, column in enumerate(df.columns, 1):
                col_letter = openpyxl.utils.get_column_letter(col_idx)
                width = self.column_widths.get(column, 15)  # 默认宽度15
                worksheet.column_dimensions[col_letter].width = width
            
            # 设置表头样式
            header_font = Font(bold=True, color="FFFFFF" if is_invalid else "000000")
            header_alignment = Alignment(horizontal='center', vertical='center')
            header_fill = openpyxl.styles.PatternFill(start_color="FF6B6B" if is_invalid else "4472C4", 
                                                     end_color="FF6B6B" if is_invalid else "4472C4", 
                                                     fill_type="solid")
            
            for cell in worksheet[1]:
                cell.font = header_font
                cell.alignment = header_alignment
                cell.fill = header_fill
            
            # 设置数据行样式
            data_alignment = Alignment(horizontal='center', vertical='center')
            invalid_fill = openpyxl.styles.PatternFill(start_color="FFE6E6", 
                                                      end_color="FFE6E6", 
                                                      fill_type="solid")
            
            for row_idx, row in enumerate(worksheet.iter_rows(min_row=2), 2):
                for cell in row:
                    cell.alignment = data_alignment
                    
                    # 无效数据使用特殊背景色
                    if is_invalid:
                        cell.fill = invalid_fill
                    
                    # 设置不同列的数据格式
                    column_name = df.columns[cell.column - 1]
                    
                    if column_name == '乘车日期':
                        cell.number_format = self.date_format
                    elif column_name in ['起始时间', '结束时间']:
                        cell.number_format = self.time_format
                    elif column_name == '申报金额':
                        cell.number_format = self.amount_format
            
            # 设置行高
            for row in worksheet.iter_rows():
                worksheet.row_dimensions[row[0].row].height = 20
            
            # 添加边框
            self._add_borders(worksheet, len(df), len(df.columns))
            
            logger.debug(f"工作表样式设置完成，数据行数: {len(df)}")
            
        except Exception as e:
            logger.error(f"设置工作表样式时出错: {e}")
    
    def _add_borders(self, worksheet, row_count: int, col_count: int):
        """添加边框"""
        try:
            thin_border = openpyxl.styles.Border(
                left=openpyxl.styles.Side(style='thin'),
                right=openpyxl.styles.Side(style='thin'),
                top=openpyxl.styles.Side(style='thin'),
                bottom=openpyxl.styles.Side(style='thin')
            )
            
            for row in range(1, row_count + 2):  # +2 包含表头
                for col in range(1, col_count + 1):
                    cell = worksheet.cell(row=row, column=col)
                    cell.border = thin_border
                    
        except Exception as e:
            logger.error(f"添加边框时出错: {e}")
    
    def export_validation_report(self, validation_summary: Dict[str, Any], output_path: str):
        """
        导出验证报告
        
        Args:
            validation_summary: 验证统计信息
            output_path: 输出文件路径
        """
        try:
            report_data = []
            
            # 基本信息
            report_data.append(['验证报告', ''])
            report_data.append(['生成时间', datetime.now().strftime('%Y-%m-%d %H:%M:%S')])
            report_data.append(['', ''])
            
            # 统计信息
            report_data.append(['统计信息', ''])
            report_data.append(['总记录数', validation_summary.get('total_count', 0)])
            report_data.append(['有效记录数', validation_summary.get('valid_count', 0)])
            report_data.append(['无效记录数', validation_summary.get('error_count', 0)])
            report_data.append(['警告记录数', validation_summary.get('warning_count', 0)])
            report_data.append(['有效率', f"{validation_summary.get('valid_rate', 0):.2%}"])
            report_data.append(['', ''])
            
            # 错误类型统计
            error_types = validation_summary.get('error_types', {})
            if error_types:
                report_data.append(['错误类型统计', ''])
                for error_type, count in error_types.items():
                    report_data.append([error_type, count])
                report_data.append(['', ''])
            
            # 警告类型统计
            warning_types = validation_summary.get('warning_types', {})
            if warning_types:
                report_data.append(['警告类型统计', ''])
                for warning_type, count in warning_types.items():
                    report_data.append([warning_type, count])
            
            # 创建DataFrame并导出
            df = pd.DataFrame(report_data, columns=['项目', '值'])
            
            with pd.ExcelWriter(output_path, engine='openpyxl') as writer:
                df.to_excel(writer, index=False, sheet_name='验证报告')
                worksheet = writer.sheets['验证报告']
                
                # 设置样式
                for col_idx, column in enumerate(df.columns, 1):
                    col_letter = openpyxl.utils.get_column_letter(col_idx)
                    worksheet.column_dimensions[col_letter].width = 30
                
                # 设置表头样式
                header_font = Font(bold=True, size=14)
                header_alignment = Alignment(horizontal='center')
                
                for cell in worksheet[1]:
                    cell.font = header_font
                    cell.alignment = header_alignment
            
            logger.info(f"验证报告已导出: {output_path}")
            
        except Exception as e:
            logger.error(f"导出验证报告时出错: {e}")
            raise
    
    def create_summary_report(self, data: List[Dict[str, Any]], output_path: str):
        """
        创建汇总报告
        
        Args:
            data: 行程数据
            output_path: 输出文件路径
        """
        try:
            if not data:
                logger.warning("没有数据用于生成汇总报告")
                return
            
            df = pd.DataFrame(data)
            
            # 移除内部验证字段
            columns_to_export = [col for col in df.columns if not col.startswith('_')]
            df = df[columns_to_export]
            
            # 计算汇总信息
            summary_data = []
            
            # 基本信息
            summary_data.append(['行程汇总报告', ''])
            summary_data.append(['生成时间', datetime.now().strftime('%Y-%m-%d %H:%M:%S')])
            summary_data.append(['总行程数', len(df)])
            summary_data.append(['', ''])
            
            # 按城市统计
            if '出发城市' in df.columns:
                city_stats = df['出发城市'].value_counts()
                summary_data.append(['按城市统计', ''])
                for city, count in city_stats.items():
                    summary_data.append([city, f"{count} 次"])
                summary_data.append(['', ''])
            
            # 按日期统计
            if '乘车日期' in df.columns:
                date_stats = df.groupby('乘车日期').size()
                summary_data.append(['按日期统计', ''])
                for date, count in date_stats.head(10).items():  # 只显示前10个日期
                    summary_data.append([date, f"{count} 次"])
                summary_data.append(['', ''])
            
            # 金额统计
            if '申报金额' in df.columns:
                total_amount = df['申报金额'].sum()
                avg_amount = df['申报金额'].mean()
                max_amount = df['申报金额'].max()
                min_amount = df['申报金额'].min()
                
                summary_data.append(['金额统计', ''])
                summary_data.append(['总金额', f"¥{total_amount:.2f}"])
                summary_data.append(['平均金额', f"¥{avg_amount:.2f}"])
                summary_data.append(['最高金额', f"¥{max_amount:.2f}"])
                summary_data.append(['最低金额', f"¥{min_amount:.2f}"])
            
            # 创建汇总DataFrame
            summary_df = pd.DataFrame(summary_data, columns=['项目', '统计值'])
            
            # 导出到Excel
            with pd.ExcelWriter(output_path, engine='openpyxl') as writer:
                summary_df.to_excel(writer, index=False, sheet_name='汇总报告')
                worksheet = writer.sheets['汇总报告']
                
                # 设置样式
                for col_idx, column in enumerate(summary_df.columns, 1):
                    col_letter = openpyxl.utils.get_column_letter(col_idx)
                    worksheet.column_dimensions[col_letter].width = 25
                
                # 设置表头样式
                header_font = Font(bold=True, size=12)
                header_alignment = Alignment(horizontal='center')
                
                for cell in worksheet[1]:
                    cell.font = header_font
                    cell.alignment = header_alignment
            
            logger.info(f"汇总报告已创建: {output_path}")
            
        except Exception as e:
            logger.error(f"创建汇总报告时出错: {e}")
            raise