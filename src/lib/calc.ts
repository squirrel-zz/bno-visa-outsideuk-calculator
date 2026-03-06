import type { AbsenceSegment, BasicInfo, CalculationResult, ViolationPeriod } from '../types'
import { dayNumberToISO, isoToDayNumber, isISODateString, todayISO } from './date'

export type CalcInput = {
  basic: BasicInfo
  segments: AbsenceSegment[]
}

export type CalcWarning =
  | { code: 'missing_basic_dates'; message: string }
  | { code: 'invalid_segment'; message: string; segmentId: string }
  | { code: 'segment_return_before_leave'; message: string; segmentId: string }
  | { code: 'segment_overlap_or_duplicate'; message: string }

export type CalcOutput = {
  result: CalculationResult | null
  warnings: CalcWarning[]
}

function uniqSortedDayNumbers(values: number[]): number[] {
  const s = new Set<number>()
  for (const v of values) s.add(v)
  return Array.from(s).sort((a, b) => a - b)
}

function buildAbsentDaySet(segments: AbsenceSegment[]): { absent: Set<number>; warnings: CalcWarning[] } {
  const warnings: CalcWarning[] = []
  const absent = new Set<number>()

  for (const seg of segments) {
    const leave = seg.leaveDate
    const ret = seg.returnDate
    if (!leave || !ret) continue

    if (!isISODateString(leave) || !isISODateString(ret)) {
      warnings.push({ code: 'invalid_segment', message: '離境/返回日期格式不正確', segmentId: seg.id })
      continue
    }

    const leaveDn = isoToDayNumber(leave)
    const retDn = isoToDayNumber(ret)
    if (retDn <= leaveDn) {
      warnings.push({
        code: 'segment_return_before_leave',
        message: '返回日期必須晚於離開日期',
        segmentId: seg.id,
      })
      continue
    }

    // 常見「按日」計法：離境當日與返回當日通常不算「完整離境日」；
    // 這裡用 (leave+1) .. (return-1) 作為離境日集合。
    for (let dn = leaveDn + 1; dn <= retDn - 1; dn += 1) absent.add(dn)
  }

  return { absent, warnings }
}

function hasOverlaps(segments: AbsenceSegment[]): boolean {
  // Overlap check on the *absence days* range: (leave+1 .. return-1).
  const ranges: Array<{ start: number; end: number }> = []
  for (const seg of segments) {
    if (!seg.leaveDate || !seg.returnDate) continue
    if (!isISODateString(seg.leaveDate) || !isISODateString(seg.returnDate)) continue
    const leaveDn = isoToDayNumber(seg.leaveDate)
    const retDn = isoToDayNumber(seg.returnDate)
    const start = leaveDn + 1
    const end = retDn - 1
    if (end < start) continue
    ranges.push({ start, end })
  }
  ranges.sort((a, b) => a.start - b.start)
  for (let i = 1; i < ranges.length; i += 1) {
    const prev = ranges[i - 1]
    const cur = ranges[i]
    if (cur.start <= prev.end) return true
  }
  return false
}

