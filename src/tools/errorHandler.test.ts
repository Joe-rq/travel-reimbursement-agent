import { describe, it, expect } from 'vitest'
import { classifyError, summarizeErrors } from './errorHandler.js'

describe('classifyError', () => {
  it('识别 429 限流错误', () => {
    const result = classifyError('a.pdf', new Error('429 Too Many Requests'))
    expect(result.errorType).toBe('rate_limit')
    expect(result.retryable).toBe(true)
  })

  it('识别 rate 关键词', () => {
    expect(classifyError('b.pdf', new Error('rate limit exceeded')).errorType).toBe('rate_limit')
  })

  it('识别 ENOENT 文件不存在', () => {
    const result = classifyError('missing.pdf', new Error('ENOENT: no such file'))
    expect(result.errorType).toBe('file_not_found')
    expect(result.retryable).toBe(false)
  })

  it('识别 JSON 解析错误', () => {
    expect(classifyError('c.pdf', new Error('Unexpected token in JSON')).errorType).toBe('parse_error')
  })

  it('识别中文解析错误', () => {
    expect(classifyError('d.pdf', new Error('解析失败')).errorType).toBe('parse_error')
  })

  it('其他错误归类为 api_error', () => {
    const result = classifyError('e.pdf', new Error('网络超时'))
    expect(result.errorType).toBe('api_error')
    expect(result.retryable).toBe(false)
  })

  it('保留原始文件名和消息', () => {
    const result = classifyError('test.pdf', new Error('some error'))
    expect(result.file).toBe('test.pdf')
    expect(result.message).toBe('some error')
  })
})

describe('summarizeErrors', () => {
  it('无错误时返回成功消息', () => {
    const msg = summarizeErrors([], 5, 5)
    expect(msg).toContain('✅')
    expect(msg).toContain('5 个文件')
    expect(msg).toContain('5 条')
  })

  it('有错误时包含文件名和建议', () => {
    const errors = [
      { file: 'a.pdf', errorType: 'rate_limit' as const, retryable: true, message: '429' },
    ]
    const msg = summarizeErrors(errors, 3, 2)
    expect(msg).toContain('⚠️')
    expect(msg).toContain('a.pdf')
    expect(msg).toContain('重试')
    expect(msg).toContain('2 条')
  })

  it('按类型分组显示', () => {
    const errors = [
      { file: 'a.pdf', errorType: 'rate_limit' as const, retryable: true, message: '429' },
      { file: 'b.pdf', errorType: 'parse_error' as const, retryable: false, message: 'JSON error' },
    ]
    const msg = summarizeErrors(errors, 4, 2)
    expect(msg).toContain('rate_limit')
    expect(msg).toContain('parse_error')
  })
})
