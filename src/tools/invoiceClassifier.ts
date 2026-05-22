/**
 * 发票类型分类器 — 基于文件名模式判断发票类型
 */

export enum InvoiceType {
  RAILWAY_TICKET    = 'railway_ticket',
  FLIGHT_ITINERARY  = 'flight_itinerary',
  RIDE_ITINERARY    = 'ride_itinerary',
  RIDE_INVOICE      = 'ride_invoice',
  HOTEL_INVOICE     = 'hotel_invoice',
  OTHER_INVOICE     = 'other_invoice',
  UNKNOWN           = 'unknown',
}

export interface ClassificationResult {
  type: InvoiceType;
  category: '城际交通' | '市内交通' | '酒店住宿' | '其他';
  subCategory?: string;
}

const TYPE_CATEGORY_MAP: Record<InvoiceType, Pick<ClassificationResult, 'category' | 'subCategory'>> = {
  [InvoiceType.RAILWAY_TICKET]:   { category: '城际交通', subCategory: '火车' },
  [InvoiceType.FLIGHT_ITINERARY]: { category: '城际交通', subCategory: '飞机' },
  [InvoiceType.RIDE_ITINERARY]:   { category: '市内交通', subCategory: '网约车' },
  [InvoiceType.RIDE_INVOICE]:     { category: '市内交通', subCategory: '网约车' },
  [InvoiceType.HOTEL_INVOICE]:    { category: '酒店住宿' },
  [InvoiceType.OTHER_INVOICE]:    { category: '其他' },
  [InvoiceType.UNKNOWN]:          { category: '其他' },
};

const HOTEL_KEYWORDS = ['酒店', '宾馆', '住宿', '假日', '如家', '汉庭', '维也纳', '骊京', '舒捷', '公寓'];
const FLIGHT_KEYWORDS = ['航空', '机票', '航班', '民航'];

/**
 * 根据文件名判断发票类型
 */
export function classifyInvoiceType(filename: string): ClassificationResult {
  const name = filename.toLowerCase();
  const base = filename;

  // 1. 铁路电子客票
  if (base.includes('铁路电子客票') || base.includes('铁路客票')) {
    return { type: InvoiceType.RAILWAY_TICKET, ...TYPE_CATEGORY_MAP[InvoiceType.RAILWAY_TICKET] };
  }

  // 2. 航空行程单
  if (FLIGHT_KEYWORDS.some(kw => base.includes(kw)) && name.includes('行程单')) {
    return { type: InvoiceType.FLIGHT_ITINERARY, ...TYPE_CATEGORY_MAP[InvoiceType.FLIGHT_ITINERARY] };
  }

  // 3. 网约车行程单
  if (name.includes('行程单')) {
    return { type: InvoiceType.RIDE_ITINERARY, ...TYPE_CATEGORY_MAP[InvoiceType.RIDE_ITINERARY] };
  }

  // 4. 电子发票（dzfp_ 开头）
  if (base.startsWith('dzfp_')) {
    if (HOTEL_KEYWORDS.some(kw => base.includes(kw))) {
      return { type: InvoiceType.HOTEL_INVOICE, ...TYPE_CATEGORY_MAP[InvoiceType.HOTEL_INVOICE] };
    }
    return { type: InvoiceType.OTHER_INVOICE, ...TYPE_CATEGORY_MAP[InvoiceType.OTHER_INVOICE] };
  }

  // 5. YYMMDD_Amount_Vendor 格式
  if (/^\d{6}_[\d.]+_/.test(base)) {
    return { type: InvoiceType.RIDE_INVOICE, ...TYPE_CATEGORY_MAP[InvoiceType.RIDE_INVOICE] };
  }

  return { type: InvoiceType.UNKNOWN, ...TYPE_CATEGORY_MAP[InvoiceType.UNKNOWN] };
}
