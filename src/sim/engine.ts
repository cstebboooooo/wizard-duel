// The rules of the duel. No DOM, no drawing, no globals: everything hangs off a Match, so it can run headless too.
// Ported from the original single-file game; test/golden.test.ts checks the two still agree frame by frame.
import { type Config, pushDistance, rivalOf, summonTime, windupTime, type WizardName } from './config'
import { type CardStats, type Cheats, type Match, NO_CHEATS, type Order, type Point, type Shard, type Side, type SideStats, type Unit, type Wizard } from './types'

export const ARENA = { w: 360, h: 540 }

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
/** Space between two edges, 0 when touching */
export const gap = (a: Point & { r: number }, b: Point & { r: number }) => dist(a, b) - a.r - b.r
/** Shows halves as ½ */
export const num = (n: number) => (n % 1 ? (n > 1 ? Math.floor(n) : '') + '½' : '' + n)

const flightTime = (d: number) => 0.2 + d / 330
const isUnit = (o: Unit | Wizard): o is Unit => 'max' in o

// ---- Setting up ----
const emptyStats = (): SideStats => ({
  toWizard: 0, toCreatures: 0, hitsShielded: 0, hitsArmored: 0, misses: 0, kills: 0,
  manaSpent: 0, manaGathered: 0, manaTrickled: 0, shields: 0, blasts: 0, spells: 0, byCard: {},
})

function wizard(cfg: Config, kind: WizardName, side: Side, mana: number, auto: boolean): Wizard {
  return {
    kind, side, auto, r: 22, x: 180, y: side === 1 ? 440 : 100, hp: cfg.wizardHp, maxHp: cfg.wizardHp, mana,
    shield: 0, casting: null, next: null, blastIn: 0, hurtT: 0, cd: { shield: 0, blast: 0, spell: 0 }, shardIn: 2,
    ai: { think: 0, want: null },
  }
}

export interface MatchOptions { rng?: () => number; cheats?: Cheats; /** Let the computer play your side too */ autoYou?: boolean }

export function createMatch(cfg: Config, hero: WizardName, { rng = Math.random, cheats = NO_CHEATS, autoYou = false }: MatchOptions = {}): Match {
  return {
    cfg, cheats, rng,
    you: wizard(cfg, hero, 1, cfg.startMana.you, autoYou),
    foe: wizard(cfg, rivalOf(hero), -1, cfg.startMana.foe, true),
    units: [], shards: [], winner: null, clock: 0, freeze: 0,
    fx: { puffs: [], rings: [], bursts: [], losses: [], flash: null, shake: 0 },
    stats: { you: emptyStats(), foe: emptyStats(), timeline: [] },
    nextId: 1,
  }
}

export const defOf = (m: Match, p: Wizard) => m.cfg.wizards[p.kind]
export const wizardOf = (m: Match, side: Side) => (side === 1 ? m.you : m.foe)
export const statsOf = (m: Match, side: Side) => (side === 1 ? m.stats.you : m.stats.foe)
export const army = (m: Match, p: Wizard) => m.units.filter((u) => u.side === p.side && u.hp > 0)
export const costOf = (m: Match, p: Wizard, what: Order) => (what === 'spell' ? defOf(m, p).spell.cost : defOf(m, p).cards[what].cost)

function cardStats(m: Match, side: Side, name: string): CardStats {
  return (statsOf(m, side).byCard[name] ??= { summoned: 0, lost: 0, kills: 0, toWizard: 0, toCreatures: 0 })
}

// ---- Actions ----
// Mana is paid up front, then the magic circle has to fill before anything happens
function begin(m: Match, p: Wizard, cost: number, casting: Wizard['casting']) {
  p.mana -= cost
  statsOf(m, p.side).manaSpent += cost
  p.casting = casting
  return true
}

