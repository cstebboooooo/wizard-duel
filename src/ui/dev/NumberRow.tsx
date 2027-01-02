import { type KeyboardEvent, useId, useState } from 'react'
import { session } from '../../game/session'
import { useGame } from '../../game/store'
import { fit, fullLabel, getValue, setValue, type Tunable } from '../../sim/tunables'

const change = (t: Tunable, v: number) => session.setConfig(setValue(useGame.getState().config, t.path, v))
const useValue = (t: Tunable) => useGame((s) => getValue(s.config, t.path))

interface FieldProps { tunable: Tunable; id?: string; label?: string; onFocus?: () => void }

/** Takes effect on Enter, on leaving the field, or with the arrow keys. Escape puts the old number back */
export function NumberField({ tunable: t, id, label, onFocus }: FieldProps) {
  const value = useValue(t), [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const v = draft?.trim() ? Number(draft.replace(',', '.')) : NaN
    if (Number.isFinite(v)) change(t, v)
    setDraft(null)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const way = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0, input = e.currentTarget
    if (way) { e.preventDefault(); setDraft(null); change(t, value + way * t.step * (e.shiftKey ? 10 : 1)) }
    if (e.key === 'Enter') input.blur()
    if (e.key === 'Escape') { setDraft(null); requestAnimationFrame(() => input.blur()) }
  }
  return (
    <input
      id={id} aria-label={label} className={'d-number num' + (value === t.default ? '' : ' changed')} inputMode="decimal" autoComplete="off"
      title={`${t.min} to ${t.max}`} value={draft ?? value} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown} onBlur={commit}
      onFocus={(e) => { e.currentTarget.select(); onFocus?.() }}
    />
  )
}

/** One number with everything there is to know about it */
export function NumberRow({ tunable: t }: { tunable: Tunable }) {
  const value = useValue(t), id = useId(), changed = value !== t.default
  return (
    <div className={'d-row' + (changed ? ' changed' : '')}>
      <div className="d-row-top">
        <label htmlFor={id}>{fullLabel(t)}</label>
        {t.nextMatch && <span className="d-tag">next match</span>}
        <NumberField tunable={t} id={id} />
        <span className="d-unit">{t.unit}</span>
      </div>
      {/* Letting go hands the keyboard back to the game */}
      <input
        type="range" aria-label={fullLabel(t)} min={t.min} max={t.max} step={t.step} value={value}
        onChange={(e) => change(t, e.target.valueAsNumber)} onPointerUp={(e) => e.currentTarget.blur()} onPointerCancel={(e) => e.currentTarget.blur()}
      />
      <div className="d-row-foot">
        <span>{t.hint}</span>
        {changed && <button className="d-link" aria-label={`Reset ${fullLabel(t)} to ${t.default}`} onClick={() => change(t, t.default)}>Reset to {fit(t, t.default)}</button>}
      </div>
    </div>
  )
}
