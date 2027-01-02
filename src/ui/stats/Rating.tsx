import { useEffect, useRef, useState } from 'react'
import { NOTE_MAX, records } from '../../data/records'
import type { MatchResult } from '../../game/store'
import './stats.css'

const THUMBS = [{ value: 1, icon: '👍', label: 'Yes, fun' }, { value: -1, icon: '👎', label: 'Not fun' }] as const

/** One tap saves. The note is optional and saves itself when you leave it. Give it a `key` of the match id */
export function Rating({ match }: { match: MatchResult }) {
  const [rating, setRating] = useState(match.rating), [note, setNote] = useState(match.note)
  const now = useRef({ rating, note }), saved = useRef({ rating, note })
  now.current = { rating, note }
  const save = (next = now.current) => {
    if (next.rating === saved.current.rating && next.note === saved.current.note) return
    saved.current = next
    void records.rate(match.id, next.rating, next.note.trim())
  }
  // Starting the next match straight from the note shouldn't lose it
  useEffect(() => () => save(), [])
  const tap = (value: 1 | -1) => {
    const next = rating === value ? null : value
    setRating(next)
    save({ rating: next, note })
  }
  return (
    <div className="s-rate" role="group" aria-label="Was that fun?">
      <span>Was that fun?</span>
      {THUMBS.map((t) => (
        <button key={t.value} className="quiet" aria-pressed={rating === t.value} aria-label={t.label} title={t.label} onClick={() => tap(t.value)}>{t.icon}</button>
      ))}
      {(rating !== null || note) && (
        <input
          value={note} maxLength={NOTE_MAX} placeholder="Why? (optional)" aria-label="Why? (optional)" onChange={(e) => setNote(e.target.value)}
          onBlur={() => save()} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      )}
    </div>
  )
}
