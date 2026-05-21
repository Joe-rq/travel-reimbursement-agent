"""
PDF发票A4拼接模块

将多张发票PDF拼接到A4纸上，支持：
- 每页2张发票（上下排列）
- 左侧3cm装订区域
- 裁切虚线标记

配置参数从 config.yaml 加载，如果配置文件不存在则使用默认值
"""

import io
from pathlib import Path
from typing import List, Tuple

from PIL import Image
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.pdfgen import canvas
from reportlab.lib.colors import black
from reportlab.lib.utils import ImageReader

from config import get_config

# 尝试导入PyMuPDF
try:
    import fitz
except ImportError:
    fitz = None


# 加载配置
_config = get_config()
_layout_config = _config.load_pdf_layout_config()

# 配置参数（从配置文件加载）
A4_WIDTH = _layout_config.get('a4_width_cm', 21.0) * cm
A4_HEIGHT = _layout_config.get('a4_height_cm', 29.7) * cm
BINDING_MARGIN = _layout_config.get('binding_margin_cm', 3.0) * cm
INVOICE_WIDTH = A4_WIDTH - BINDING_MARGIN

CUTLINE_FROM_TOP = _layout_config.get('cutline_from_top_cm', 11.5) * cm
CUTLINE_EXTEND = _layout_config.get('cutline_extend_cm', 0.5) * cm
SCALE_FACTOR = _layout_config.get('scale_factor', 0.95)
INVOICES_PER_PAGE = _layout_config.get('invoices_per_page', 2)
RENDER_DPI = _layout_config.get('render_dpi', 300)


def draw_cutline(c, y_position):
    """绘制水平裁切虚线"""
    c.setStrokeColor(black)
    c.setLineWidth(0.5)
    c.setDash(3, 3)
    
    x_start = BINDING_MARGIN - CUTLINE_EXTEND
    x_end = A4_WIDTH + CUTLINE_EXTEND
    c.line(x_start, y_position, x_end, y_position)
    
    c.setDash()


def pdf_to_image(pdf_path: Path, dpi: int = RENDER_DPI) -> Tuple[Image.Image, float, float]:
    """
    将PDF第一页转为PIL Image
    
    Returns:
        (PIL Image, 原始宽度pt, 原始高度pt)
    """
    if fitz is None:
        raise ImportError("需要安装 PyMuPDF: pip install PyMuPDF")
    
    doc = fitz.open(pdf_path)
    page = doc[0]
    
    orig_width_pt = page.rect.width
    orig_height_pt = page.rect.height
    
    zoom = dpi / 72
    matrix = fitz.Matrix(zoom, zoom)
    pix = page.get_pixmap(matrix=matrix, alpha=False)
    img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
    
    doc.close()
    
    return img, orig_width_pt, orig_height_pt


