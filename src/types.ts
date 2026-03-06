export type CheckMode = 'visa' | 'ilr' | 'citizenship'

export type BasicInfo = {
  visaGrantDate: string
  firstEntryDate: string
  checkMode: CheckMode
  applicationDate: string
}

export type AbsenceSegment = {
  id: string
  leaveDate: string
  returnDate: string
}

export type ViolationPeriod = {
  startDate: string
  endDate: string
  peakRollingDays: number
}

export type CalculationResult = {
  totalAbsenceDays: number
  visaToEntryAbsenceDays: number
  rolling12MaxAbsenceDays: number
  rolling12MaxOnDate: string | null
  exceeded180: boolean
  violationPeriods: ViolationPeriod[]
  scanStartDate: string
  scanEndDate: string
}