export function summon(m: Match, p: Wizard, index: number): boolean {
  const c = defOf(m, p).cards[index]
  if (!c || m.winner || p.casting || p.mana < c.cost) return false
  const r = c.size, y = p.y - p.side * (p.r + r)
  const at = { x: clamp(p.x + m.rng() * 30 - 15, r, 360 - r), y: p.side === 1 ? Math.max(y, 270 + r) : Math.min(y, 270 - r) }
  return begin(m, p, c.cost, { what: index, at, r, icon: c.icon, col: p.side === 1 ? '#9db8ff' : '#ff8d99', t: 0, time: summonTime(m.cfg, c.cost) })
}

export function cast(m: Match, p: Wizard): boolean {
  const s = defOf(m, p).spell
  if (m.winner || p.casting || p.mana < s.cost || p.cd.spell > 0 || !army(m, p).length) return false
  return begin(m, p, s.cost, { what: 'spell', r: 34, icon: s.icon, col: s.col, t: 0, time: m.cfg.cast.spell })
}

/** Puts a creature on the field at once. Dev mode uses this directly */
export function spawn(m: Match, side: Side, kind: WizardName, index: number, at: Point): Unit {
  const c = m.cfg.wizards[kind].cards[index]
  const u: Unit = {
    id: m.nextId++, name: c.name, icon: c.icon, dmg: c.dmg, walk: c.walk, r: c.size, armor: c.armor, plates: c.armor, arms: c.arms,
    grab: [], hp: c.hp, max: c.hp, ghost: c.hp, ghostT: 0, wait: m.cfg.attackGap / c.speed, cd: 0, fast: 0, tough: 0, swing: 0, hitT: 0,
    fly: null, target: null, reel: null, side, x: at.x, y: at.y,
  }
  m.units.push(u)
  cardStats(m, side, c.name).summoned++
  m.fx.puffs.push({ ...at, t: 0.4 })
  if (c.size >= m.cfg.heavy) {
    m.fx.shake = 0.5
    m.fx.flash = { text: c.icon + ' ' + c.name + '!', col: side === 1 ? '#9db8ff' : '#ff6b7d', t: 1 }
  }
  return u
}

function finishCast(m: Match, p: Wizard, c: NonNullable<Wizard['casting']>) {
  if (c.what !== 'spell') return void spawn(m, p.side, p.kind, c.what, c.at!)
  const s = defOf(m, p).spell, on = army(m, p), stats = statsOf(m, p.side)
  if (!on.length) { // nobody left to help, so the mana comes back
    p.mana = Math.min(m.cfg.manaCap, p.mana + s.cost)
    stats.manaSpent -= s.cost
    return
  }
  p.cd.spell = s.cooldown
  for (const o of on) o[s.effect] = s.time
  stats.spells++
  m.fx.flash = { text: s.icon + ' ' + s.name + '!', col: s.col, t: 1 }
}

/** A player's button. A tap during a cast lines up what comes next, and a second tap takes it back */
export function order(m: Match, p: Wizard, what: Order) {
  if (p.casting) {
    if (!m.winner) p.next = p.next === what ? null : what
  } else if (what === 'spell') cast(m, p)
  else summon(m, p, what)
}

export function shield(m: Match, p: Wizard): boolean {
  if (m.winner || p.cd.shield > 0) return false
  p.shield = m.cfg.shield.time
  p.cd.shield = m.cfg.shield.cooldown
  statsOf(m, p.side).shields++
  return true
}

export function blast(m: Match, p: Wizard): boolean {
  if (m.winner || p.cd.blast > 0) return false
  p.cd.blast = m.cfg.blast.cooldown
  p.blastIn = m.cfg.blast.windup
  statsOf(m, p.side).blasts++
  return true
}

function release(m: Match, p: Wizard) {
  const b = m.cfg.blast
  m.fx.rings.push({ x: p.x, y: p.y, t: 0.6, side: p.side })
  m.fx.shake = Math.max(m.fx.shake, 0.3)
  for (const u of m.units)
    if (u.side !== p.side && u.hp > 0 && !u.fly && dist(u, p) - u.r <= b.radius && hurt(m, u, b.dmg, 'Shockwave')) knock(m, u, p, b.push)
}

