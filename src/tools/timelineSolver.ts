import { TripRecord, VirtualTrip, SystemUIInputCard } from '../models/travel.js';

export interface VerbalSchedule {
  date: string;       // YYYY-MM-DD
  city: string;       // e.g. "成都", "厦门"
  type: 'DEPARTURE' | 'RETURN';
}

export class TimelineSolver {
  /**
   * Standardize city names (e.g. "厦门市" -> "厦门", "双流国际机场" -> "成都")
   */
  standardizeCity(city: string): string {
    if (!city) return '';
    let clean = city.trim();
    clean = clean.replace(/(市|区|县|省)$/, '');
    if (clean.includes('厦门') || clean.includes('高崎')) return '厦门';
    if (clean.includes('成都') || clean.includes('天府') || clean.includes('双流')) return '成都';
    if (clean.includes('武汉') || clean.includes('天河')) return '武汉';
    if (clean.includes('深圳') || clean.includes('宝安')) return '深圳';
    if (clean.includes('北京') || clean.includes('大兴') || clean.includes('首都')) return '北京';
    if (clean.includes('上海') || clean.includes('虹桥') || clean.includes('浦东')) return '上海';
    return clean;
  }

  /**
   * Double-Calibrate: Combine user's verbal prompt with actual ticket times.
   * Modifies TripRecord lists or verbal nodes to have precise departure/arrival time.
   */
  calibrateTimeline(
    verbal: VerbalSchedule[],
    tickets: TripRecord[]
  ): { calibratedDepartures: Map<string, string>; calibratedArrivals: Map<string, string> } {
    const departures = new Map<string, string>(); // YYYY-MM-DD -> HH:MM
    const arrivals = new Map<string, string>();   // YYYY-MM-DD -> HH:MM

    // 1. Initialize with verbal dates (default to 09:00 for departure, 18:00 for return)
    for (const item of verbal) {
      if (item.type === 'DEPARTURE') {
        departures.set(item.date, '09:00');
      } else {
        arrivals.set(item.date, '18:00');
      }
    }

    // 2. Calibrate with actual tickets
    for (const ticket of tickets) {
      if (ticket.category !== '城际交通') continue;
      
      const ticketDate = ticket.date; // YYYY-MM-DD
      const ticketTime = ticket.time; // HH:MM
      
      const standardizedOrigin = this.standardizeCity(ticket.origin);
      const standardizedDest = this.standardizeCity(ticket.destination);

      // If this is a departure from home city (Chengdu)
      if (standardizedOrigin === '成都') {
        departures.set(ticketDate, ticketTime);
      }
      
      // If this is a return to home city (Chengdu)
      if (standardizedDest === '成都') {
        arrivals.set(ticketDate, ticketTime);
      }
    }

    return { calibratedDepartures: departures, calibratedArrivals: arrivals };
  }

  /**
   * Solve continuous multi-dispatch chain.
   * If Dispatch A ends on 3.27 in Xiamen, and Dispatch B starts on 3.27 in Xiamen,
   * we must insert virtual trips because the corporate system requires closed loops.
   */
  solveDispatchChain(
    dispatches: {
      dispatchId: string;
      startDate: string;
      endDate: string;
      targetCity: string;
      records: TripRecord[];
    }[]
  ): Map<string, { virtualTrips: VirtualTrip[]; remarks: string }> {
    const chainResults = new Map<string, { virtualTrips: VirtualTrip[]; remarks: string }>();
    
    // Sort dispatches by date
    const sorted = [...dispatches].sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());

