import {
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import type { AbsenceSegment, BasicInfo, CheckMode } from './types'
import { calculate180 } from './lib/calc'
import { clampISO, isoToDayNumber, isISODateString, todayISO } from './lib/date'

type Step = 1 | 2 | 3

const MODE_LABEL: Record<CheckMode, string> = {
  visa: '簽證（任何 12 個月 ≤ 180 日）',
  ilr: 'ILR（永居，任何 12 個月 ≤ 180 日）',
  citizenship: '入籍（本工具先聚焦 180 日 rolling 12 個月）',
}

function newSegment(): AbsenceSegment {
  return {
    id: crypto.randomUUID(),
    leaveDate: '',
    returnDate: '',
  }
}

function cx(...parts: Array<string | false | undefined | null>) {
  return parts.filter(Boolean).join(' ')
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <div className="text-sm font-semibold text-slate-800">{label}</div>
        {hint ? <div className="text-xs text-slate-500">{hint}</div> : null}
      </div>
      {children}
    </label>
  )
}

function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cx(
        'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm outline-none',
        'focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15',
        props.className,
      )}
    />
  )
}

function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cx(
        'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm outline-none',
        'focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15',
        props.className,
      )}
    />
  )
}

function Button({
  variant = 'primary',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' }) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex items-center justify-center rounded-xl px-4 py-3 text-sm font-semibold shadow-sm transition',
        'disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary' && 'bg-indigo-600 text-white hover:bg-indigo-700',
        variant === 'ghost' &&
          'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50',
        variant === 'danger' && 'bg-rose-600 text-white hover:bg-rose-700',
        props.className,
      )}
    />
  )
}

function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">{children}</div>
}

function Stepper({ step }: { step: Step }) {
  const items: Array<{ n: Step; title: string }> = [
    { n: 1, title: '基本資料' },
    { n: 2, title: '輸入行程' },
    { n: 3, title: '結果' },
  ]
  return (
    <div className="flex items-center gap-3">
      {items.map((it, idx) => (
        <div key={it.n} className="flex items-center gap-3">
          <div
            className={cx(
              'flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold',
              it.n === step
                ? 'bg-indigo-600 text-white'
                : it.n < step
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-700',
            )}
          >
            {it.n}
          </div>
          <div className={cx('text-sm font-semibold', it.n === step ? 'text-slate-900' : 'text-slate-600')}>
            {it.title}
          </div>
          {idx !== items.length - 1 ? <div className="h-px w-6 bg-slate-200" /> : null}
        </div>
      ))}
    </div>
  )
}

function segmentAbsenceDays(seg: AbsenceSegment): number {
  if (!seg.leaveDate || !seg.returnDate) return 0
  if (!isISODateString(seg.leaveDate) || !isISODateString(seg.returnDate)) return 0
  try {
    const leaveDn = isoToDayNumber(seg.leaveDate)
    const retDn = isoToDayNumber(seg.returnDate)
    // (leave+1) .. (return-1)
    const days = retDn - leaveDn - 1
    return days > 0 ? days : 0
  } catch {
    return 0
  }
}