/** Returns whether any damage got through */
function hurt(m: Match, o: Unit | Wizard, dmg: number, by: string): boolean {
  const own = statsOf(m, o.side), enemy: Side = o.side === 1 ? -1 : 1
  if (!isUnit(o) && o.shield > 0) {
    own.hitsShielded++
    m.fx.rings.push({ x: o.x, y: o.y, t: 0.3, side: o.side })
    return false
  }
  if (isUnit(o) && o.armor > 0) {
    o.armor--
    own.hitsArmored++
    o.hitT = 0.25
    m.fx.puffs.push({ x: o.x, y: o.y - o.r, t: 0.6, icon: '🛡️' })
    return false
  }
  if (!isUnit(o) && o.side === 1 && m.cheats.invincible) return true
  const loss = dmg / (isUnit(o) && o.tough > 0 ? 2 : 1), dealt = clamp(loss, 0, Math.max(0, o.hp)), killed = o.hp > 0 && o.hp <= loss
  o.hp -= loss
  const theirs = statsOf(m, enemy), card = cardStats(m, enemy, by), key = isUnit(o) ? 'toCreatures' : 'toWizard'
  theirs[key] += dealt
  card[key] += dealt
  if (isUnit(o)) {
    if (killed) {
      theirs.kills++
      card.kills++
      cardStats(m, o.side, o.name).lost++
    }
    o.ghostT = 0.7
    o.hitT = 0.25
  } else {
    o.hurtT = 0.4
    m.fx.losses.push({ x: o.x, y: o.y - 30 * o.side, t: 1.2, text: '-' + num(loss) })
  }
  return true
}

// A creature that survives a hit is thrown straight away from whoever hit it, keeping its health and everything else.
// One already rearing back to strike finishes its blow first, so small ones can't keep a giant from ever landing a hit
function knock(m: Match, u: Unit, from: Point, far: number) {
  if (u.hp <= 0) return void m.fx.bursts.push({ x: u.x, y: u.y, t: 0.9, time: 0.9, r: u.r, icon: u.icon, dead: true })
  if (u.swing > 0) {
    if (!u.reel || far > u.reel.far) u.reel = { from: { x: from.x, y: from.y }, far }
    return
  }
  u.reel = null
  u.grab = []
  const d = dist(u, from), a = d ? (u.x - from.x) / d : 0, b = d ? (u.y - from.y) / d : u.side
  const to = { x: clamp(u.x + a * far, u.r, 360 - u.r), y: clamp(u.y + b * far, 75, 465) }
  far = dist(u, to) // the arena's edge stops a throw
  u.fly = { x: u.x, y: u.y, t: 0, far, time: flightTime(far), tx: to.x, ty: to.y }
}

// ---- Gathering mana ----
function spawnShards(m: Match, p: Wizard) {
  const g = defOf(m, p).gather, y0 = p.side === 1 ? 320 : 55, mine = m.shards.filter((s) => s.side === p.side)
  p.shardIn = g.every
  if (g.style === 'fossil') {
    if (mine.length >= g.max) return
    // Keep fossils apart, so grabbing one doesn't mean treading on another
    let spot: Point, tries = 0
    do spot = { x: 30 + m.rng() * 300, y: y0 + m.rng() * 165 }
    while (++tries < 20 && [p, ...mine].some((o) => dist(o, spot) < 75))
    m.shards.push({ id: m.nextId++, ...spot, side: p.side, value: 1, age: 0 })
  } else {
    const way = m.rng() < 0.5 ? 1 : -1, y = y0 + 35 + m.rng() * 95
    for (let i = 0; i < g.size; i++)
      m.shards.push({
        id: m.nextId++, x: (way === 1 ? -15 : 375) - way * i * 24, y, row: y + (i % 2 ? 22 : -22) * (i ? 1 : 0),
        side: p.side, value: 1, age: i * 0.5, vx: way * g.swim,
      })
  }
}

