import { describe, it, expect } from 'vitest'
import { TimelineSolver } from './timelineSolver.js'
import type { TripRecord } from '../models/travel.js'

const solver = new TimelineSolver()

describe('standardizeCity', () => {
  it('去除市/区/县后缀', () => {
    expect(solver.standardizeCity('厦门市')).toBe('厦门')
    expect(solver.standardizeCity('成都')).toBe('成都')
  })

  it('机场名映射到所在城市', () => {
    expect(solver.standardizeCity('双流国际机场')).toBe('成都')
    expect(solver.standardizeCity('天府机场')).toBe('成都')
    expect(solver.standardizeCity('高崎机场')).toBe('厦门')
    expect(solver.standardizeCity('首都机场')).toBe('北京')
    expect(solver.standardizeCity('虹桥机场')).toBe('上海')
  })

  it('空字符串返回空', () => {
    expect(solver.standardizeCity('')).toBe('')
  })

  it('未知城市原样返回（去后缀）', () => {
    expect(solver.standardizeCity('广州市')).toBe('广州')
  })
})

describe('calibrateTimeline', () => {
  it('无口头时间时仅用票面时间', () => {
    const tickets: TripRecord[] = [
      { id: '1', date: '2025-03-25', time: '08:30', category: '城际交通', amount: 263, origin: '成都', destination: '厦门', rawFile: 't.pdf' },
    ]
    const { calibratedDepartures, calibratedArrivals } = solver.calibrateTimeline([], tickets)
    expect(calibratedDepartures.get('2025-03-25')).toBe('08:30')
  })

  it('口头时间作为默认值，票面时间覆盖校准', () => {
    const verbal = [{ date: '2025-03-25', city: '厦门', type: 'DEPARTURE' as const }]
    const tickets: TripRecord[] = [
      { id: '1', date: '2025-03-25', time: '07:15', category: '城际交通', amount: 263, origin: '成都', destination: '厦门', rawFile: 't.pdf' },
    ]
    const { calibratedDepartures } = solver.calibrateTimeline(verbal, tickets)
    expect(calibratedDepartures.get('2025-03-25')).toBe('07:15')
  })

  it('无城际交通票时不覆盖口头时间', () => {
    const verbal = [{ date: '2025-03-25', city: '厦门', type: 'DEPARTURE' as const }]
    const tickets: TripRecord[] = [
      { id: '1', date: '2025-03-25', time: '10:00', category: '市内交通', amount: 35, origin: '酒店', destination: '客户', rawFile: 'r.pdf' },
    ]
    const { calibratedDepartures } = solver.calibrateTimeline(verbal, tickets)
    expect(calibratedDepartures.get('2025-03-25')).toBe('09:00')
  })

  it('返回行程自动校准', () => {
    const verbal = [{ date: '2025-03-28', city: '成都', type: 'RETURN' as const }]
    const tickets: TripRecord[] = [
      { id: '1', date: '2025-03-28', time: '19:00', category: '城际交通', amount: 263, origin: '厦门', destination: '成都', rawFile: 't.pdf' },
    ]
    const { calibratedArrivals } = solver.calibrateTimeline(verbal, tickets)
    expect(calibratedArrivals.get('2025-03-28')).toBe('19:00')
  })
})

describe('solveDispatchChain', () => {
  it('单次派遣无连转时不生成虚拟行程', () => {
    const dispatches = [{
      dispatchId: '884803',
      startDate: '2025-03-25',
      endDate: '2025-03-28',
      targetCity: '厦门',
      records: [],
    }]
    const result = solver.solveDispatchChain(dispatches)
    expect(result.get('884803')?.virtualTrips).toHaveLength(0)
  })

  it('连续同日连转插入虚拟返回 + 虚拟出发', () => {
    const dispatches = [
      { dispatchId: 'A', startDate: '2025-03-25', endDate: '2025-03-27', targetCity: '厦门', records: [] },
      { dispatchId: 'B', startDate: '2025-03-27', endDate: '2025-03-30', targetCity: '深圳', records: [] },
    ]
    const result = solver.solveDispatchChain(dispatches)

    // A 项目应有虚拟返回成都
    const aTrips = result.get('A')?.virtualTrips
    expect(aTrips).toHaveLength(1)
    expect(aTrips![0].destination).toBe('成都')

    // B 项目应有虚拟从成都出发
    const bTrips = result.get('B')?.virtualTrips
    expect(bTrips).toHaveLength(1)
    expect(bTrips![0].origin).toBe('成都')
  })

  it('非连转日期不生成虚拟行程', () => {
    const dispatches = [
      { dispatchId: 'A', startDate: '2025-03-25', endDate: '2025-03-27', targetCity: '厦门', records: [] },
      { dispatchId: 'B', startDate: '2025-03-30', endDate: '2025-04-01', targetCity: '深圳', records: [] },
    ]
    const result = solver.solveDispatchChain(dispatches)
    expect(result.get('A')?.virtualTrips).toHaveLength(0)
    expect(result.get('B')?.virtualTrips).toHaveLength(0)
  })
})
