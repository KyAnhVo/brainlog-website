import type { Time } from '@/lib/time'

const GOOD_STATUS_NAMES = [
  'Tracking created', 'Ex-work', 'Customs clearance at POL', 'Arrived at POL',
  'Left POL', 'Arrived at POT', 'Left POT', 'Arrived at POD', 'Left POD',
  'Customs clearance at POD', 'Inland trucking to Place of Delivery',
  'Arrived at Place of Delivery', 'Finished',
] as const

type GoodStatusName = typeof GOOD_STATUS_NAMES[number]

type GoodStatus = {
  statusType: 'good',
  status: GoodStatusName,
  warnings: string[],  // empty array when none, never omitted
}

type BadStatus = {
  statusType: 'bad',
  status: string,  // nonempty
}

const PORT_LABELS = {
  POL: 'Port of Loading (POL)',
  POT: 'Port of Transit (POT)',
  POD: 'Port of Discharge (POD)',
} as const

// Display only: the API always uses the short names.
function goodStatusLabel(name: GoodStatusName): string {
  return name.replace(/\b(?:POL|POT|POD)\b/g, (port) => PORT_LABELS[port as keyof typeof PORT_LABELS])
}

// Bad statuses are free text, shown exactly as typed.
function statusLabel(status: GoodStatus | BadStatus): string {
  return status.statusType === 'good' ? goodStatusLabel(status.status) : status.status
}

type StatusCustomer = (GoodStatus | BadStatus) & {
  id: string,
  occurringTime: Time,
  location: string,
}

type TrackingBase = {
  trackingNumber: string,
  cont?: string,
  seal?: string,
  pol: string,
  pod: string,
  physicalDetails?: {
    pcsCount?: number,
    weightKg: number,
    dimensions: {
      lengthCm: number,
      widthCm: number,
      heightCm: number,
    },
  },
}

// GET /api/tracking/:trackingNumber
type TrackingResponse = {
  details: TrackingBase,
  statuses: StatusCustomer[],  // ordered by occurringTime, oldest first
}

export { PORT_LABELS, statusLabel }
export type { GoodStatusName, StatusCustomer, TrackingBase, TrackingResponse }
