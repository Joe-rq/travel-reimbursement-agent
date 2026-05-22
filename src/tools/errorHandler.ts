export interface ToolError {
  file: string;
  errorType: 'rate_limit' | 'file_not_found' | 'parse_error' | 'api_error';
  retryable: boolean;
  message: string;
}

export function classifyError(file: string, error: any): ToolError {
  const msg = error?.message || String(error);
  if (/429|rate|Too Many/i.test(msg)) {
    return { file, errorType: 'rate_limit', retryable: true, message: msg };
  }
  if (/文件不存在|ENOENT/i.test(msg)) {
    return { file, errorType: 'file_not_found', retryable: false, message: msg };
  }
  if (/JSON|解析/i.test(msg)) {
    return { file, errorType: 'parse_error', retryable: false, message: msg };
  }
  return { file, errorType: 'api_error', retryable: false, message: msg };
}

export function summarizeErrors(errors: ToolError[], totalFiles: number, successCount: number): string {
  if (errors.length === 0) {
    return `✅ 发票明细解析完成！成功从 ${totalFiles} 个文件中提取出 ${successCount} 条行程明细记录。`;
  }

  const grouped = new Map<string, ToolError[]>();
  for (const e of errors) {
    const list = grouped.get(e.errorType) || [];
    list.push(e);
    grouped.set(e.errorType, list);
  }

  const adviceLines = [...grouped.entries()].map(([type, list]) => {
    const files = list.map(e => e.file).join(', ');
    switch (type) {
      case 'rate_limit':
        return `• rate_limit (${list.length}个，可重试): ${files}。等待30秒后调用 extractInvoices 仅传入上述文件重试；或直接用 ${successCount} 条成功记录继续 solveTimeline。`;
      case 'file_not_found':
        return `• file_not_found (${list.length}个): ${files}。请询问用户确认路径，或重新调用 scanInbox 获取最新文件列表。`;
      case 'parse_error':
        return `• parse_error (${list.length}个): ${files}。OCR解析异常，可请用户确认PDF质量。用成功记录继续 solveTimeline 即可。`;
      case 'api_error':
        return `• api_error (${list.length}个): ${files}。API服务异常，用 ${successCount} 条成功记录继续后续流程。`;
      default:
        return `• ${type} (${list.length}个): ${files}`;
    }
  }).join('\n');

  return `⚠️ 部分文件解析失败 (${errors.length}/${totalFiles})\n${adviceLines}\n已成功提取 ${successCount} 条记录。`;
}