function gather(m: Match, p: Wizard, dt: number) {
  const g = defOf(m, p).gather
  if ((p.shardIn -= dt) <= 0) spawnShards(m, p)
  m.shards = m.shards.filter((s) => {
    if (s.side !== p.side) return true
    s.age += dt
    if (s.vx) {
      s.x += s.vx * dt
      s.y = s.row! + Math.sin(s.age * 3) * 9
      if (s.vx > 0 ? s.x > 380 : s.x < -20) return false
    } else if (g.style === 'fossil') {
      s.value = Math.min(g.top, 1 + Math.floor(s.age / g.grow))
      if (m.units.some((u) => u.side !== p.side && u.hp > 0 && !u.fly && dist(u, s) < u.r + 6)) {
        m.fx.puffs.push({ x: s.x, y: s.y, t: 0.4 })
        return false
      }
    }
    if (p.mana >= m.cfg.manaCap || dist(s, p) > m.cfg.pickup) return true
    statsOf(m, p.side).manaGathered += Math.min(s.value, m.cfg.manaCap - p.mana)
    p.mana += s.value
    m.fx.puffs.push({ x: s.x, y: s.y - 14, t: 0.6, icon: '+' + s.value, size: 18 })
    return false
  })
}

// ---- The computer wizard ----
/** Where it should head for mana, or nothing to stay put. `short` is how much mana it still needs */
function forage(m: Match, p: Wizard, speed: number, short: number): Point | null | undefined {
  const g = defOf(m, p).gather, mine = m.shards.filter((s) => s.side === p.side && s.x > 5 && s.x < 355)
  if (p.mana >= m.cfg.manaCap || !mine.length) return null
  const near = (list: Shard[]): Shard | undefined => list.sort((a, b) => dist(p, a) - dist(p, b))[0]
  if (g.style === 'school') {
    const s = near(mine)!, lead = dist(p, s) / speed
    return { x: clamp(s.x + (s.vx ?? 0) * lead, 22, 338), y: s.y }
  }
  // Takes fossils that are full grown, about to be trampled, or just enough for what it wants
  return near(mine.filter((s) => s.value >= g.top || (short > 0 && s.value >= short) || m.units.some((u) => u.side !== p.side && dist(u, s) < u.r + 55)))
}

function autoplay(m: Match, p: Wizard, dt: number) {
  const speed = m.cfg.walk.foe, { ai } = p
  const goal = forage(m, p, speed, ai.want === null ? 0 : costOf(m, p, ai.want) - p.mana)
  if (goal) {
    const d = dist(p, goal) || 1
    walk(p, (goal.x - p.x) / d, (goal.y - p.y) / d, speed, dt)
  }
  ai.think += dt
  if (ai.think < m.cfg.aiThink) return
  ai.think = 0
  const danger = m.units.filter((u) => u.side !== p.side && u.hp > 0).map((u) => gap(u, p))
  if (danger.some((d) => d < 40) && !blast(m, p) && danger.some((d) => d < 10)) shield(m, p)
  // Only considers its spell with 2+ creatures out, and gives up on a spell it can't use
  const ready = p.cd.spell <= 0 && army(m, p).length > 1
  if (ai.want === 'spell' && !ready) ai.want = null
  if (p.casting) return
  if (ai.want === null) {
    const cards: Order[] = defOf(m, p).cards.map((_, i) => i), picks: Order[] = ready ? [...cards, 'spell'] : cards
    ai.want = picks[Math.floor(m.rng() * picks.length)]
  }
  if (ai.want === 'spell' ? cast(m, p) : summon(m, p, ai.want)) ai.want = null
}

