// Draws a match onto a canvas, in arena units (360 x 540). Reads the match, never changes it.
import { type Config, windupTime } from '../sim/config'
import { ARENA, clamp, defOf, dist, num, raiding, reached, SWAT, wizardOf } from '../sim/engine'
import { type Match, type Point, type Shard, spellIndex, type Unit, type Wizard } from '../sim/types'
import { drawGround } from './ground'
import { calm, type Juice, spring } from './juice'

export interface View {
  /** Canvas pixels per arena unit */
  scale: number
  /** Milliseconds, for idle animation */
  time: number
  hitboxes?: boolean
  /** Off when health and mana are shown outside the canvas */
  numbers?: boolean
  /** Ringed, because the pointer is on it */
  hover?: Thing | null
  /** Sparks, dust and trails, kept between frames */
  juice: Juice
}

export type Thing = Unit | Wizard | Shard

const RANGE = ARENA.w

// Where a creature is drawn: leaning back, lunging in, or tumbling through the air
export function pose(u: Unit, cfg: Config, time: number) {
  if (u.fly) {
    const { t, time: total, far } = u.fly, k = Math.min(1, t / total), up = Math.sin(k * Math.PI)
    return { x: u.x, y: u.y - up * far * 0.25, turn: far > 100 ? k * Math.PI * 2 * u.side : up * far * 0.005 * u.side, size: 1 + up * far * 0.001 }
  }
  const t = u.target, windup = windupTime(cfg, u.r), since = u.wait - windup - u.cd // time since its last blow landed
  let lean = 0, size = 1, jitter = 0
  if (u.swing > 0) {
    const k = 1 - u.swing / windup
    if (k < 0.85) { const e = 1 - (1 - k / 0.85) ** 2; lean = -e * u.r * 0.7; size = 1 + e * 0.18; jitter = e * 1.5 * Math.sin(time / 16) }
    else { const e = (k - 0.85) / 0.15; lean = u.r * (-0.7 + 1.3 * e * e); size = 1.18 }
  } else if (since >= 0 && since < 0.35) { const e = 1 - since / 0.35; lean = u.r * 0.6 * e; size = 1 + 0.18 * e }
  const d = t ? dist(u, t) || 1 : 1
  return { x: u.x + (t ? ((t.x - u.x) / d) * lean : 0) + jitter, y: u.y + (t ? ((t.y - u.y) / d) * lean : 0), turn: 0, size }
}

/** Where something is drawn and how big, for ringing it and for finding it under the pointer */
export function outline(o: Thing, cfg: Config, time: number) {
  if ('max' in o) { const P = pose(o, cfg, time); return { x: P.x, y: P.y, r: o.r * P.size } }
  return { x: o.x, y: o.y, r: 'maxHp' in o ? (o.shield > 0 ? 33 : o.r) : o.style === 'school' ? 13 : o.style === 'crop' ? 15 : o.style === 'ore' ? 20 : 8 + o.value * 3 }
}

