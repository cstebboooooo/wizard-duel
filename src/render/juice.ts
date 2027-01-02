// Everything that is only for show and moves by itself: sparks, dust, trails, banners, how a walk looks.
// It watches the match from outside and never changes it, so nothing in here can affect who wins.
import { briefSpell } from '../sim/describe'
import { ARENA, clamp, dist, wizardOf } from '../sim/engine'
import type { Match, Point, Side, Unit, Wizard } from '../sim/types'
import { themeOf } from './ground'

interface Bit extends Point {
  kind: 'dot' | 'streak' | 'ring' | 'ghost' | 'icon' | 'print' | 'crack'
  vx: number
  vy: number
  /** Seconds lived, and seconds to live. Starts below 0 to wait */
  t: number
  life: number
  size: number
  col: string
  icon?: string
  drag?: number
  fall?: number
  turn?: number
  /** Flies here instead of drifting, and bursts when it arrives */
  to?: Point
  from?: Point
}
export interface Gait { x: number; y: number; vx: number; vy: number; /** Distance walked */ way: number; /** 0 standing, 1 full speed */ pace: number; since: number; side: number }
interface Seen { born: number; x: number; y: number; way: number; step: number }

const MOST = 420, YOU = '#9db8ff', FOE = '#ff8d99'
const sideCol = (s: Side) => (s === 1 ? YOU : FOE)
export const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }
const rand = (a: number, b: number) => a + Math.random() * (b - a)
/** Shoots past 1 and settles back */
const spring = (k: number) => (k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2)

export class Juice {
  private bits: Bit[] = []
  private heard = new WeakSet<object>()
  private units = new WeakMap<Unit, Seen>()
  private gaits = new WeakMap<Wizard, Gait>()
  private was = { you: { shield: 0, mana: 0 }, foe: { shield: 0, mana: 0 } }
  private clock = 0
  private match: Match | null = null
  /** Extra shaking on top of the match's own */
  kick = 0
  banner: { title: string; sub: string; col: string; side: Side; t: number } | null = null

  gait(p: Wizard): Gait {
    let g = this.gaits.get(p)
    if (!g) this.gaits.set(p, (g = { x: p.x, y: p.y, vx: 0, vy: 0, way: 0, pace: 0, since: 0, side: 1 }))
    return g
  }
  /** How big a creature is drawn just after it arrives, 0 to 1 and a bit over on the way */
  arrive(u: Unit) { const s = this.units.get(u); return calm.matches || !s ? 1 : spring((this.clock - s.born) / 0.38) }
  /** How high it is off the ground mid-step, 0 to 1 */
  hop(u: Unit) { const s = this.units.get(u); return s && !calm.matches ? Math.abs(Math.sin(s.way / (u.r * 0.62))) : 0 }