    for (let i = 0; i < sorted.length; i++) {
      const current = sorted[i];
      const virtualTrips: VirtualTrip[] = [];
      let remarks = `${current.dispatchId}项目出差`;

      // Check if there is a next dispatch in the chain
      if (i < sorted.length - 1) {
        const next = sorted[i + 1];
        
        // If current ends and next starts on the same day or consecutive day, and target cities are consecutive
        if (current.endDate === next.startDate && current.targetCity !== '成都') {
          // Dispatch A needs a virtual return to Chengdu
          // Date is current.endDate. Time is ticket arrival time + 2 hours (e.g. 20:00)
          const baseReturnDate = current.endDate;
          const virtualTime = "20:00"; // default virtual time
          
          virtualTrips.push({
            origin: current.targetCity,
            destination: '成都',
            departureTime: `${baseReturnDate} ${virtualTime}`,
            arrivalTime: `${baseReturnDate} ${virtualTime}`,
            isVirtual: true,
            remarks: '未返回工作地直接连转，本行为虚拟行程，金额0，数量0'
          });
          
          remarks += `，后直接连转至项目${next.dispatchId}`;
        }
      }

      // Check if there was a previous dispatch in the chain (meaning we start with a virtual departure)
      if (i > 0) {
        const prev = sorted[i - 1];
        if (prev.endDate === current.startDate && current.targetCity !== '成都') {
          // Dispatch B needs a virtual departure from Chengdu
          // Date is current.startDate. Time is 2 hours before the first ticket, or 08:00
          const baseStartDate = current.startDate;
          const virtualTime = "06:00"; // default virtual time
          
          virtualTrips.push({
            origin: '成都',
            destination: current.targetCity,
            departureTime: `${baseStartDate} ${virtualTime}`,
            arrivalTime: `${baseStartDate} ${virtualTime}`,
            isVirtual: true,
            remarks: '未返回工作地直接连转，本行为虚拟行程，金额0，数量0'
          });
          
          remarks += `，由项目${prev.dispatchId}连转而来`;
        }
      }

      chainResults.set(current.dispatchId, { virtualTrips, remarks });
    }

    return chainResults;
  }

  /**
   * Maps trip records and virtual trips to the final Screenshot 1 UI cards
   */
  generateUICards(
    dispatchId: string,
    records: TripRecord[],
    virtualTrips: VirtualTrip[],
    globalRemarks: string,
    userName: string = '用户'
  ): SystemUIInputCard[] {
    const cards: SystemUIInputCard[] = [];

    // 1. Process virtual trips (they go at the very start or very end depending on destination)
    // If virtual trip goes TO targetCity, it's a departure virtual trip, goes first.
    const startVirtuals = virtualTrips.filter(v => v.destination !== '成都');
    const endVirtuals = virtualTrips.filter(v => v.destination === '成都');

    for (const v of startVirtuals) {
      cards.push({
        dispatchId,
        name: userName,
        dispatchType: '售后或集中派遣单',
        departureTime: v.departureTime,
        originCity: v.origin,
        arrivalTime: v.arrivalTime,
        destinationCity: v.destination,
        isTransfer: '否',
        vehicle: '火车',
        vehicleNumber: '无',
        documentCount: 0,
        amount: 0,
        remarks: v.remarks
      });
    }

    // 2. Process actual train/flight records
    const travelRecords = records.filter(r => r.category === '城际交通');
    // Sort chronologically
    travelRecords.sort((a, b) => new Date(`${a.date} ${a.time || '00:00'}`).getTime() - new Date(`${b.date} ${b.time || '00:00'}`).getTime());

    for (let idx = 0; idx < travelRecords.length; idx++) {
      const rec = travelRecords[idx];
      
      // Determine transfer: if dest city is NOT home (Chengdu) and NOT target project city, and there is a next step
      const isTransfer = (this.standardizeCity(rec.destination) !== '成都' && idx < travelRecords.length - 1) ? '是' : '否';

      cards.push({
        dispatchId,
        name: userName,
        dispatchType: '售后或集中派遣单',
        departureTime: `${rec.date} ${rec.time || '09:00'}`,
        originCity: this.standardizeCity(rec.origin),
        arrivalTime: `${rec.date} ${rec.time || '18:00'}`, // fallback matching departure
        destinationCity: this.standardizeCity(rec.destination),
        isTransfer,
        vehicle: rec.subCategory === '飞机' ? '飞机' : '火车',
        vehicleNumber: rec.vehicleNumber || '无',
        documentCount: 1,
        amount: rec.amount,
        remarks: `${dispatchId}项目出差，${this.standardizeCity(rec.origin)}至${this.standardizeCity(rec.destination)}`
      });
    }

    // 3. Process end virtual trips
    for (const v of endVirtuals) {
      cards.push({
        dispatchId,
        name: userName,
        dispatchType: '售后或集中派遣单',
        departureTime: v.departureTime,
        originCity: v.origin,
        arrivalTime: v.arrivalTime,
        destinationCity: v.destination,
        isTransfer: '否',
        vehicle: '火车',
        vehicleNumber: '无',
        documentCount: 0,
        amount: 0,
        remarks: v.remarks
      });
    }

    return cards;
  }
}
