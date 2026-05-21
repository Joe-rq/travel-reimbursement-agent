"""数据模型定义"""
from .trip_record import TripRecord
from .classification_result import ClassificationResult, ClassificationCategory, ClassificationMethod
from .extraction_result import ExtractionResult

__all__ = ['TripRecord', 'ClassificationResult', 'ClassificationCategory', 'ClassificationMethod', 'ExtractionResult']
