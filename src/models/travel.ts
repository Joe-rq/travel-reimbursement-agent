export interface TripRecord {
  id: string;
  date: string;       // YYYY-MM-DD
  time: string;       // HH:MM
  category: '城际交通' | '市内交通' | '酒店住宿' | '封面' | '其他';
  subCategory?: string;// '火车' | '飞机' | '自驾' | '滴滴' | '吉利' | '地铁' 等
  amount: number;     // 票面金额
  origin: string;     // 出发地/起点
  destination: string;// 到达地/终点
  vehicleNumber?: string; // 航班号/车次号
  durationMinutes?: number;
  distanceKm?: number;
  invoiceNumber?: string;
  rawFile: string;    // 文件相对路径/绝对路径
}

export interface DispatchContext {
  dispatchId: string; // 派遣单号 (如 884803)
  startDate: string;  // YYYY-MM-DD
  endDate: string;    // YYYY-MM-DD
  targetCity: string; // 派遣地城市
  tripRecords: TripRecord[];
  isClosedLoop: boolean;
}

export interface VirtualTrip {
  origin: string;
  destination: string;
  departureTime: string; // YYYY-MM-DD HH:MM (微调后)
  arrivalTime: string;   // YYYY-MM-DD HH:MM (微调后)
  isVirtual: boolean;
  remarks: string;
}

export interface SystemUIInputCard {
  dispatchId: string;
  name: string;        // 报销人姓名
  dispatchType: string;// 售后或集中派遣单
  departureTime: string;
  originCity: string;
  arrivalTime: string;
  destinationCity: string;
  isTransfer: '是' | '否';
  vehicle: string;     // '火车' | '飞机' | '自驾'
  vehicleNumber: string; // 车次/航班号/无
  documentCount: number; // 1
  amount: number;
  remarks: string;
}

export interface ReimbursementSummary {
  dispatchId: string;
  accommodationAmount: number;
  accommodationCount: number;
  taxiAmount: number;
  taxiCount: number;
  allowanceDays: number;
  allowanceAmount: number;
  otherAmount: number;
  otherCount: number;
  virtualTrips: VirtualTrip[];
  uiCards: SystemUIInputCard[];
}