export function calculate180(input: CalcInput): CalcOutput {
  const warnings: CalcWarning[] = []
  const basic = input.basic
  const segments = input.segments

  const visaGrantDate = basic.visaGrantDate
  const firstEntryDate = basic.firstEntryDate
  const applicationDate = basic.applicationDate || todayISO()

  if (!isISODateString(visaGrantDate) || !isISODateString(firstEntryDate)) {
    return {
      result: null,
      warnings: [{ code: 'missing_basic_dates', message: '請先輸入「簽證批出日期」及「首次入境日期」' }],
    }
  }

  if (!isISODateString(applicationDate)) {
    return {
      result: null,
      warnings: [{ code: 'missing_basic_dates', message: '申請日期格式不正確（應為 YYYY-MM-DD）' }],
    }
  }

  if (hasOverlaps(segments)) {
    warnings.push({ code: 'segment_overlap_or_duplicate', message: '偵測到行程可能重疊／重複，結果仍會以「不重複計日」方式計算。' })
  }

  const { absent, warnings: segWarnings } = buildAbsentDaySet(segments)
  warnings.push(...segWarnings)

  const visaGrantDn = isoToDayNumber(visaGrantDate)
  const firstEntryDn = isoToDayNumber(firstEntryDate)

  // Home Office（境外申請）：Valid From 至 首次入境前一日，一律視為人在英國境外。
  let visaToEntryAbsenceDays = 0
  if (visaGrantDn < firstEntryDn) {
    for (let dn = visaGrantDn; dn <= firstEntryDn - 1; dn += 1) {
      absent.add(dn)
    }
    visaToEntryAbsenceDays = firstEntryDn - visaGrantDn
  }

  const scanStartDn = Math.min(visaGrantDn, firstEntryDn)
  const scanEndDn = isoToDayNumber(applicationDate)

  // 安全計算全域最小/最大日期，避免對大量元素使用展開運算子造成 call stack 問題。
  let minDn = Math.min(scanStartDn, scanEndDn)
  let maxDn = Math.max(scanStartDn, scanEndDn)
  for (const dn of absent) {
    if (dn < minDn) minDn = dn
    if (dn > maxDn) maxDn = dn
  }

  const totalDays = maxDn - minDn + 1
  if (!Number.isFinite(totalDays) || totalDays <= 0) {
    return {
      result: {
        totalAbsenceDays: absent.size,
        visaToEntryAbsenceDays,
        rolling12MaxAbsenceDays: 0,
        rolling12MaxOnDate: null,
        exceeded180: false,
        violationPeriods: [],
        scanStartDate: dayNumberToISO(scanStartDn),
        scanEndDate: dayNumberToISO(scanEndDn),
      },
      warnings,
    }
  }

  // Build prefix sum array of absence flags.
  const prefix = new Int32Array(totalDays + 1)
  for (let i = 0; i < totalDays; i += 1) {
    const dn = minDn + i
    const flag = absent.has(dn) ? 1 : 0
    prefix[i + 1] = prefix[i] + flag
  }

  function windowSum(endDn: number): number {
    const startDn = endDn - 364
    const a = Math.max(startDn, minDn)
    const b = Math.min(endDn, maxDn)
    if (b < a) return 0
    const ai = a - minDn
    const bi = b - minDn
    return prefix[bi + 1] - prefix[ai]
  }

  let rollingMax = 0
  let rollingMaxOn: number | null = null
  const overDays: number[] = []

  for (let dn = scanStartDn; dn <= scanEndDn; dn += 1) {
    const s = windowSum(dn)
    if (s > rollingMax) {
      rollingMax = s
      rollingMaxOn = dn
    }
    if (s > 180) overDays.push(dn)
  }

  const periods: ViolationPeriod[] = []
  const over = uniqSortedDayNumbers(overDays)
  if (over.length > 0) {
    let curStart = over[0]
    let curEnd = over[0]
    let curPeak = windowSum(over[0])
    for (let i = 1; i < over.length; i += 1) {
      const dn = over[i]
      const v = windowSum(dn)
      if (dn === curEnd + 1) {
        curEnd = dn
        if (v > curPeak) curPeak = v
      } else {
        periods.push({
          startDate: dayNumberToISO(curStart),
          endDate: dayNumberToISO(curEnd),
          peakRollingDays: curPeak,
        })
        curStart = dn
        curEnd = dn
        curPeak = v
      }
    }
    periods.push({
      startDate: dayNumberToISO(curStart),
      endDate: dayNumberToISO(curEnd),
      peakRollingDays: curPeak,
    })
  }

  const result: CalculationResult = {
    totalAbsenceDays: absent.size,
    visaToEntryAbsenceDays,
    rolling12MaxAbsenceDays: rollingMax,
    rolling12MaxOnDate: rollingMaxOn === null ? null : dayNumberToISO(rollingMaxOn),
    exceeded180: over.length > 0,
    violationPeriods: periods,
    scanStartDate: dayNumberToISO(scanStartDn),
    scanEndDate: dayNumberToISO(scanEndDn),
  }

  return { result, warnings }
}

