#!/usr/bin/env python3
"""
发票分类模块 - 自动识别并分类报销发票

支持的发票类型：
- 报销封面
- 城际交通（高铁、机票）
- 市内网约车（滴滴、曹操等）
- 酒店住宿
- 市内交通（地铁、公交）
"""

import re
import shutil
from pathlib import Path
from typing import Dict, List, Tuple, Optional

from .classification_rules import CLASSIFICATION_RULES, classify_file
from .content_classifier import ContentClassifier


def extract_info_from_filename(filename: str) -> dict:
    """从文件名提取日期、金额等信息"""
    info = {"date": None, "amount": None, "company": None}
    
    # 日期格式匹配
    date_patterns = [
        (r"(\d{6})_", lambda m: f"20{m[0:2]}-{m[2:4]}-{m[4:6]}"),
        (r"(\d{4})年(\d{2})月(\d{2})日", lambda m: f"{m[0]}-{m[1]}-{m[2]}"),
        (r"(\d{4}-\d{2}-\d{2})", lambda m: m[0]),
    ]
    
    for pattern, formatter in date_patterns:
        match = re.search(pattern, filename)
        if match:
            try:
                if len(match.groups()) > 1:
                    info["date"] = formatter(match.groups())
                else:
                    info["date"] = formatter(match.group(1))
                break
            except:
                pass
    
    # 金额提取
    amount_match = re.search(r"[_-](\d+\.?\d*)[_-]", filename)
    if amount_match:
        info["amount"] = amount_match.group(1)
    
    # 公司名提取
    name = filename.replace(".pdf", "")
    name = re.sub(r"^(行程单-|dzfp_\d+_)", "", name)
    name = re.sub(r"\d{6}_\d+\.?\d*_", "", name)
    name = re.sub(r"-\d+\.?\d*-\d{4}年\d{2}月\d{2}日$", "", name)
    name = re.sub(r"_\d{14}$", "", name)
    
    if name and name != filename:
        info["company"] = name.strip("-_")
    
    return info


def generate_new_filename(filename: str, category: str) -> str:
    """生成标准化的新文件名"""
    rules = CLASSIFICATION_RULES.get(category, {})
    
    if not rules.get("rename", True):
        return filename
    
    info = extract_info_from_filename(filename)
    
    if not info["date"] and not info["amount"]:
        return filename
    
    is_itinerary = filename.startswith("行程单-")
    
    parts = []
    if is_itinerary:
        parts.append("行程单")
    if info["date"]:
        parts.append(info["date"])
    if info["amount"]:
        parts.append(f"{float(info['amount']):.2f}")
    if info["company"]:
        parts.append(info["company"][:20])
    
    if parts:
        return "_".join(parts) + ".pdf"
    
    return filename


