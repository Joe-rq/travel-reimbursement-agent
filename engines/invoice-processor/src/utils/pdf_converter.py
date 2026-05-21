#!/usr/bin/env python3
"""
PDF转图片工具函数
合并重复的PDF转换逻辑
"""

from io import BytesIO
from PIL import Image
import fitz  # PyMuPDF


def pdf_page_to_image(pdf_path: str, page_num: int = 0, dpi: int = 200, format: str = 'PNG') -> bytes:
    """
    将PDF页面转换为图片（主函数）

    Args:
        pdf_path: PDF文件路径
        page_num: 页码（从0开始）
        dpi: 图片分辨率
        format: 图片格式（PNG, JPEG等）

    Returns:
        图片的字节数据
    """
    doc = fitz.open(pdf_path)
    page = doc[page_num]

    # 渲染为图片
    zoom = dpi / 72  # 72是PDF的默认DPI
    mat = fitz.Matrix(zoom, zoom)
    pix = page.get_pixmap(matrix=mat)

    # 转换为PIL Image
    img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)

    # 转换为字节
    img_byte_arr = BytesIO()
    img.save(img_byte_arr, format=format)
    img_byte_arr.seek(0)

    doc.close()

    return img_byte_arr.read()


def pdf_page_to_pil_bytes(pdf_path: str, page_num: int = 0, dpi: int = 200) -> bytes:
    """
    将PDF页面转换为PIL格式的PNG字节数据（兼容旧版）

    Args:
        pdf_path: PDF文件路径
        page_num: 页码（从0开始）
        dpi: 图片分辨率

    Returns:
        PNG格式的图片字节数据
    """
    return pdf_page_to_image(pdf_path, page_num, dpi, format='PNG')


def pdf_page_to_png_bytes(pdf_path: str, page_num: int = 0, dpi: int = 200) -> bytes:
    """
    将PDF页面转换为PNG字节数据（直接使用PyMuPDF，不经过PIL）

    Args:
        pdf_path: PDF文件路径
        page_num: 页码（从0开始）
        dpi: 渲染DPI

    Returns:
        图像的字节数据（PNG格式）
    """
    doc = fitz.open(pdf_path)
    page = doc[page_num]

    # 渲染为图像
    mat = fitz.Matrix(dpi / 72, dpi / 72)
    pix = page.get_pixmap(matrix=mat)

    # 转换为PNG字节
    img_bytes = pix.tobytes("png")
    doc.close()

    return img_bytes
