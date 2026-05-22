interface TimelineData {
  uiCards?: Array<{
    departureTime: string
    originCity: string
    arrivalTime: string
    destinationCity: string
    vehicle: string
    vehicleNumber: string
    isTransfer: string
    amount: number
    remarks?: string
  }>
  virtualTrips?: Array<{
    origin: string
    destination: string
    departureTime: string
    arrivalTime: string
    isVirtual: boolean
    remarks: string
  }>
  globalRemarks?: string
}

interface Props {
  data: TimelineData
}

export function TimelineCard({ data }: Props) {
  const uiCards = data.uiCards || []

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--border-soft)] flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--fg)]">行程时间线</h3>
        <span className="text-xs text-[var(--muted)]">{uiCards.length} 段行程</span>
      </div>
      <div className="p-4">
        <div className="relative pl-6 space-y-4">
          {/* Timeline line */}
          <div className="absolute left-[11px] top-2 bottom-2 w-[2px] bg-[var(--border)]" />

          {uiCards.map((card, i) => (
            <TimelineItem
              key={i}
              index={i}
              origin={card.originCity}
              destination={card.destinationCity}
              departure={card.departureTime}
              arrival={card.arrivalTime}
              vehicle={card.vehicle}
              vehicleNumber={card.vehicleNumber}
              amount={card.amount}
              isTransfer={card.isTransfer === '是'}
              remarks={card.remarks}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function TimelineItem({
  index,
  origin,
  destination,
  departure,
  arrival,
  vehicle,
  vehicleNumber,
  amount,
  isTransfer,
  remarks,
}: {
  index: number
  origin: string
  destination: string
  departure: string
  arrival: string
  vehicle: string
  vehicleNumber: string
  amount: number
  isTransfer: boolean
  remarks?: string
}) {
  const vehicleIcons: Record<string, string> = {
    '火车': '🚄',
    '飞机': '✈️',
    '自驾': '🚗',
    '滴滴': '🚕',
    '地铁': '🚇',
  }

  const isVirtual = remarks?.includes('虚拟') || remarks?.includes('连转')

  return (
    <div className="relative">
      {/* Dot */}
      <div
        className={`absolute -left-6 top-1 w-5 h-5 rounded-full border-2 flex items-center justify-center text-[10px] ${
          isVirtual
            ? 'border-dashed border-[var(--warn)] bg-amber-50 text-[var(--warn)]'
            : 'border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)]'
        }`}
      >
        {isVirtual ? '∿' : index + 1}
      </div>

      <div
        className={`rounded-lg p-3 border ${
          isVirtual
            ? 'border-dashed border-[var(--warn)] bg-amber-50/50'
            : 'border-[var(--border-soft)] bg-[var(--bg)]'
        }`}
      >
        {/* Header */}
        <div className="flex items-center gap-2 mb-2">
          <span className="text-lg">{vehicleIcons[vehicle] || '🚗'}</span>
          <span className="text-sm font-medium text-[var(--fg)]">
            {origin} → {destination}
          </span>
          {isTransfer && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--warn)]/10 text-[var(--warn)]">
              换乘
            </span>
          )}
          {isVirtual && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--warn)]/10 text-[var(--warn)]">
              虚拟行程
            </span>
          )}
        </div>

        {/* Details */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <div className="text-[var(--muted)]">
            出发: <span className="text-[var(--fg-2)]">{formatTime(departure)}</span>
          </div>
          <div className="text-[var(--muted)]">
            到达: <span className="text-[var(--fg-2)]">{formatTime(arrival)}</span>
          </div>
          {vehicleNumber && vehicleNumber !== '无' && (
            <div className="text-[var(--muted)]">
              班次: <span className="text-[var(--fg-2)] font-mono">{vehicleNumber}</span>
            </div>
          )}
          <div className="text-[var(--muted)]">
            金额: <span className="text-[var(--fg-2)] font-medium">¥{amount}</span>
          </div>
        </div>

        {remarks && (
          <div className="mt-2 text-[11px] text-[var(--muted)] bg-[var(--surface)] px-2 py-1 rounded">
            {remarks}
          </div>
        )}
      </div>
    </div>
  )
}

function formatTime(time: string): string {
  if (!time) return '-'
  const match = time.match(/(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/)
  if (match) {
    return `${match[1]} ${match[2]}`
  }
  return time
}
