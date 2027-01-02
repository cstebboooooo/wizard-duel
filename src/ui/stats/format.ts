import type { MatchResult } from '../../game/store'
import { type CardDef, type Config, DEFAULT_CONFIG, WIZARDS } from '../../sim/config'
import type { SideStats } from '../../sim/types'

export const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`
/** Damage comes in quarters, so two places is always exact */
export const plain = (n: number) => String(+n.toFixed(2))
export const totalDamage = (s: SideStats) => s.toWizard + s.toCreatures
export const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
export const configOf = (r: MatchResult): Config => r.config ?? DEFAULT_CONFIG

export function cardNamed(c: Config, name: string): CardDef | undefined {
  return WIZARDS.flatMap((w) => c.wizards[w].cards).find((d) => d.name === name)
}

/** Icon for anything that can do damage */
/** Damage that came from no creature or spell */
const OTHER: Record<string, string> = { Whack: '🪄', 'Enemy ground': '🚩' }
export const iconNamed = (c: Config, name: string) => cardNamed(c, name)?.icon ?? WIZARDS.flatMap((w) => c.wizards[w].spells).find((d) => d.name === name)?.icon ?? OTHER[name] ?? '💥'

/** At most `count` round steps covering 0 to max */
export function ticks(max: number, count: number, steps: number[]): number[] {
  const by = steps.find((s) => max / s <= count) ?? max / count
  return Array.from({ length: Math.floor(max / by + 1e-6) + 1 }, (_, i) => i * by)
}

const SAY: Record<string, string> = { hp: 'health', dmg: 'damage', walk: 'walking speed', foe: 'rival', wizardHp: 'wizard health' }
const words = (key: string) => SAY[key] ?? key.replace(/([A-Z])/g, ' $1').toLowerCase()

/** Every number that differs from the default rules, in words: "Shark, Fish, speed: 7 → 9" */
export function changes(config: Config): string[] {
  const out: string[] = []
  const walk = (now: unknown, was: unknown, path: string[]) => {
    if (now && typeof now === 'object' && was && typeof was === 'object') {
      const a = now as Record<string, unknown>, b = was as Record<string, unknown>
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!(key in b)) continue // a setting that no longer exists
        const named = (a[key] as { name?: string } | undefined)?.name
        // "wizards" and "cards" say nothing the names beside them don't
        walk(a[key], b[key], key === 'wizards' || key === 'cards' || key === 'spells' ? path : [...path, named ?? (path.length || !(key in DEFAULT_CONFIG.wizards) ? words(key) : key)])
      }
    } else if (now !== was) out.push(`${path.join(', ')}: ${was ?? 'none'} → ${now ?? 'none'}`)
  }
  walk(config, DEFAULT_CONFIG, [])
  return out
}
