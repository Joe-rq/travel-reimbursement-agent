/**
 * OCR Prompt 注册表 — 按发票类型提供不同的提取指令
 */

import { InvoiceType } from './invoiceClassifier.js';

const SYSTEM_PROMPT = `你是一个专业的发票数据提取引擎。你必须严格按照要求返回 JSON 数组，不要添加任何解释性文字。
日期格式: YYYY-MM-DD，时间格式: HH:MM，城市名不带"市"后缀。
如果某个字段无法从图片中识别，设为 null。`;

const railwayTicketPrompt = `请分析这张铁路电子客票图片，提取以下信息并返回 JSON 数组：

提取字段：
- date: 乘车日期 (YYYY-MM-DD)
- time: 出发时间 (HH:MM)
- amount: 票价（数字，不含货币符号）
- origin: 出发站所在城市（如"成都"，不是"成都东站"）
- destination: 到达站所在城市（如"武汉"，不是"汉口站"）
- vehicleNumber: 车次号（如 G1234）
- subCategory: 固定值 "火车"
- category: 固定值 "城际交通"
- seatClass: 座位等级（如"二等座"、"一等座"、"商务座"）

返回格式：
[{"date":"2026-04-01","time":"07:30","amount":365.00,"origin":"成都","destination":"武汉","vehicleNumber":"G1234","category":"城际交通","subCategory":"火车","seatClass":"二等座"}]

只返回 JSON 数组。`;

const flightItineraryPrompt = `请分析这张航空行程单/机票图片，提取以下信息并返回 JSON 数组：

提取字段：
- date: 出发日期 (YYYY-MM-DD)
- time: 出发时间 (HH:MM)
- amount: 票价（数字）
- origin: 出发城市
- destination: 到达城市
- vehicleNumber: 航班号（如 CA1234）
- category: 固定值 "城际交通"
- subCategory: 固定值 "飞机"
- cabinClass: 舱位等级（如"经济舱"、"公务舱"）

返回格式：
[{"date":"2026-03-15","time":"08:00","amount":780.00,"origin":"成都","destination":"厦门","vehicleNumber":"CA4567","category":"城际交通","subCategory":"飞机","cabinClass":"经济舱"}]

只返回 JSON 数组。`;

const rideItineraryPrompt = `请分析这张网约车行程单图片，提取所有行程记录。

要求：
1. 识别所有行程记录行（包含日期、时间、起点、终点、里程、金额）
2. 起点和终点是两个独立列，请分别完整提取
3. 如果有多条行程记录，全部提取

提取字段（每条记录）：
- date: 乘车日期 (YYYY-MM-DD)
- time: 上车时间 (HH:MM)
- origin: 起点地址
- destination: 终点地址
- amount: 费用金额（数字）
- distanceKm: 里程（公里，浮点数）
- category: 固定值 "市内交通"
- subCategory: 固定值 "网约车"

返回格式：
[{"date":"2026-05-20","time":"09:30","origin":"某某路","destination":"某某大厦","amount":19.97,"distanceKm":5.9,"category":"市内交通","subCategory":"网约车"}]

只返回 JSON 数组。`;

const rideInvoicePrompt = `请分析这张网约车电子发票图片。这是一张发票（非行程单），只有金额和日期信息。

提取字段：
- date: 开票日期 (YYYY-MM-DD)
- amount: 金额（数字）
- vendor: 服务商名称
- category: 固定值 "市内交通"
- subCategory: 固定值 "网约车"

返回格式：
[{"date":"2026-05-20","amount":19.97,"vendor":"厦门任我行网络科技有限公司","category":"市内交通","subCategory":"网约车"}]

只返回 JSON 数组。`;

const hotelInvoicePrompt = `请分析这张酒店住宿电子发票图片。

提取字段：
- date: 开票日期 (YYYY-MM-DD)
- amount: 金额（数字）
- vendor: 酒店名称
- checkInDate: 入住日期 (YYYY-MM-DD，如可见)
- checkOutDate: 退房日期 (YYYY-MM-DD，如可见)
- origin: 酒店所在城市（如可识别）
- category: 固定值 "酒店住宿"

返回格式：
[{"date":"2026-04-01","amount":450.00,"vendor":"武汉舒捷酒店管理有限公司","checkInDate":"2026-03-28","checkOutDate":"2026-04-01","origin":"武汉","category":"酒店住宿"}]

只返回 JSON 数组。`;

const otherInvoicePrompt = `请分析这张电子发票图片，提取关键财务信息。

提取字段：
- date: 开票日期 (YYYY-MM-DD)
- amount: 金额（数字）
- vendor: 开票方名称
- description: 发票内容/摘要
- category: 固定值 "其他"

返回格式：
[{"date":"2026-04-16","amount":1200.00,"vendor":"东华医为科技有限公司","description":"技术服务费","category":"其他"}]

只返回 JSON 数组。`;

const unknownPrompt = `请分析这张图片，首先判断它属于哪种类型的发票/票据，然后提取所有可识别的财务信息。

可能的类型：铁路客票、航空行程单、网约车行程单、网约车发票、酒店发票、其他电子发票。

返回格式（JSON 数组，包含所有能识别的字段）：
[{"date":"YYYY-MM-DD","time":"HH:MM","amount":0,"origin":"","destination":"","category":"城际交通|市内交通|酒店住宿|其他","subCategory":"火车|飞机|网约车|...","vehicleNumber":"","vendor":"","description":""}]

只返回 JSON 数组。`;

const PROMPT_MAP = new Map<InvoiceType, string>([
  [InvoiceType.RAILWAY_TICKET, railwayTicketPrompt],
  [InvoiceType.FLIGHT_ITINERARY, flightItineraryPrompt],
  [InvoiceType.RIDE_ITINERARY, rideItineraryPrompt],
  [InvoiceType.RIDE_INVOICE, rideInvoicePrompt],
  [InvoiceType.HOTEL_INVOICE, hotelInvoicePrompt],
  [InvoiceType.OTHER_INVOICE, otherInvoicePrompt],
  [InvoiceType.UNKNOWN, unknownPrompt],
]);

export function getPrompt(type: InvoiceType): string {
  return PROMPT_MAP.get(type) || unknownPrompt;
}

export function getSystemPrompt(): string {
  return SYSTEM_PROMPT;
}