export function draw(x: CanvasRenderingContext2D, m: Match, { scale, time, hitboxes, numbers = true, hover, juice }: View) {
  const { fx, you, foe, cfg } = m, sides = [you, foe]

  function text(s: string | number, a: number, b: number, size = 14, col = '#fff', outlined = false) {
    x.fillStyle = col
    x.font = `700 ${size}px system-ui`
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    if (outlined) { x.strokeStyle = '#0b0f18d9'; x.lineWidth = 4; x.lineJoin = 'round'; x.strokeText(String(s), a, b) }
    x.fillText(String(s), a, b)
  }
  function disc(o: Point, r: number, col: string) { x.fillStyle = col; x.beginPath(); x.arc(o.x, o.y, Math.max(0, r), 0, 7); x.fill() }
  function circle(o: Point, r: number, col: string, w: number) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(o.x, o.y, Math.max(0, r), 0, 7); x.stroke() }

  function crop(s: Shard) {
    const g = defOf(m, wizardOf(m, s.side)).gather
    if (g.style !== 'crop') return
    const k = clamp(s.age / (g.ripe || 1), 0, 1), left = g.ripe + g.keep - s.age, ripe = k === 1
    x.fillStyle = '#5a3d24'; x.beginPath(); x.ellipse(s.x, s.y + 9, 14, 6, 0, 0, 7); x.fill()
    if (ripe) disc(s, 16, '#ffd45430')
    if (ripe && left < 3) x.globalAlpha = 0.55 + 0.45 * Math.sin(time / 90) // about to wilt
    text(ripe ? '🌽' : '🌱', s.x, s.y, ripe ? 24 + Math.sin(time / 250 + s.x) : 11 + k * 9)
    x.globalAlpha = 1
  }

  function rock(s: Shard) {
    const g = defOf(m, wizardOf(m, s.side)).gather, k = g.style === 'ore' ? (s.dug ?? 0) / g.dig : 0, R = 15 + Math.min(4, s.value)
    if (g.style === 'ore') circle(s, cfg.pickup, '#ffffff1c', 1.5) // stand inside this to mine
    x.fillStyle = '#7b7688'; x.strokeStyle = '#a7a2b5'; x.lineWidth = 2; x.beginPath()
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + s.id, d = R * (i % 2 ? 0.86 : 1); x.lineTo(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d) }
    x.closePath(); x.fill(); x.stroke()
    text(s.value, s.x, s.y + 1, 17, '#7df0c8')
    if (k > 0) { x.strokeStyle = '#7df0c8'; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.arc(s.x, s.y, R + 5, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); x.stroke() }
  }

  function gem(s: Shard) {
    if (s.style === 'crop') return crop(s)
    if (s.style === 'ore') return rock(s)
    const swims = s.vx, r = (swims ? 8 : 6 + s.value * 3) + Math.sin(time / 300 + s.x * (swims ? 0 : 1))
    const col = swims ? '#58e0ff' : s.value > 2 ? '#ffab5c' : '#d9a679'
    if (swims) {
      x.strokeStyle = '#58e0ff50'; x.lineWidth = 5; x.lineCap = 'round'
      x.beginPath(); x.moveTo(s.x, s.y); x.lineTo(s.x - Math.sign(swims) * 20, s.y - Math.cos(s.age * 3) * 5); x.stroke()
    }
    disc(s, r + 6, col + '30')
    x.beginPath(); x.moveTo(s.x, s.y - r * 1.3); x.lineTo(s.x + r * 0.9, s.y); x.lineTo(s.x, s.y + r * 1.3); x.lineTo(s.x - r * 0.9, s.y); x.closePath()
    x.fillStyle = col; x.fill(); x.strokeStyle = '#fff8'; x.lineWidth = 1.5; x.stroke()
    if (!swims) text(s.value, s.x, s.y + 1, 7 + s.value * 2, '#3b2110')
  }

  // Health pips sit behind a creature, away from whoever it is fighting, with yellow armor pips on the end.
  // Just-lost health flashes white before it goes
  function pips(u: Unit) {
    const n = u.max + u.plates, row = n > 7 ? Math.ceil(n / 2) : Math.ceil(n), rows = Math.ceil(n / row), w = 6.6, P = pose(u, cfg, time)
    const back = P.y + u.side * (u.r * P.size + 7), col = u.hp / u.max > 0.4 ? '#6ee787' : '#ff5b4f', top = u.side === 1 ? back : back - (rows - 1) * w
    x.fillStyle = '#0b0f18c0'; x.beginPath(); x.roundRect(P.x - (row * w) / 2 - 2, top - w / 2 - 1, row * w + 4, rows * w + 2, 6); x.fill()
    for (let i = 0; i < n; i++) {
      const line = Math.floor(i / row), count = Math.min(row, n - line * row), o = { x: P.x + ((i % row) - (count - 1) / 2) * w, y: top + line * w }
      disc(o, 2.5, '#3a4257')
      const layers: [number, string][] = i >= u.max ? [[u.armor + u.max, '#ffd60a']] : [[u.ghost, '#fff'], [u.hp, col]]
      for (const [v, c] of layers) {
        const part = clamp(v - i, 0, 1)
        if (part <= 0) continue
        x.fillStyle = c; x.beginPath(); x.arc(o.x, o.y, 2.5, Math.PI * (1.5 - part), Math.PI * (1.5 + part)); x.fill()
      }
    }
  }

  function magic(p: Wizard) {
    const c = p.casting!, k = c.t / c.time, o = c.at ?? p
    if (!c.at) aim(p, k)
    x.save(); x.translate(o.x, o.y); x.rotate((time / 900) * p.side); x.strokeStyle = c.col; x.globalAlpha = 0.35 + k * 0.5; x.lineWidth = 2 // runes
    for (const turn of [0, Math.PI / 4]) { const R = (c.r + 4) * (1.15 - 0.15 * k); x.save(); x.rotate(turn); x.strokeRect(-R * 0.7, -R * 0.7, R * 1.4, R * 1.4); x.restore() }
    x.restore()
    disc(o, c.r + 8, c.col + '28'); circle(o, c.r + 8, c.col + '50', 3)
    x.strokeStyle = c.col; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.arc(o.x, o.y, c.r + 8, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); x.stroke()
    for (let i = 0; i < 6; i++) {
      const a = time / 500 + (i * Math.PI) / 3, d = (c.r + 22) * (1 - ((k * 3 + i / 6) % 1))
      disc({ x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d }, 2.5, c.col)
    }
    if (c.at) { x.globalAlpha = 0.25 + k * 0.6; text(c.icon, o.x, o.y + 1, c.r * 1.35 * (0.4 + 0.6 * k)); x.globalAlpha = 1 }
  }

  /** While a spell is being cast, shows who it's about to land on */
  function aim(p: Wizard, k: number) {
    const s = defOf(m, p).spells[spellIndex(p.casting!.what)]
    if (!s) return
    const on = reached(m, p, s)
    x.strokeStyle = s.col; x.lineCap = 'round'
    for (const u of on) {
      x.globalAlpha = 0.25 + k * 0.6; x.lineWidth = 2.5; x.setLineDash([7, 7]); x.lineDashOffset = -time / 40
      x.beginPath(); x.arc(u.x, u.y, u.r + 8 + (1 - k) * 14, 0, 7); x.stroke()
      x.setLineDash([2, 9]); x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(u.x, u.y); x.stroke()
    }
    x.setLineDash([]); x.globalAlpha = 1
    if (s.effect === 'boulder') { // the lane it will roll down
      x.globalAlpha = 0.1 + k * 0.15; x.fillStyle = s.col
      x.fillRect(p.x - s.size, p.side === 1 ? 0 : p.y, s.size * 2, p.side === 1 ? p.y : ARENA.h - p.y); x.globalAlpha = 1
    }
    if (s.effect !== 'meteor' || !on[0]) return
    const [u] = on, drop = clamp((k - 0.55) / 0.45, 0, 1) // comes down exactly as the cast ends
    disc(u, s.radius, `#ff3b1f${Math.round(20 + k * 60).toString(16).padStart(2, '0')}`); circle(u, s.radius, '#ff6b3d', 2)
    if (drop > 0) {
      const a = { x: u.x + (1 - drop) * 190, y: u.y - (1 - drop) * 420 }
      x.globalAlpha = 0.5; x.strokeStyle = '#ffb04d'; x.lineWidth = 26; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(a.x + 50, a.y - 110); x.stroke(); x.globalAlpha = 1
      text(s.icon, a.x, a.y, 56)
    }
  }

  /** What a spell looks like on a creature while it lasts. `a, b` is where the creature is drawn, R its radius */
  function spelled(u: Unit, a: number, b: number, R: number) {
    const s = u.spells, spin = time / 600, around = (n: number, d: number, f: (x: number, y: number, t: number) => void) => { for (let i = 0; i < n; i++) { const t = spin + (i / n) * Math.PI * 2; f(a + Math.cos(t) * d, b + Math.sin(t) * d, t) } }
    if (s.tough) { // slabs of stone circling it
      x.fillStyle = s.tough.col; x.strokeStyle = '#6b4a12'; x.lineWidth = 1.5
      around(6, R + 5, (c, d, t) => { x.save(); x.translate(c, d); x.rotate(t); x.beginPath(); x.roundRect(-3.5, -7, 7, 14, 2); x.fill(); x.stroke(); x.restore() })
    }
    if (s.frenzy) { // a ragged, throbbing outline
      const n = 14, big = 1 + Math.sin(time / 70) * 0.05
      x.strokeStyle = s.frenzy.col; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath()
      for (let i = 0; i < n * 2; i++) { const t = (i / n) * Math.PI - spin * 2, d = (R + (i % 2 ? 10 : 2)) * big; x.lineTo(a + Math.cos(t) * d, b + Math.sin(t) * d) }
      x.closePath(); x.stroke()
    }
    if (s.fast) { // streaks along its sides, pointing the way it's going
      x.strokeStyle = s.fast.col; x.lineWidth = 2.5; x.lineCap = 'round'
      for (const i of [-1, 0, 1]) { const back = ((time / 3 + i * 31) % 40) * u.side, c = a + i * R * 0.75; x.globalAlpha = 1 - Math.abs(back) / 40; x.beginPath(); x.moveTo(c, b + u.side * R * 0.7 + back); x.lineTo(c, b + u.side * (R * 0.7 + 12) + back); x.stroke() }
      x.globalAlpha = 1
    }
    if (s.fear) { text('❗', a, b - R - 9 - Math.abs(Math.sin(time / 110)) * 5, 17); around(3, R + 4, (c, d) => disc({ x: c, y: d }, 2.2, '#8fd3ff')) }
    if (s.quake) around(3, R * 0.8, (c, d) => text('💫', c, b - R + (d - b) * 0.3, 12))
  }

  /** Where a creature comes back to after an attack */
  function respawnPoint(u: Unit) {
    if (u.decoy || dist(u, u.home) < u.r) return
    x.globalAlpha = 0.45; x.setLineDash([5, 5]); x.beginPath(); x.ellipse(u.home.x, u.home.y + u.r * 0.5, u.r * 0.9, u.r * 0.45, 0, 0, 7)
    x.strokeStyle = u.side === 1 ? '#9db8ff' : '#ff8d99'; x.lineWidth = 2; x.stroke(); x.setLineDash([]); text(u.icon, u.home.x, u.home.y + u.r * 0.35, u.r * 0.7); x.globalAlpha = 1
  }

  /** Lying around a creature's feet, under it */
  function underfoot(u: Unit) {
    const s = u.spells
    if (s.slow) { x.fillStyle = '#5a3a1fd0'; for (const [i, j, r] of [[0, 0, 1.35], [-0.9, 0.2, 0.6], [0.9, 0.25, 0.7]]) { x.beginPath(); x.ellipse(u.x + i * u.r, u.y + u.r * (0.55 + j), u.r * r, u.r * r * 0.5, 0, 0, 7); x.fill() } }
    if (!u.fly) return
    x.fillStyle = '#0005'; x.beginPath(); x.ellipse(u.x, u.y + u.r * 0.8, u.r * 0.7, u.r * 0.3, 0, 0, 7); x.fill()
  }

  function whirlpool(side: 1 | -1, s: { left: number; col: string }) {
    const at = { x: 180, y: 270 + side * 95 }, show = Math.min(1, s.left * 2)
    x.save(); x.translate(at.x, at.y); x.globalAlpha = show * 0.4; disc({ x: 0, y: 0 }, 78, s.col); x.globalAlpha = show; x.rotate(time / 260); x.strokeStyle = '#d6ecff'; x.lineCap = 'round'
    for (let arm = 0; arm < 4; arm++) { x.rotate(Math.PI / 2); x.lineWidth = 4; x.beginPath(); for (let i = 0; i <= 16; i++) { const d = 8 + i * 4.4, t = -i * 0.17; x.lineTo(Math.cos(t) * d, Math.sin(t) * d) } x.stroke() }
    x.restore(); x.globalAlpha = 1
  }

  function wizardAt(p: Wizard) {
    const g = juice.gait(p), still = calm.matches, stride = g.way / 11, step = still ? 0 : Math.abs(Math.sin(stride)) * g.pace, col = p.hurtT > 0 ? '#fff' : p.side === 1 ? '#4f7cff' : '#e0485a'
    const breathe = still ? 0 : Math.sin(time / 420) * 0.02, tall = 1 + breathe + step * 0.1, o = { x: p.x, y: p.y - step * 7 }
    x.fillStyle = '#0006'; x.beginPath(); x.ellipse(p.x, p.y + 19, 18 - step * 4, 7 - step * 2, 0, 0, 7); x.fill()
    if (p.casting) { const k = p.casting.t / p.casting.time; disc(o, 26 + k * 10 + Math.sin(time / 60) * 2, p.casting.col + '40') }
    if (p.casting?.at) { const k = p.casting.t / p.casting.time; x.strokeStyle = p.casting.col; x.lineWidth = 3; x.beginPath(); x.ellipse(p.x, p.y + 17, 27, 11, 0, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); x.stroke() } // rooted until this closes
    if (p.blastIn > 0) { const k = 1 - p.blastIn / (cfg.blast.windup || 1); disc(p, cfg.blast.radius, '#ffffff12'); circle(p, cfg.blast.radius, '#ffffff90', 2); circle(p, 22 + Math.max(0, (cfg.blast.radius - 22) * (1 - k)), '#ffffffd0', 3 + k * 4); disc(o, 22 + k * 8, '#ffffff50') }
    x.save(); x.translate(o.x, o.y); x.rotate(still ? 0 : clamp(g.vx / 110, -1, 1) * 0.22 + Math.sin(stride) * 0.09 * g.pace); x.scale(2 - tall, tall)
    disc({ x: 0, y: 0 }, 22, col); circle({ x: 0, y: 0 }, 21, p.side === 1 ? '#9db8ff' : '#ff9aa6', 2); text(defOf(m, p).icon, 0, 1, 28); x.restore()
    const s = fx.swats.findLast((s) => s.side === p.side)
    if (s) staff(o, s)
    if (p.shield > 0) bubble(p, o)
    if (raiding(p)) { const k = clamp(p.raidT / (cfg.raid.every || 1), 0, 1); x.strokeStyle = '#ff5b4f'; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.arc(p.x, p.y, 29, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); x.stroke() } // until it next hurts
  }

  /** A whack: the staff sweeps through an arc, leaving a streak behind it */
  function staff(o: Point, s: Match['fx']['swats'][number]) {
    const k = 1 - s.t / SWAT, e = 1 - (1 - k) ** 3, from = s.a - 1.2, a = from + e * 2.4, far = 22 + cfg.whack.reach
    x.save(); x.translate(o.x, o.y); x.lineCap = 'round'; x.globalAlpha = Math.min(1, (1 - k) * 2.5)
    x.fillStyle = s.hit ? '#ffe08a70' : '#ffffff38'; x.beginPath(); x.arc(0, 0, far, Math.max(from, a - 1.3), a); x.arc(0, 0, 22, a, Math.max(from, a - 1.3), true); x.closePath(); x.fill()
    x.rotate(a); x.strokeStyle = '#8a5a2b'; x.lineWidth = 6; x.beginPath(); x.moveTo(14, 0); x.lineTo(far - 4, 0); x.stroke()
    disc({ x: far - 2, y: 0 }, 6, s.hit ? '#ffe08a' : '#d9ceff'); x.restore()
  }

  function bubble(p: Wizard, o: Point) {
    // How long the mana would last at this rate
    const age = p.shield, left = cfg.shield.drain > 0 ? p.mana / cfg.shield.drain : Infinity, R = 36 * (calm.matches ? 1 : spring(Math.min(1, age / 0.3))) + Math.sin(time / 130) * 1.2
    if (R <= 0) return
    x.globalAlpha = left < 0.7 && Math.sin(time / 45) < 0 ? 0.35 : 1 // flickers before it goes
    const glass = x.createRadialGradient(o.x - R * 0.3, o.y - R * 0.4, 2, o.x, o.y, R)
    glass.addColorStop(0, '#ffffff66'); glass.addColorStop(0.5, '#b9a5ff26'); glass.addColorStop(1, '#b9a5ffaa')
    x.fillStyle = glass; x.beginPath(); x.arc(o.x, o.y, R, 0, 7); x.fill(); circle(o, R, '#e9e2ff', 3)
    x.strokeStyle = '#fff'; x.lineWidth = 3; x.lineCap = 'round'
    for (let i = 0; i < 3; i++) { const a = time / 350 + i * 2.1; x.beginPath(); x.arc(o.x, o.y, R - 5, a, a + 0.5); x.stroke() }
    x.strokeStyle = '#b9a5ff'; x.beginPath(); x.arc(o.x, o.y, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p.mana / cfg.manaCap, 0, 1)); x.stroke() // mana left
    x.globalAlpha = 1
  }

  function burst(e: Match['fx']['bursts'][number]) {
    const k = 1 - e.t / e.time
    x.globalAlpha = 1 - k
    if (e.icon && !e.dead) text(e.icon, e.x, e.y - 40 * Math.max(0, 0.3 - k), e.r)
    if (e.dead) { x.save(); x.translate(e.x, e.y - k * 20); x.rotate(k * 2); text(e.icon!, 0, 0, e.r * 1.35 * (1 + k * 0.5)); x.restore() }
    x.strokeStyle = e.dead ? '#ffd454' : '#fff'; x.lineWidth = e.r > 40 ? 5 : 3; x.lineCap = 'round'; x.beginPath()
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9 + 0.3, d = e.r * (0.35 + k), far = d + e.r * 0.4 * (1 - k)
      x.moveTo(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d); x.lineTo(e.x + Math.cos(a) * far, e.y + Math.sin(a) * far)
    }
    x.stroke(); x.globalAlpha = 1
  }

  function creature(u: Unit) {
    const mine = u.side === 1, heavy = u.r >= cfg.heavy, P = pose(u, cfg, time), hop = u.fly || u.swing > 0 ? 0 : juice.hop(u), R = Math.max(0.1, u.r * P.size * juice.arrive(u)), a = P.x + (u.spells.fear && !calm.matches ? Math.sin(time / 18) * 2 : 0)
    let b = P.y - hop * (heavy ? 4 : 5)
    if (!u.fly) { x.fillStyle = '#0005'; x.beginPath(); x.ellipse(P.x, P.y + R * 0.85, R * (0.85 - hop * 0.15), R * 0.35, 0, 0, 7); x.fill() }
    if (heavy) { // a pulsing glow
      disc({ x: a, y: b }, R + 14 + Math.sin(time / 220) * 3, mine ? '#4f7cff30' : '#ff203840')
    }
    const o = { x: a, y: b }
    const spells = Object.values(u.spells)
    if (spells.length) disc(o, R + 5 + Math.sin(time / 160) * 1.5, spells.at(-1)!.col + '90')
    disc(o, R, u.hitT > 0 ? '#fff' : mine ? (heavy ? '#1d3794' : '#4f7cffcc') : heavy ? '#7d1024' : '#e0485acc')
    if (heavy) circle(o, R - 1, mine ? '#9db8ff' : '#ff6b7d', 2)
    for (let i = 0; i < Math.min(8, u.armor); i++) { const n = Math.min(8, u.armor), t = -Math.PI / 2 + (i / n) * Math.PI * 2; x.strokeStyle = '#ffd60a'; x.lineWidth = 3; x.lineCap = 'butt'; x.beginPath(); x.arc(a, b, R + 1, t + 0.12, t + (Math.PI * 2) / n - 0.12); x.stroke() } // one plate per armor
    x.save(); x.translate(a, b + 1); x.rotate(P.turn + (hop ? Math.sin(time / (heavy ? 380 : 120)) * 0.07 : 0)); text(u.icon, 0, 0, R * 1.35); x.restore()
    spelled(u, a, b, R)
    spells.forEach((s, i) => text(s.icon, a + R * 0.85 - i * 17, b - R * 0.85, 15)) // what it's under
  }

  function boulder(b: Match['rollers'][number]) {
    disc({ x: b.x, y: b.y + 5 }, b.r, '#0005')
    x.save(); x.translate(b.x, b.y); x.rotate(time / 130); text('🪨', 0, 2, b.r * 1.9); x.restore()
  }

  x.setTransform(scale, 0, 0, scale, 0, 0)
  x.fillStyle = '#10151f'; x.fillRect(0, 0, RANGE, ARENA.h) // shows at the edges when the field shakes
  const shake = calm.matches || m.winner ? 0 : Math.min(1, fx.shake) + juice.kick * 0.5
  if (shake > 0) x.translate(Math.sin(time / 18) * shake * 9, Math.cos(time / 23) * shake * 9)
  drawGround(x, foe.kind, you.kind, scale, time, [you, foe, ...m.units.filter((u) => u.r >= cfg.heavy && !u.fly)])
  if (fx.flash) { x.globalAlpha = fx.flash.t * 0.14; x.fillStyle = fx.flash.col; x.fillRect(0, 0, RANGE, ARENA.h); x.globalAlpha = 1 }
  for (const side of [1, -1] as const) { const u = m.units.find((u) => u.side === side && u.spells.whirl); if (u) whirlpool(side, u.spells.whirl!) }
  for (const p of sides) if (raiding(p)) { // enemy ground burns
    const y = p.side === 1 ? 0 : ARENA.h / 2, k = calm.matches ? 0.5 : 0.5 + 0.5 * Math.sin(time / 200)
    x.globalAlpha = 0.1 + k * 0.08; x.fillStyle = '#ff2038'; x.fillRect(0, y, RANGE, ARENA.h / 2); x.globalAlpha = 1
    if (p === you && !m.winner) text(`Enemy ground: -${num(cfg.raid.dmg)} every ${+cfg.raid.every.toFixed(2)}s`, 180, ARENA.h / 2 + 14, 13, '#ffb3bb', true)
  }
  juice.draw(x, 'under')
  m.units.forEach(respawnPoint)
  m.units.forEach(underfoot)
  m.shards.forEach(gem)
  for (const u of m.units)
    if (u.arms > 1 && u.swing <= 0 && !u.fly && u.cd > u.wait - windupTime(cfg, u.r) - 0.35)
      for (const o of u.grab) {
        x.strokeStyle = '#ff8fc7'; x.lineWidth = 5; x.lineCap = 'round'
        x.beginPath(); x.moveTo(u.x, u.y); x.quadraticCurveTo((u.x + o.x) / 2 + 12, (u.y + o.y) / 2 - 12, o.x, o.y); x.stroke()
      }
  for (const p of sides) if (p.casting) magic(p)
  // Heavy creatures go underneath, so small ones stay visible in a crowd
  for (const u of [...m.units].sort((a, b) => b.r - a.r)) creature(u)
  m.rollers.forEach(boulder)
  fx.bursts.forEach(burst)
  for (const p of fx.puffs) { x.globalAlpha = Math.min(1, p.t / 0.4); text(p.icon ?? '💨', p.x, p.y, p.size ?? 26); x.globalAlpha = 1 }
  for (const r of fx.rings) if (r.t > 0.3) { x.globalAlpha = (r.t - 0.3) * 1.3; disc(r, cfg.blast.radius * Math.min(1, 1.25 - (r.t - 0.3) * 2.5), r.side === 1 ? '#9db8ff' : '#ff9aa6'); x.globalAlpha = 1 }
  sides.forEach(wizardAt)
  m.units.forEach(pips)
  juice.draw(x, 'over')
  for (const l of fx.losses) { x.globalAlpha = Math.min(1, l.t * 2); text(l.text, l.x, l.y - (1.2 - l.t) * 18, l.size ?? 20, l.col ?? '#ffd454', true); x.globalAlpha = 1 }
  if (hover) { const o = outline(hover, cfg, time); circle(o, o.r + 5, '#ffd454', 2.5) }
  if (hitboxes) {
    for (const u of m.units) { circle(u, u.r, '#0f0', 1); circle(u, u.r + cfg.reach, '#ff0', 0.7); circle(u, cfg.sight, '#ffffff30', 0.7) }
    for (const p of sides) { circle(p, p.r, '#0f0', 1); circle(p, cfg.pickup, '#0ff', 0.7); circle(p, p.r + cfg.whack.reach, '#ffd454', 0.7); circle(p, cfg.blast.radius, '#f0f8', 0.7) }
  }
  x.setTransform(scale, 0, 0, scale, 0, 0)

  if (numbers) {
    text('♥ ' + num(Math.max(0, foe.hp)), 180, 20, 18, '#ff8d99')
    text('♥ ' + num(Math.max(0, you.hp)), 38, 523, 18)
    text(Math.floor(you.mana), 88, 523, 18, '#5fd0ff')
    for (let i = 0; i < cfg.manaCap; i++) { const w = 245 / cfg.manaCap; x.fillStyle = i < Math.floor(you.mana) ? '#5fd0ff' : '#ffffff30'; x.fillRect(106 + i * w, 516, w - 3.5, 14) }
  }
  if (m.clock < 6 && !fx.flash && !m.winner && !raiding(you)) {
    const { gather, passive } = defOf(m, you)
    text(gather.hint, 180, 285, 15, '#e3c2ff')
    text(`Passive: ${passive.icon} ${passive.name}`, 180, 307, 13, '#ffd454')
  }
  const b = juice.banner
  if (b) {
    const age = 1.7 - b.t, k = calm.matches ? 1 : spring(Math.min(1, age / 0.25))
    x.save(); x.translate(180, numbers ? 62 : 38); x.scale(k, k) // clear of the fighting; x.globalAlpha = Math.min(1, b.t * 3)
    x.fillStyle = '#0b0f18cc'; x.beginPath(); x.roundRect(-118, -25, 236, 50, 14); x.fill(); x.strokeStyle = b.col; x.lineWidth = 2.5; x.stroke()
    text(b.title, 0, -7, 19, b.col); text(b.sub, 0, 13, 13, b.side === 1 ? '#fff' : '#ff8d99'); x.restore()
  } else if (fx.flash) text(fx.flash.text, 180, 255, 28, fx.flash.col)
}