  private add(b: Partial<Bit> & Point & Pick<Bit, 'kind' | 'col'>) {
    if (this.bits.length < MOST) this.bits.push({ vx: 0, vy: 0, t: 0, life: 0.5, size: 3, ...b })
  }
  /** Sparks flying out of a point */
  spray(at: Point, col: string, n: number, speed: number, size = 3, life = 0.5) {
    for (let i = 0; i < (calm.matches ? n / 4 : n); i++) {
      const a = rand(0, 7), v = rand(0.3, 1) * speed
      this.add({ kind: i % 3 ? 'dot' : 'streak', x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.5, 1) * life, size: rand(0.5, 1) * size, col, drag: 3.5 })
    }
  }
  ring(at: Point, size: number, col: string, life = 0.45, wait = 0) { this.add({ kind: 'ring', x: at.x, y: at.y, size, col, life, t: -wait }) }
  dust(at: Point, n: number, speed: number, col = '#d8d2c255') {
    for (let i = 0; i < n; i++) { const a = rand(0, 7); this.add({ kind: 'dot', x: at.x + rand(-4, 4), y: at.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.5 - 8, life: rand(0.3, 0.6), size: rand(3, 6), col, drag: 4 }) }
  }
  /** A comet from one place to another, so the eye can follow a button press to what it did. Follows `to` if that moves */
  private send(from: Point, to: Point, col: string, icon?: string, wait = 0) {
    this.add({ kind: 'icon', x: from.x, y: from.y, from: { x: from.x, y: from.y }, to, col, icon, t: -wait, life: 0.2 + dist(from, to) / 900, size: icon ? 20 : 6 })
  }

  update(m: Match, dt: number) {
    if (this.match !== m) { this.match = m; this.bits = []; this.banner = null; this.kick = 0; this.was = { you: { shield: 0, mana: m.you.mana }, foe: { shield: 0, mana: m.foe.mana } } }
    if (dt <= 0) return
    this.clock += dt
    this.kick = Math.max(0, this.kick - dt * 2)
    if (this.banner && (this.banner.t -= dt) <= 0) this.banner = null
    this.walkers(m, dt)
    this.herd(m, dt)
    this.listen(m)
    const landed: Bit[] = []
    this.bits = this.bits.filter((b) => {
      if ((b.t += dt) < 0) return true
      if (b.to && b.from) {
        const k = Math.min(1, b.t / b.life), e = k * k * (3 - 2 * k), up = Math.sin(k * Math.PI) * -26
        b.x = b.from.x + (b.to.x - b.from.x) * e; b.y = b.from.y + (b.to.y - b.from.y) * e + up
        if (k < 1) return true
        landed.push(b)
        return false
      }
      const d = Math.exp(-(b.drag ?? 0) * dt)
      b.vx *= d; b.vy = b.vy * d + (b.fall ?? 0) * dt
      b.x += b.vx * dt; b.y += b.vy * dt
      return b.t < b.life
    })
    for (const b of this.bits) if (b.to && b.t > 0 && !calm.matches && Math.random() < dt * 50) this.add({ kind: 'dot', x: b.x, y: b.y, col: b.col, life: 0.3, size: 3 })
    for (const b of landed) { this.spray(b, b.col, 7, 110, 3, 0.35); this.ring(b, 20, b.col, 0.3) }
  }

  /** Footsteps, trails and lean for the two wizards */
  private walkers(m: Match, dt: number) {
    for (const p of [m.you, m.foe]) {
      const g = this.gait(p), vx = (p.x - g.x) / dt, vy = (p.y - g.y) / dt, moved = Math.hypot(p.x - g.x, p.y - g.y), ease = Math.min(1, dt * 14), was = g.pace
      g.vx += (vx - g.vx) * ease; g.vy += (vy - g.vy) * ease
      g.x = p.x; g.y = p.y
      g.pace = Math.min(1, Math.hypot(g.vx, g.vy) / 110)
      g.way += moved
      const feet = { x: p.x, y: p.y + 17 }, wet = themeOf(p.kind).wet
      if (was < 0.12 && g.pace >= 0.12) this.dust(feet, 6, 70) // pushing off
      if (moved < 0.01) continue
      if (!calm.matches && (g.since += moved) >= 13) {
        g.since = 0; g.side = -g.side
        const a = Math.atan2(vy, vx), off = { x: p.x - Math.sin(a) * 7 * g.side, y: p.y + 14 + Math.cos(a) * 7 * g.side }
        if (wet) this.ring(off, 15, '#a8dcff80', 0.7)
        else { this.add({ kind: 'print', ...off, col: '#0000004d', life: 2.2, size: 4.5, turn: a }); this.dust(off, 2, 26) }
        this.add({ kind: 'ghost', x: p.x, y: p.y, col: sideCol(p.side), life: 0.28, size: 20 })
      }
    }
  }

  private herd(m: Match, dt: number) {
    for (const u of m.units) {
      let s = this.units.get(u)
      if (!s) {
        this.units.set(u, (s = { born: this.clock, x: u.x, y: u.y, way: 0, step: 0 }))
        const big = u.r >= m.cfg.heavy
        this.ring(u, u.r + 26, sideCol(u.side), 0.5)
        this.spray(u, sideCol(u.side), big ? 26 : 12, big ? 230 : 150, big ? 5 : 3.5)
        this.dust({ x: u.x, y: u.y + u.r * 0.7 }, big ? 12 : 5, big ? 110 : 60)
        if (big) this.kick = Math.max(this.kick, 0.5)
      }
      const moved = Math.hypot(u.x - s.x, u.y - s.y)
      if (!u.fly && moved > Math.max(70, u.r * 2)) s.born = this.clock // respawned, so it pops up again
      else if (u.fly) { if (u.fly.far > 60 && Math.random() < dt * 40) this.dust(u, 1, 20) }
      else {
        s.way += moved
        const step = Math.floor(s.way / (u.r * 0.62 * Math.PI))
        if (step !== s.step && moved > 0) { // a foot comes down
          s.step = step
          const big = u.r >= m.cfg.heavy
          this.dust({ x: u.x, y: u.y + u.r * 0.8 }, big ? 5 : 1, big ? 55 : 20)
          if (big) this.kick = Math.max(this.kick, 0.1)
        }
        if (u.spells.fast && moved > 0 && Math.random() < dt * 30) this.add({ kind: 'ghost', x: u.x, y: u.y, col: u.spells.fast.col, life: 0.35, size: u.r })
      }
      s.x = u.x; s.y = u.y
    }
  }

  /** Reacts to whatever the match has just put up for show */
  private listen(m: Match) {
    const { fx } = m, fresh = <T extends object>(l: T[]) => l.filter((e) => !this.heard.has(e) && !!this.heard.add(e))
    for (const c of fresh(fx.casts)) this.landed(m, c)
    for (const b of fresh(fx.bursts)) {
      if (b.icon && !b.dead) { // a meteor
        this.spray(b, '#ff8a3d', 44, 330, 6, 0.8); this.spray(b, '#ffe08a', 20, 200, 4, 0.6); this.dust(b, 16, 130, '#3a2a22aa')
        this.ring(b, b.r + 20, '#ffd454', 0.5); this.ring(b, b.r + 50, '#ff6b3d', 0.7, 0.06)
        for (let i = 0; i < 7; i++) this.add({ kind: 'crack', x: b.x, y: b.y, col: '#1a0f0acc', life: 3, size: b.r * rand(0.6, 1), turn: (i / 7) * 6.28 + rand(-0.3, 0.3) })
      } else if (b.dead) { this.spray(b, '#ffd454', 16, 190, 4, 0.6); this.dust(b, 8, 70); this.ring(b, b.r + 22, '#ffd454') }
      else { const big = b.r > 30; this.spray(b, big ? '#ffe08a' : '#fff', big ? 20 : 8, big ? 280 : 170, big ? 5 : 3, 0.4); if (big) this.ring(b, 50, '#fff', 0.3) }
    }
    for (const r of fresh(fx.rings)) {
      const col = sideCol(r.side)
      if (r.t > 0.4) { // a shockwave going off
        const R = m.cfg.blast.radius
        this.ring(r, R, '#fff', 0.35); this.ring(r, R + 14, col, 0.55, 0.05); this.ring(r, R * 0.7, col, 0.5, 0.1)
        for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28; this.add({ kind: 'streak', x: r.x + Math.cos(a) * 20, y: r.y + Math.sin(a) * 20, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, col, life: 0.35, size: 5, drag: 3 }) }
        this.dust(r, 14, 190); this.kick = Math.max(this.kick, 0.7)
      } else this.spray(r, '#d9ceff', 20, 220, 4) // a hit glancing off a shield
    }
    for (const p of fresh(fx.puffs)) if (p.icon?.startsWith('+')) { // mana, drawn to whoever picked it up
      const w = dist(p, m.you) < dist(p, m.foe) ? m.you : m.foe
      for (let i = 0; i < 4; i++) this.add({ kind: 'icon', x: p.x, y: p.y, from: { x: p.x + rand(-14, 14), y: p.y + rand(-4, 20) }, to: w, col: '#5fd0ff', life: 0.22 + i * 0.05, size: 5 })
    }
    for (const who of ['you', 'foe'] as const) {
      const p = m[who], old = this.was[who]
      if (p.shield > 0 && old.shield <= 0) { this.ring(p, 52, '#d9ceff', 0.4); this.ring(p, 40, '#fff', 0.25); this.spray(p, '#b9a5ff', 18, 170, 3.5) }
      if (p.shield <= 0 && old.shield > 0) this.spray({ x: p.x, y: p.y }, '#b9a5ff', 22, 130, 4, 0.6)
      old.shield = p.shield
      // Gathering up for a shockwave
      if (p.blastIn > 0 && !calm.matches) for (let i = 0; i < 2; i++) { const a = rand(0, 7), R = rand(50, 80); this.add({ kind: 'dot', x: p.x + Math.cos(a) * R, y: p.y + Math.sin(a) * R, vx: -Math.cos(a) * R * 3.4, vy: -Math.sin(a) * R * 3.4, col: '#fff', life: 0.26, size: 3 }) }
    }
    for (const b of m.rollers) if (!calm.matches) this.dust({ x: b.x + rand(-b.r, b.r), y: b.y + b.r * b.side * 0.8 }, 1, 40, '#b9ad9c77')
  }

  /** A spell went off. Says what it did, and shows it happening to everything it touched */
  private landed(m: Match, { side, spell: s, from, to }: Match['fx']['casts'][number]) {
    const p = wizardOf(m, side), far = m[side === 1 ? 'foe' : 'you'], half = 270 - side * 95
    this.banner = { title: `${s.icon} ${s.name}!`, sub: side === 1 ? briefSpell(s) : `Rival's spell`, col: s.col, side, t: 1.7 }
    this.spray(from, s.col, 30, 260, 4.5, 0.6); this.ring(from, 60, s.col, 0.5); this.ring(from, 90, s.col, 0.7, 0.08)
    if (s.effect !== 'meteor') to.forEach((u, i) => this.send(from, u, s.col, s.icon, Math.min(0.25, i * 0.04)))
    switch (s.effect) {
      case 'fear': // the roar rolls up the field
        for (let i = 0; i < 5; i++) this.ring(from, 130 + i * 75, s.col, 0.8, i * 0.09)
        this.kick = Math.max(this.kick, 0.8)
        break
      case 'quake':
        for (let i = 0; i < 12; i++) this.add({ kind: 'crack', x: rand(40, 320), y: half + rand(-90, 90), col: '#0d0a08cc', life: s.time + 0.6, size: rand(28, 60), turn: rand(0, 6.28) })
        for (let i = 0; i < 14; i++) this.dust({ x: rand(20, 340), y: half + rand(-110, 110) }, 2, 60, '#b9ad9c88')
        break
      case 'steal': for (let i = 0; i < 9; i++) this.send({ x: far.x + rand(-14, 14), y: far.y + rand(-14, 14) }, p, '#5fd0ff', '🪙', i * 0.06); break
      case 'bounty': for (const g of m.shards) if (g.side === side && g.age < 4 && g.x > 0 && g.x < ARENA.w) this.send(from, g, s.col); break
      case 'decoy': this.dust({ x: from.x, y: 270 + side * 45 + 16 }, 14, 110); this.ring({ x: from.x, y: 270 + side * 45 }, 70, s.col, 0.6); break
      case 'boulder': this.dust(from, 14, 130); this.kick = Math.max(this.kick, 0.4)
    }
  }

  /** What lies on the ground goes under the creatures, the rest over them */
  draw(x: CanvasRenderingContext2D, layer: 'under' | 'over') {
    x.save()
    x.lineCap = 'round'
    for (const b of this.bits) {
      if (b.t < 0 || (b.kind === 'print' || b.kind === 'ghost' || b.kind === 'crack') !== (layer === 'under')) continue
      const k = clamp(b.t / b.life, 0, 1), left = 1 - k
      x.globalAlpha = b.to ? 1 : b.kind === 'ghost' ? left * 0.28 : Math.min(1, left * 1.6)
      x.fillStyle = x.strokeStyle = b.col
      x.beginPath()
      if (b.kind === 'ring') { x.lineWidth = 1 + 6 * left; x.arc(b.x, b.y, b.size * (1 - left ** 3), 0, 7); x.stroke() }
      else if (b.kind === 'streak') { x.lineWidth = b.size * 0.7 * left + 0.5; x.moveTo(b.x, b.y); x.lineTo(b.x - b.vx * 0.05, b.y - b.vy * 0.05); x.stroke() }
      else if (b.kind === 'print') { x.ellipse(b.x, b.y, b.size, b.size * 0.6, b.turn!, 0, 7); x.fill() }
      else if (b.kind === 'crack') {
        const grow = Math.min(1, b.t * 7), a = b.turn!
        x.lineWidth = 3.5 * Math.min(1, left * 3); x.moveTo(b.x, b.y)
        for (let i = 1; i <= 4; i++) { const d = (b.size * grow * i) / 4, w = a + (i % 2 ? 0.28 : -0.22); x.lineTo(b.x + Math.cos(w) * d, b.y + Math.sin(w) * d) }
        x.stroke()
      } else if (b.icon) { x.font = `${b.size}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(b.icon, b.x, b.y) }
      else { x.arc(b.x, b.y, b.kind === 'ghost' ? b.size * (0.6 + 0.4 * left) : Math.max(0.3, b.size * (b.to ? 1 : left)), 0, 7); x.fill() }
    }
    x.restore()
  }
}
export { spring }