def classify_invoices(
    source_dir: Path,
    output_dir: Path = None,
    backup: bool = True,
    use_content: bool = False,
    use_ai: bool = False
) -> Dict[str, List[dict]]:
    """
    分类发票主函数

    Args:
        source_dir: 源目录，包含待分类的PDF
        output_dir: 输出目录，默认在源目录下创建分类文件夹
        backup: 是否备份原文件
        use_content: 是否使用内容分类（OCR文本）
        use_ai: 是否使用AI视觉分类（需要API配置）

    Returns:
        分类结果字典
    """
    source_dir = Path(source_dir).resolve()
    output_dir = output_dir or source_dir
    output_dir = Path(output_dir).resolve()
    
    if not source_dir.exists():
        print(f"❌ 目录不存在: {source_dir}")
        return {}
    
    # 创建备份目录
    if backup:
        backup_dir = output_dir / "_backup"
        backup_dir.mkdir(exist_ok=True)
    
    # 创建分类目录
    categories = list(CLASSIFICATION_RULES.keys()) + ["5_其他"]
    for cat in categories:
        (output_dir / cat).mkdir(exist_ok=True)
    
    results = {cat: [] for cat in categories}
    pdf_files = list(source_dir.glob("*.pdf"))
    
    if not pdf_files:
        print("⚠️ 未找到PDF文件")
        return results
    
    print(f"📂 找到 {len(pdf_files)} 个PDF文件\n")

    # 初始化内容分类器（如果需要）
    content_classifier = None
    if use_content or use_ai:
        try:
            content_classifier = ContentClassifier(use_ai=use_ai)
            mode = "AI视觉" if use_ai else "OCR文本"
            print(f"🔍 启用内容分类模式: {mode}\n")
        except Exception as e:
            print(f"⚠️ 内容分类器初始化失败: {e}")
            print("⚠️ 回退到文件名分类模式\n")
            content_classifier = None

    for pdf_file in pdf_files:
        filename = pdf_file.name

        if filename.startswith("output_"):
            continue

        # 使用内容分类或文件名分类
        if content_classifier:
            try:
                result = content_classifier.classify(str(pdf_file), filename)
                category = result["category"]
                confidence = result["confidence"]
                method = result["method"]

                # 如果内容分类器返回"其他"且未使用AI，尝试AI识别
                if category == "5_其他" and not use_ai:
                    print(f"  [5_其他] {filename}")
                    print(f"         方法: {method} | 置信度: {confidence:.2f}")
                    print(f"         → 启用AI视觉识别...")
                    try:
                        ai_classifier = ContentClassifier(use_ai=True)
                        ai_result = ai_classifier.classify(str(pdf_file), filename)
                        ai_category = ai_result["category"]
                        ai_confidence = ai_result["confidence"]

                        if ai_category != "5_其他":
                            category = ai_category
                            print(f"         ✓ AI识别: [{category}] (置信度: {ai_confidence:.2f})")
                        else:
                            print(f"         ⚠️ AI仍无法识别，保持为 [5_其他]")
                    except Exception as e:
                        print(f"         ⚠️ AI识别失败: {e}")
                else:
                    # 显示分类详情
                    print(f"  [{category}] {filename}")
                    print(f"         方法: {method} | 置信度: {confidence:.2f}")
            except RuntimeError as e:
                print(f"  ❌ AI服务异常: {e}")
                print(f"         → 回退到文件名分类")
                category = classify_file(filename)
            except Exception as e:
                print(f"  ⚠️ 内容分类失败: {e}，使用文件名分类")
                category = classify_file(filename)
        else:
            # 文件名分类
            category = classify_file(filename)

            # 如果分类为"其他"，启用逐级识别策略
            if category == "5_其他":
                print(f"  [5_其他] {filename}")
                print(f"         → 启用内容识别...")

                # 初始化内容分类器（如果尚未初始化）
                if not content_classifier:
                    try:
                        # 先尝试OCR，如果还是"其他"再尝试AI
                        content_classifier = ContentClassifier(use_ai=False)
                    except Exception as e:
                        print(f"         ⚠️ 内容分类器初始化失败: {e}")

                # 尝试OCR识别
                if content_classifier:
                    try:
                        result = content_classifier.classify(str(pdf_file), filename)
                        ocr_category = result["category"]
                        ocr_confidence = result["confidence"]
                        ocr_method = result["method"]

                        if ocr_category != "5_其他":
                            category = ocr_category
                            print(f"         ✓ OCR识别: [{category}] (置信度: {ocr_confidence:.2f})")
                        else:
                            # OCR仍然是"其他"，尝试AI识别
                            print(f"         → OCR无法识别，启用AI视觉...")
                            try:
                                ai_classifier = ContentClassifier(use_ai=True)
                                ai_result = ai_classifier.classify(str(pdf_file), filename)
                                ai_category = ai_result["category"]
                                ai_confidence = ai_result["confidence"]

                                if ai_category != "5_其他":
                                    category = ai_category
                                    print(f"         ✓ AI识别: [{category}] (置信度: {ai_confidence:.2f})")
                                else:
                                    print(f"         ⚠️ AI仍无法识别，保持为 [5_其他]")
                            except RuntimeError as e:
                                print(f"         ❌ AI服务异常: {e}")
                            except Exception as e:
                                print(f"         ⚠️ AI识别失败: {e}")
                    except Exception as e:
                        print(f"         ⚠️ OCR识别失败: {e}")

        new_filename = generate_new_filename(filename, category)
        
        # 备份
        if backup:
            backup_path = backup_dir / filename
            if not backup_path.exists():
                shutil.copy2(pdf_file, backup_path)
        
        # 复制到分类目录
        target_path = output_dir / category / new_filename
        if not target_path.exists():
            shutil.copy2(pdf_file, target_path)
        
        results[category].append({
            "original": filename,
            "new": new_filename,
            "target": str(target_path),
        })

        # 显示重命名信息（仅在未使用内容分类时显示）
        if not content_classifier:
            if filename != new_filename:
                print(f"  [{category}] {filename}")
                print(f"         → {new_filename}")
            else:
                print(f"  [{category}] {filename}")
    
    return results


def print_summary(results: Dict[str, List[dict]]):
    """打印分类汇总"""
    print("\n" + "=" * 50)
    print("📊 分类汇总")
    print("=" * 50)
    
    total = 0
    for category, files in results.items():
        count = len(files)
        if count > 0:
            print(f"  {category}: {count} 个文件")
            total += count
    
    print(f"\n  总计: {total} 个文件")
    print("=" * 50)


if __name__ == "__main__":
    import sys
    
    directory = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.cwd()
    
    print(f"🚀 开始分类发票")
    print(f"📁 目录: {directory}\n")
    
    results = classify_invoices(directory)
    print_summary(results)
    
    print("\n✅ 分类完成!")
