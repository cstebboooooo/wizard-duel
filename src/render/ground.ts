// The floor of the arena. Each half looks like its wizard's home, and its plants lean away from whoever walks by,
// so moving around has something to push against.
import type { WizardName } from '../sim/config'
import { mulberry32 } from '../sim/rng'
import { clamp, dist } from '../sim/engine'
import type { Point } from '../sim/types'

interface Theme {
  base: string
  /** Big soft patches */
  patch: string
  /** Small marks scattered about */
  mark: string
  blade: string
  /** What the marks look like */
  marks: 'tuft' | 'wave' | 'furrow' | 'crack'
  /** Walking here leaves ripples, not footprints */
  wet?: boolean
}
const PLAIN: Theme = { base: '#2b3340', patch: '#323c4b', mark: '#3c4758', blade: '#4d5c72', marks: 'tuft' }
/** A wizard without an entry here gets PLAIN */
const THEMES: Partial<Record<WizardName, Theme>> = {
  Dinosaur: { base: '#26402f', patch: '#2d4b36', mark: '#3a5f42', blade: '#56895a', marks: 'tuft' },
  Shark: { base: '#1c3c58', patch: '#224967', mark: '#32658a', blade: '#5b9cc4', marks: 'wave', wet: true },
  Farmer: { base: '#453823', patch: '#50412a', mark: '#604f33', blade: '#a8954a', marks: 'furrow' },
  'Boulder Boy': { base: '#38343f', patch: '#423d4a', mark: '#544e5f', blade: '#7b7488', marks: 'crack' },
}
export const themeOf = (kind: WizardName) => THEMES[kind] ?? PLAIN

interface Blade extends Point { h: number; phase: number; col: string; wet: boolean }
interface Ground { key: string; image: HTMLCanvasElement; blades: Blade[] }
let made: Ground | null = null

function paint(top: WizardName, bottom: WizardName, scale: number, key: string): Ground {
  const image = document.createElement('canvas'), x = image.getContext('2d')!, blades: Blade[] = []
  image.width = 360 * scale; image.height = 540 * scale
  x.scale(scale, scale)
  for (const [kind, y0] of [[top, 0], [bottom, 270]] as const) {
    const t = themeOf(kind), rng = mulberry32(kind.length * 31 + y0), spot = () => ({ x: rng() * 360, y: y0 + rng() * 270 })
    x.save(); x.beginPath(); x.rect(0, y0, 360, 270); x.clip()
    x.fillStyle = t.base; x.fillRect(0, y0, 360, 270)
    x.fillStyle = t.patch
    for (let i = 0; i < 16; i++) { const p = spot(); x.beginPath(); x.ellipse(p.x, p.y, 24 + rng() * 46, 14 + rng() * 24, rng() * 3, 0, 7); x.fill() }
    x.strokeStyle = t.mark; x.lineWidth = 2; x.lineCap = 'round'
    if (t.marks === 'furrow') for (let y = y0 + 12; y < y0 + 270; y += 22) { x.beginPath(); for (let a = 0; a <= 360; a += 20) x.lineTo(a, y + Math.sin(a / 40 + y) * 2); x.stroke() }
    else for (let i = 0; i < 34; i++) {
      const p = spot(), s = 5 + rng() * 6
      x.beginPath()
      if (t.marks === 'wave') { x.arc(p.x - s, p.y, s, Math.PI * 1.15, Math.PI * 1.85); x.moveTo(p.x, p.y - 1); x.arc(p.x + s, p.y, s, Math.PI * 1.15, Math.PI * 1.85) }
      else if (t.marks === 'crack') { x.moveTo(p.x, p.y); x.lineTo(p.x + s, p.y + s * 0.6); x.lineTo(p.x + s * 1.8, p.y + s * 0.2); x.moveTo(p.x + s, p.y + s * 0.6); x.lineTo(p.x + s * 0.8, p.y + s * 1.5) }
      else { x.moveTo(p.x - 4, p.y); x.lineTo(p.x - 6, p.y - 5); x.moveTo(p.x, p.y); x.lineTo(p.x, p.y - 7); x.moveTo(p.x + 4, p.y); x.lineTo(p.x + 6, p.y - 5) }
      x.stroke()
    }
    x.restore()
    for (let i = 0; i < 42; i++) blades.push({ ...spot(), h: 7 + rng() * 6, phase: rng() * 7, col: t.blade, wet: !!t.wet })
  }
  // A worn line where the halves meet, and darker edges to pull the eye in
  x.strokeStyle = '#ffffff20'; x.lineWidth = 2; x.setLineDash([10, 9]); x.beginPath(); x.moveTo(0, 270); x.lineTo(360, 270); x.stroke()
  const edge = x.createRadialGradient(180, 270, 190, 180, 270, 350)
  edge.addColorStop(0, '#0000'); edge.addColorStop(1, '#0007')
  x.fillStyle = edge; x.fillRect(0, 0, 360, 540)
  return { key, image, blades: blades.sort((a, b) => a.y - b.y) }
}

/** `walkers` push the plants near them aside */
export function drawGround(x: CanvasRenderingContext2D, top: WizardName, bottom: WizardName, scale: number, time: number, walkers: Point[]) {
  const key = [top, bottom, scale].join()
  if (made?.key !== key) made = paint(top, bottom, scale, key)
  x.drawImage(made.image, 0, 0, 360, 540)
  x.lineWidth = 1.8; x.lineCap = 'round'
  for (const b of made.blades) {
    let bend = Math.sin(time / 700 + b.phase) * 1.6, near = 0
    for (const w of walkers) { const d = dist(w, b); if (d < 42) { near = 1 - d / 42; bend += clamp((b.x - w.x) / 6, -1, 1) * near * 11 } }
    x.strokeStyle = b.col; x.globalAlpha = 0.55 + near * 0.45
    x.beginPath()
    if (b.wet) { const s = 4 + b.h * 0.4 + Math.sin(time / 500 + b.phase) * 1.5 + near * 5; x.moveTo(b.x - s + bend, b.y); x.quadraticCurveTo(b.x + bend, b.y - 4 - near * 4, b.x + s + bend, b.y) }
    else for (const lean of [-3, 0, 3]) { x.moveTo(b.x + lean * 0.5, b.y); x.quadraticCurveTo(b.x + lean * 0.5, b.y - b.h * 0.6, b.x + lean + bend, b.y - b.h * (1 - near * 0.45)) }
    x.stroke()
  }
  x.globalAlpha = 1
}
