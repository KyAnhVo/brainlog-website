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

// `label` is what people see; `factor` is how many kg or cm one unit is.
const WEIGHT_UNITS = {
  kg: { label: 'kg', factor: 1 },
  mt: { label: 'M/T', factor: 1000 },
} as const
type WeightUnit = keyof typeof WEIGHT_UNITS

const LENGTH_UNITS = {
  cm: { label: 'cm', factor: 1 },
  m: { label: 'm', factor: 100 },
} as const
type LengthUnit = keyof typeof LENGTH_UNITS

// Unit conversion leaves float noise such as 1.1 * 100 = 110.00000000000001.
function roundNoise(n: number): number {
  return Number(n.toPrecision(12))
}

type TrackingBase = {
  trackingNumber: string,
  cont?: string,
  seal?: string,
  pol: string,
  pod: string,
  physicalDetails?: {
    // At least one is present. Values are in kg and cm; `unit` is the unit to show them in.
    pcsCount?: number,
    weight?: { kg: number, unit: WeightUnit },
    volumeCbm?: number,
    dimensions?: {
      lengthCm: number,
      widthCm: number,
      heightCm: number,
      unit: LengthUnit,
    },
  },
}

function formatPhysicalDetails(p: NonNullable<TrackingBase['physicalDetails']>): string {
  const parts: string[] = []
  if (p.pcsCount != null) parts.push(`${p.pcsCount} pcs`)
  if (p.weight) {
    const { label, factor } = WEIGHT_UNITS[p.weight.unit]
    parts.push(`${roundNoise(p.weight.kg / factor)} ${label}`)
  }
  if (p.volumeCbm != null) parts.push(`${p.volumeCbm} CBM`)
  if (p.dimensions) {
    const { lengthCm, widthCm, heightCm, unit } = p.dimensions
    const { label, factor } = LENGTH_UNITS[unit]
    parts.push(`${[lengthCm, widthCm, heightCm].map((cm) => roundNoise(cm / factor)).join(' × ')} ${label}`)
  }
  return parts.join(', ')
}

// GET /api/tracking/:trackingNumber
type TrackingResponse = {
  details: TrackingBase,
  statuses: StatusCustomer[],  // ordered by occurringTime, oldest first
}

export { PORT_LABELS, formatPhysicalDetails, statusLabel }
export type { GoodStatusName, StatusCustomer, TrackingBase, TrackingResponse }