// ---- Each moment of play ----
function walk(p: Wizard, a: number, b: number, speed: number, dt: number) {
  const l = Math.max(1, Math.hypot(a, b))
  p.x = clamp(p.x + (a / l) * speed * dt, 22, 338)
  p.y = p.side === 1 ? clamp(p.y + (b / l) * speed * dt, 312, 495) : clamp(p.y + (b / l) * speed * dt, 45, 228)
}

function effects(m: Match, dt: number) {
  const { fx } = m, live = <T extends { t: number }>(l: T[]) => l.filter((e) => (e.t -= dt) > 0)
  fx.puffs = live(fx.puffs)
  fx.rings = live(fx.rings)
  fx.bursts = live(fx.bursts)
  fx.losses = live(fx.losses)
  fx.shake = Math.max(0, fx.shake - dt)
  if (fx.flash && (fx.flash.t -= dt) <= 0) fx.flash = null
  for (const p of [m.you, m.foe]) p.hurtT -= dt
  for (const u of m.units) {
    u.hitT -= dt
    if ((u.ghostT -= dt) <= 0) u.ghost = u.hp
  }
}

function sample(m: Match) {
  const at = (p: Wizard, s: SideStats) => ({ hp: Math.max(0, p.hp), dealt: s.toWizard + s.toCreatures, mana: p.mana })
  m.stats.timeline.push({ t: m.clock, you: at(m.you, m.stats.you), foe: at(m.foe, m.stats.foe) })
}

const STILL: Point = { x: 0, y: 0 }

/** Moves the whole match on by dt seconds (keep dt at .05 or less). `move` is the direction the player is pushing */
export function step(m: Match, dt: number, move: Point = STILL) {
  const { cfg, you, foe } = m
  effects(m, dt)
  if (m.winner || (m.freeze -= dt) > 0) return // a blow holds the whole fight still for an instant
  if (m.clock >= m.stats.timeline.length) sample(m)
  m.clock += dt
  if (!you.auto) walk(you, move.x, move.y, cfg.walk.you, dt)
  if (m.cheats.infiniteMana) you.mana = cfg.manaCap
  if (m.cheats.noCooldowns) you.cd = { shield: 0, blast: 0, spell: 0 }
  for (const p of [you, foe]) {
    const had = p.mana
    p.mana += dt / cfg.trickle
    statsOf(m, p.side).manaTrickled += Math.max(0, Math.min(cfg.manaCap, p.mana) - had)
    if (p.blastIn > 0 && (p.blastIn -= dt) <= 0) release(m, p)
    if (p.casting && (p.casting.t += dt) >= p.casting.time) {
      const done = p.casting, next = p.next
      p.casting = p.next = null
      finishCast(m, p, done)
      if (next !== null) next === 'spell' ? cast(m, p) : summon(m, p, next)
    }
    p.shield -= dt
    p.cd.shield -= dt
    p.cd.blast -= dt
    p.cd.spell -= dt
    gather(m, p, dt)
    p.mana = Math.min(cfg.manaCap, p.mana)
  }
  for (const p of [you, foe]) if (p.auto && !(p === foe && m.cheats.idleFoe)) autoplay(m, p, dt)
  advance(m, dt)
  fight(m, dt)
  m.units = m.units.filter((u) => u.hp > 0)
  if (foe.hp <= 0) m.winner = 'you'
  else if (you.hp <= 0) m.winner = 'foe'
  if (m.winner) sample(m)
}

