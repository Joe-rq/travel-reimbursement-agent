import { describe, it, expect } from 'vitest'
import { classifyInvoiceType, InvoiceType } from './invoiceClassifier.js'

describe('classifyInvoiceType', () => {
  it('识别铁路电子客票', () => {
    const result = classifyInvoiceType('铁路电子客票_成都东_厦门北_20250325.pdf')
    expect(result.type).toBe(InvoiceType.RAILWAY_TICKET)
    expect(result.category).toBe('城际交通')
    expect(result.subCategory).toBe('火车')
  })

  it('识别铁路客票（简写）', () => {
    expect(classifyInvoiceType('铁路客票_测试.pdf').type).toBe(InvoiceType.RAILWAY_TICKET)
  })

  it('识别航空行程单', () => {
    const result = classifyInvoiceType('航空行程单_3U1234.pdf')
    expect(result.type).toBe(InvoiceType.FLIGHT_ITINERARY)
    expect(result.category).toBe('城际交通')
    expect(result.subCategory).toBe('飞机')
  })

  it('航空行程单需同时含航空关键词和行程单', () => {
    expect(classifyInvoiceType('行程单_网约车.pdf').type).toBe(InvoiceType.RIDE_ITINERARY)
    expect(classifyInvoiceType('机票行程单.pdf').type).toBe(InvoiceType.FLIGHT_ITINERARY)
  })

  it('识别网约车行程单', () => {
    const result = classifyInvoiceType('滴滴行程单_202503.pdf')
    expect(result.type).toBe(InvoiceType.RIDE_ITINERARY)
    expect(result.category).toBe('市内交通')
    expect(result.subCategory).toBe('网约车')
  })

  it('识别酒店发票（dzfp_ 开头含酒店关键词）', () => {
    const result = classifyInvoiceType('dzfp_酒店住宿_500.pdf')
    expect(result.type).toBe(InvoiceType.HOTEL_INVOICE)
    expect(result.category).toBe('酒店住宿')
  })

  it('dzfp_ 开头无酒店关键词归为其他发票', () => {
    const result = classifyInvoiceType('dzfp_餐饮_200.pdf')
    expect(result.type).toBe(InvoiceType.OTHER_INVOICE)
    expect(result.category).toBe('其他')
  })

  it('识别 YYMMDD_Amount_Vendor 格式为网约车发票', () => {
    const result = classifyInvoiceType('250325_35.6_滴滴出行.pdf')
    expect(result.type).toBe(InvoiceType.RIDE_INVOICE)
    expect(result.category).toBe('市内交通')
  })

  it('无法识别的文件名返回 UNKNOWN', () => {
    const result = classifyInvoiceType('random_file.pdf')
    expect(result.type).toBe(InvoiceType.UNKNOWN)
    expect(result.category).toBe('其他')
  })
})