def create_layout_pdf(pdf_files: List[Path], output_path: Path):
    """
    创建拼接后的PDF
    
    Args:
        pdf_files: PDF文件列表
        output_path: 输出文件路径
    """
    if not pdf_files:
        print("⚠️ 没有PDF文件需要拼接")
        return
    
    top_invoice_height = CUTLINE_FROM_TOP
    bottom_invoice_height = A4_HEIGHT - CUTLINE_FROM_TOP
    
    print(f"上方发票区域高度: {top_invoice_height/cm:.2f}cm")
    print(f"下方发票区域高度: {bottom_invoice_height/cm:.2f}cm\n")
    
    # 收集发票信息
    invoices = []
    for pdf_path in pdf_files:
        print(f"  正在转换: {pdf_path.name} ...")
        try:
            img, orig_width, orig_height = pdf_to_image(pdf_path)
            invoices.append({
                'path': pdf_path,
                'image': img,
                'orig_width': orig_width,
                'orig_height': orig_height,
            })
            print(f"    原始: {orig_width/cm:.2f}cm × {orig_height/cm:.2f}cm")
        except Exception as e:
            print(f"    ❌ 转换失败: {e}")
    
    if not invoices:
        print("❌ 没有成功转换的发票")
        return
    
    # 分页
    pages_layout = []
    for i in range(0, len(invoices), INVOICES_PER_PAGE):
        pages_layout.append(invoices[i:i + INVOICES_PER_PAGE])
    
    print(f"\n共 {len(invoices)} 个发票，将生成 {len(pages_layout)} 页\n")
    
    # 创建输出PDF
    c = canvas.Canvas(str(output_path), pagesize=A4)
    
    for page_num, page_invoices in enumerate(pages_layout):
        print(f"正在生成第 {page_num + 1} 页，包含 {len(page_invoices)} 个发票")
        
        # 绘制装订线
        c.setDash(6, 4)
        c.setStrokeColor(black)
        c.setLineWidth(0.3)
        c.line(BINDING_MARGIN, 0, BINDING_MARGIN, A4_HEIGHT)
        c.setDash()
        
        # 绘制裁切线
        cutline_top_y = A4_HEIGHT - CUTLINE_FROM_TOP
        draw_cutline(c, cutline_top_y)
        cutline_bottom_y = CUTLINE_FROM_TOP
        draw_cutline(c, cutline_bottom_y)
        
        # 绘制发票
        for idx, inv in enumerate(page_invoices):
            if idx == 0:
                target_height = top_invoice_height
                scale_by_width = INVOICE_WIDTH / inv['orig_width']
                scale_by_height = target_height / inv['orig_height']
                scale = min(scale_by_width, scale_by_height) * SCALE_FACTOR
                
                final_width = inv['orig_width'] * scale
                final_height = inv['orig_height'] * scale
                
                x = BINDING_MARGIN
                y = A4_HEIGHT - final_height
            else:
                target_height = bottom_invoice_height
                scale_by_width = INVOICE_WIDTH / inv['orig_width']
                scale_by_height = target_height / inv['orig_height']
                scale = min(scale_by_width, scale_by_height) * SCALE_FACTOR
                
                final_width = inv['orig_width'] * scale
                final_height = inv['orig_height'] * scale
                
                x = BINDING_MARGIN
                y = 0
            
            print(f"    发票 {idx+1}: {inv['path'].name}")
            print(f"      缩放后: {final_width/cm:.2f}cm × {final_height/cm:.2f}cm")
            
            img_reader = ImageReader(inv['image'])
            c.drawImage(
                img_reader, x, y,
                width=final_width, height=final_height,
                preserveAspectRatio=True, anchor='sw'
            )
        
        if page_num < len(pages_layout) - 1:
            c.showPage()
    
    c.save()
    print(f"\n✅ 输出文件已保存: {output_path}")


def layout_invoices(
    input_dirs: List[Path],
    output_path: Path = None,
    exclude_patterns: List[str] = None
) -> Path:
    """
    拼接多个目录中的发票
    
    Args:
        input_dirs: 输入目录列表
        output_path: 输出文件路径
        exclude_patterns: 排除的文件名模式
    
    Returns:
        输出文件路径
    """
    exclude_patterns = exclude_patterns or ["output_", "行程单", "DispatchHotelInfo_", "finreimTaxi_"]
    
    # 收集所有PDF
    pdf_files = []
    for dir_path in input_dirs:
        dir_path = Path(dir_path)
        if not dir_path.exists():
            print(f"⚠️ 目录不存在: {dir_path}")
            continue
        
        for pdf_file in dir_path.glob("*.pdf"):
            # 检查排除模式
            skip = False
            for pattern in exclude_patterns:
                if pattern in pdf_file.name:
                    skip = True
                    break
            if not skip:
                pdf_files.append(pdf_file)
                # 特殊规则：酒店发票打印两份
                if "3_酒店住宿" in dir_path.name:
                    print(f"  [x2] 酒店发票自动复制: {pdf_file.name}")
                    pdf_files.append(pdf_file)
    
    if not pdf_files:
        print("❌ 未找到需要拼接的PDF文件")
        return None
    
    print(f"🖨️ 找到 {len(pdf_files)} 个发票需要拼接\n")
    
    # 确定输出路径
    if output_path is None:
        output_path = input_dirs[0].parent / "output" / "打印_拼接发票.pdf"
    
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    
    create_layout_pdf(pdf_files, output_path)
    
    return output_path


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) < 2:
        print("用法: python pdf_layout.py <目录1> [目录2] ...")
        sys.exit(1)
    
    input_dirs = [Path(d) for d in sys.argv[1:]]
    layout_invoices(input_dirs)