// Creatures in the air keep flying, the rest walk at the nearest enemy
function advance(m: Match, dt: number) {
  const { cfg, fx, you, foe } = m
  for (const u of m.units) {
    u.cd -= dt
    u.fast -= dt
    u.tough -= dt
    if (u.fly) {
      const f = u.fly, k = Math.min(1, (f.t += dt) / f.time)
      u.x = f.x + (f.tx - f.x) * k
      u.y = f.y + (f.ty - f.y) * k
      if (k === 1) {
        u.fly = null
        if (f.far > 60) fx.puffs.push({ x: u.x, y: u.y + u.r * 0.6, t: 0.4 })
        if (u.r >= cfg.heavy && f.far > 60) fx.shake = Math.max(fx.shake, 0.25)
      }
      continue
    }
    if (u.swing > 0 || u.hp <= 0) continue
    let t: Unit | Wizard = u.side === 1 ? foe : you, best = cfg.sight
    for (const o of m.units)
      if (o.side !== u.side && o.hp > 0 && !o.fly && dist(u, o) < best) {
        t = o
        best = dist(u, o)
      }
    const d = dist(u, t) || 1, go = u.walk * (u.fast > 0 ? 2 : 1) * dt
    u.target = t
    if (gap(u, t) > 0) {
      u.x += ((t.x - u.x) / d) * go
      u.y += ((t.y - u.y) / d) * go
    }
  }
}

// First a creature rears back, then its blow lands. Blows that land together all count
function fight(m: Match, dt: number) {
  const { cfg, fx } = m
  const struck = new Map<Unit | Wizard, Unit>(), landed: Unit[] = [], home: Unit[] = [], fighters = m.units.filter((u) => u.hp > 0 && !u.fly)
  for (const u of fighters) {
    if (u.swing > 0) {
      if ((u.swing -= dt) <= 0) landed.push(u)
    } else if (u.cd <= 0 && u.target && gap(u, u.target) <= 0) {
      u.swing = windupTime(cfg, u.r)
      u.cd = u.wait
    }
  }
  for (const u of landed) {
    const t = u.target!, enemy = u.side === 1 ? m.foe : m.you
    const hit = [...fighters, enemy]
      .filter((o) => o.side !== u.side && gap(u, o) <= cfg.reach)
      .sort((a, b) => Number(b === t) - Number(a === t) || gap(u, a) - gap(u, b))
      .slice(0, u.arms)
    u.grab = hit.map((o) => ({ x: o.x, y: o.y }))
    if (!hit.length) {
      if ((isUnit(t) && t.fly) || t.hp <= 0) u.cd = 0.4 // someone else got there first, so it can go again soon
      else {
        statsOf(m, u.side).misses++
        fx.losses.push({ x: u.x, y: u.y - u.r, t: 0.8, text: 'Miss', col: '#c9d4ee' })
      }
    }
    if (hit.includes(enemy)) home.push(u) // one hit on a wizard, shielded or not, and it starts over
    const heavy = u.r >= cfg.heavy
    for (const o of hit) {
      const d = dist(u, o) || 1, t = heavy ? 0.6 : 0.4
      fx.bursts.push({ x: o.x + ((u.x - o.x) / d) * o.r * 0.7, y: o.y + ((u.y - o.y) / d) * o.r * 0.7, t, time: t, r: heavy ? 46 : 24 })
      if (hurt(m, o, u.dmg, u.name) && !(struck.has(o) && struck.get(o)!.r >= u.r)) struck.set(o, u) // the biggest attacker decides the throw
      m.freeze = Math.max(m.freeze, heavy ? cfg.hitstop.heavy : cfg.hitstop.light)
      fx.shake = Math.max(fx.shake, heavy ? 0.6 : 0.12)
    }
  }
  const throws = fighters.filter((u) => struck.has(u)).map((u) => {
    const by = struck.get(u)!
    return { u, from: { x: by.x, y: by.y }, far: pushDistance(cfg, by.r) }
  })
  for (const u of home) if (u.hp > 0) knock(m, u, { x: u.x, y: u.y - u.side }, 400)
  for (const t of throws) if (!t.u.fly) knock(m, t.u, t.from, t.far)
  for (const u of fighters) if (u.reel && u.swing <= 0 && !u.fly && u.hp > 0) knock(m, u, u.reel.from, u.reel.far)
}