export default function App() {
  const today = todayISO()

  const [step, setStep] = useState<Step>(1)
  const [basic, setBasic] = useState<BasicInfo>({
    visaGrantDate: today,
    firstEntryDate: today,
    checkMode: 'visa',
    applicationDate: today,
  })
  const [segments, setSegments] = useState<AbsenceSegment[]>([])

  const { output, normalizedSegments } = useMemo(() => {
    // Normalize: if user swaps leave/return accidentally, keep original but also show calc based on corrected range?
    // Here we only normalize for calculation preview (swap if needed).
    const norm = segments.map((s) => {
      if (!s.leaveDate || !s.returnDate) return s
      try {
        const { min, max } = clampISO(s.leaveDate, s.returnDate)
        return { ...s, leaveDate: min, returnDate: max }
      } catch {
        return s
      }
    })
    return { output: calculate180({ basic, segments: norm }), normalizedSegments: norm }
  }, [basic, segments])

  return (
    <div className="min-h-dvh">
      <div className="mx-auto max-w-xl px-4 pb-10 pt-6">
        <div className="mb-5">
          <div className="text-sm font-semibold text-indigo-700">BNO Visa</div>
          <div className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            180 日離境計算機
          </div>
          <div className="mt-2 text-sm leading-6 text-slate-600">
            以「Rolling 12 個月（365 日視窗）」逐日掃描，找出最高離境日數與超標期間。繁體中文、手機友好。
          </div>
        </div>

        <div className="mb-5">
          <Stepper step={step} />
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <Card>
              <div className="space-y-4">
                <Field label="簽證批出日期">
                  <Input
                    type="date"
                    value={basic.visaGrantDate}
                    onChange={(e) => setBasic((b) => ({ ...b, visaGrantDate: e.target.value }))}
                  />
                </Field>
                <Field label="首次入境英國日期" hint="用於決定掃描的起點">
                  <Input
                    type="date"
                    value={basic.firstEntryDate}
                    onChange={(e) => setBasic((b) => ({ ...b, firstEntryDate: e.target.value }))}
                  />
                </Field>
                <Field label="檢查模式" hint="目前計算邏輯以 180 日 rolling 12 個月為主">
                  <Select
                    value={basic.checkMode}
                    onChange={(e) => setBasic((b) => ({ ...b, checkMode: e.target.value as CheckMode }))}
                  >
                    <option value="visa">{MODE_LABEL.visa}</option>
                    <option value="ilr">{MODE_LABEL.ilr}</option>
                    <option value="citizenship">{MODE_LABEL.citizenship}</option>
                  </Select>
                </Field>
                <Field label="申請日期" hint="空白會以今天計算">
                  <Input
                    type="date"
                    value={basic.applicationDate}
                    onChange={(e) => setBasic((b) => ({ ...b, applicationDate: e.target.value }))}
                  />
                </Field>
              </div>
            </Card>

            <div className="flex gap-3">
              <Button
                className="w-full"
                onClick={() => {
                  setStep(2)
                }}
              >
                下一步：輸入行程
              </Button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <Card>
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <div className="text-base font-extrabold text-slate-900">多段離境記錄</div>
                  <div className="mt-1 text-sm leading-6 text-slate-600">
                    每段輸入「離開日期」及「返回日期」。本工具以<strong>完整離境日</strong>計算：(
                    leave+1) 到 (return-1)。
                  </div>
                </div>
                <Button
                  variant="ghost"
                  onClick={() => setSegments((s) => [...s, newSegment()])}
                >
                  + 新增
                </Button>
              </div>

              <div className="space-y-3">
                {segments.map((seg, idx) => (
                  <div
                    key={seg.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <div className="text-sm font-bold text-slate-800">第 {idx + 1} 段</div>
                      <Button
                        variant="danger"
                        className="px-3 py-2"
                        onClick={() =>
                          setSegments((s) => s.filter((x) => x.id !== seg.id))
                        }
                      >
                        刪除
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="離開日期">
                        <Input
                          type="date"
                          value={seg.leaveDate}
                          onChange={(e) =>
                            setSegments((s) =>
                              s.map((x) => (x.id === seg.id ? { ...x, leaveDate: e.target.value } : x)),
                            )
                          }
                        />
                      </Field>
                      <Field label="返回日期">
                        <Input
                          type="date"
                          min={seg.leaveDate || undefined}
                          value={seg.returnDate}
                          onChange={(e) =>
                            setSegments((s) =>
                              s.map((x) => (x.id === seg.id ? { ...x, returnDate: e.target.value } : x)),
                            )
                          }
                        />
                      </Field>
                    </div>
                    {seg.leaveDate &&
                    seg.returnDate &&
                    seg.returnDate <= seg.leaveDate ? (
                      <div className="mt-2 text-xs font-semibold text-rose-600">
                        返回日期必須晚於離開日期。
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>

            <div className="flex gap-3">
              <Button variant="ghost" className="w-1/2" onClick={() => setStep(1)}>
                上一步
              </Button>
              <Button
                className="w-1/2"
                onClick={() => {
                  // Keep user inputs; just advance.
                  setStep(3)
                }}
              >
                計算結果
              </Button>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <Card>
              <div className="mb-3">
                <div className="text-base font-extrabold text-slate-900">計算結果</div>
                <div className="mt-1 text-sm leading-6 text-slate-600">
                  掃描期間：{output.result ? `${output.result.scanStartDate} → ${output.result.scanEndDate}` : '—'}
                </div>
              </div>

              {output.warnings.length ? (
                <div className="mb-4 space-y-2">
                  {output.warnings.map((w, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
                    >
                      {w.message}
                    </div>
                  ))}
                </div>
              ) : null}

              {output.result ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="text-sm font-semibold text-slate-700">總離境日數</div>
                    <div className="mt-2 text-3xl font-extrabold text-slate-900">
                      {output.result.totalAbsenceDays}
                    </div>
                    <div className="mt-1 text-sm text-slate-600">（包含簽證批出至首次入境期間）</div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="text-sm font-semibold text-slate-700">
                      簽證批出至首次入境日數
                    </div>
                    <div className="mt-2 text-3xl font-extrabold text-slate-900">
                      {output.result.visaToEntryAbsenceDays}
                    </div>
                    <div className="mt-1 text-sm text-slate-600">
                      已視為身處英國境外並計入總離境日。
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="text-sm font-semibold text-slate-700">
                      Rolling 12 個月最高離境日數
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-3">
                      <div className="text-3xl font-extrabold text-slate-900">
                        {output.result.rolling12MaxAbsenceDays}
                      </div>
                      <div className="text-xs text-slate-500">
                        {output.result.rolling12MaxOnDate ? `出現於 ${output.result.rolling12MaxOnDate}` : ''}
                      </div>
                    </div>

                    <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cx(
                          'h-full rounded-full',
                          output.result.rolling12MaxAbsenceDays > 180
                            ? 'bg-rose-600'
                            : output.result.rolling12MaxAbsenceDays >= 150
                              ? 'bg-amber-500'
                              : 'bg-emerald-600',
                        )}
                        style={{
                          width: `${Math.min(100, (output.result.rolling12MaxAbsenceDays / 180) * 100)}%`,
                        }}
                      />
                    </div>

                    <div className="mt-2 text-sm text-slate-700">
                      狀態：
                      <span
                        className={cx(
                          'ml-2 font-bold',
                          output.result.exceeded180 ? 'text-rose-700' : 'text-emerald-700',
                        )}
                      >
                        {output.result.exceeded180 ? '超過 180 日' : '未超過 180 日'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  請返回第 1 步補齊基本日期（簽證批出日期、首次入境日期）。
                </div>
              )}

              {output.result && output.result.violationPeriods.length ? (
                <div className="mt-4">
                  <div className="text-sm font-extrabold text-slate-900">具體超標期間（rolling &gt; 180）</div>
                  <div className="mt-2 space-y-2">
                    {output.result.violationPeriods.map((p, i) => (
                      <div
                        key={i}
                        className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-sm font-bold text-rose-900">
                            {p.startDate} → {p.endDate}
                          </div>
                          <div className="text-xs font-semibold text-rose-900">
                            峰值 {p.peakRollingDays} 日
                          </div>
                        </div>
                        <div className="mt-1 text-xs text-rose-900/80">提示：這是以每日 365 日視窗逐日掃描後，rolling 超標的連續日期區間。</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {output.result ? (
                <div className="mt-4">
                  <div className="text-sm font-extrabold text-slate-900">
                    每段旅程離境日數（不含簽證批出至首次入境那段）
                  </div>
                  <div className="mt-2 space-y-2">
                    {normalizedSegments.map((seg, idx) => {
                      const days = segmentAbsenceDays(seg)
                      if (!seg.leaveDate || !seg.returnDate) {
                        return (
                          <div
                            key={seg.id}
                            className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600"
                          >
                            第 {idx + 1} 段：日期未填寫完整
                          </div>
                        )
                      }
                      return (
                        <div
                          key={seg.id}
                          className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <div className="font-semibold">
                              第 {idx + 1} 段：{seg.leaveDate} → {seg.returnDate}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              以完整離境日計算（leave+1 至 return-1）
                            </div>
                          </div>
                          <div className="mt-1 text-sm font-extrabold text-slate-900 sm:mt-0">
                            {days} 日
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : null}

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Button variant="ghost" onClick={() => setStep(2)}>
                  返回修改行程
                </Button>
                <Button
                  onClick={() => {
                    setBasic((b) => ({ ...b }))
                    setSegments(normalizedSegments)
                  }}
                >
                  以修正後日期重算
                </Button>
              </div>
            </Card>

            <Card>
              <div className="text-sm font-extrabold text-slate-900">備註（重要）</div>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700">
                <li>
                  本工具以<strong>完整離境日</strong>計算：離境當日與返回當日不計入離境日（以避免「不足 24 小時」被算作一天的常見爭議）。
                </li>
                <li>
                  依照 Home Office 對境外申請 BNO 的指引：由簽證 <strong>Valid From</strong>（批出日）到
                  <strong>首次入境英國前一日</strong>，一律視為人在英國境外，本工具已自動將該段日子計入離境日數。
                </li>
                <li>若你的官方規則/個案計法不同，你可以告訴我，我可以把計法改成「包含離境/返回日」或加入切換。</li>
                <li>模式（簽證/ILR/入籍）目前主要影響顯示說明；rolling 180 的計算一致。</li>
              </ul>
            </Card>
          </div>
        ) : null}

        <div className="mt-6 text-center text-xs text-slate-500">
          離境日計算只供參考；如有疑問請以官方指引或專業意見為準。
        </div>
      </div>
    </div>
  )
}

