// The rules of the duel. No DOM, no drawing, no globals: everything hangs off a Match, so it can run headless too.
import { type CardDef, type Config, pushDistance, type SpellDef, type SpellEffect, castTime, surpriseFor, windupTime, type WizardName } from './config'
import { type CardStats, type Cheats, type Held, type Match, NO_CHEATS, type Order, type Point, type Shard, type Side, type SideStats, spellIndex, type Unit, type Wizard } from './types'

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
    shield: 0, casting: null, queue: [], blastIn: 0, hurtT: 0, raidT: 0, cd: { whack: 0, blast: 0, spells: cfg.wizards[kind].spells.map(() => 0) }, shardIn: 2,
    ai: { think: 0, want: null, guard: false },
  }
}

export interface MatchOptions { /** Random if left out */ rival?: WizardName; rng?: () => number; cheats?: Cheats; /** Let the computer play your side too */ autoYou?: boolean }

export function createMatch(cfg: Config, hero: WizardName, { rng = Math.random, rival = surpriseFor(hero, rng), cheats = NO_CHEATS, autoYou = false }: MatchOptions = {}): Match {
  return {
    cfg, cheats, rng,
    you: wizard(cfg, hero, 1, cfg.startMana.you, autoYou),
    foe: wizard(cfg, rival, -1, cfg.startMana.foe, true),
    units: [], shards: [], rollers: [], winner: null, clock: 0, freeze: 0,
    fx: { puffs: [], rings: [], bursts: [], swats: [], losses: [], casts: [], flash: null, shake: 0 },
    stats: { you: emptyStats(), foe: emptyStats(), timeline: [] },
    nextId: 1,
  }
}

export const defOf = (m: Match, p: Wizard) => m.cfg.wizards[p.kind]
export const wizardOf = (m: Match, side: Side) => (side === 1 ? m.you : m.foe)
export const statsOf = (m: Match, side: Side) => (side === 1 ? m.stats.you : m.stats.foe)
export const other = (m: Match, p: Wizard) => (p === m.you ? m.foe : m.you)
export const army = (m: Match, p: Wizard) => m.units.filter((u) => u.side === p.side && u.hp > 0 && !u.decoy)
export const itemOf = (cfg: Config, kind: WizardName, what: Order) => (typeof what === 'number' ? cfg.wizards[kind].cards[what] : cfg.wizards[kind].spells[spellIndex(what)])
export const costOf = (m: Match, p: Wizard, what: Order) => itemOf(m.cfg, p.kind, what).cost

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
  if (!c || m.winner || p.casting || p.shield > 0 || p.mana < c.cost) return false
  const r = c.size, y = p.y - p.side * (p.r + r)
  const at = { x: clamp(p.x + m.rng() * 30 - 15, r, 360 - r), y: p.side === 1 ? Math.max(y, 270 + r) : Math.min(y, 270 - r) }
  return begin(m, p, c.cost, { what: index, at, r, icon: c.icon, col: p.side === 1 ? '#9db8ff' : '#ff8d99', t: 0, time: castTime(m.cfg, c.cost) })
}

const HELPS = new Set<SpellEffect>(['tough', 'fast', 'frenzy', 'armor', 'grow']), HARMS = new Set<SpellEffect>(['slow', 'fear', 'whirl', 'quake', 'meteor'])

/** Why a spell would do nothing right now, in words, or '' when it would work */
export function pointless(m: Match, p: Wizard, s: SpellDef): string {
  if (HELPS.has(s.effect) && !army(m, p).length) return 'Needs a creature out'
  if (HARMS.has(s.effect) && !army(m, other(m, p)).length) return 'No enemy creatures out'
  if (s.effect === 'steal' && other(m, p).mana < 1) return 'Rival has no mana'
  return ''
}

/** The creatures a spell would land on if it went off now */
export function reached(m: Match, p: Wizard, s: SpellDef): Unit[] {
  const mine = army(m, p), theirs = army(m, other(m, p))
  if (s.effect === 'grow') return mine.length ? [mine.reduce((a, b) => (b.max > a.max ? b : a))] : []
  if (s.effect === 'meteor') return theirs.length ? [theirs.reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a))] : []
  return HELPS.has(s.effect) ? mine : HARMS.has(s.effect) ? theirs : []
}

export function cast(m: Match, p: Wizard, index: number): boolean {
  const s = defOf(m, p).spells[index]
  if (!s || m.winner || p.casting || p.shield > 0 || p.mana < s.cost || p.cd.spells[index] > 0 || pointless(m, p, s)) return false
  return begin(m, p, s.cost, { what: `s${index}`, r: 34, icon: s.icon, col: s.col, t: 0, time: castTime(m.cfg, s.cost) })
}
const use = (m: Match, p: Wizard, what: Order) => (typeof what === 'number' ? summon(m, p, what) : cast(m, p, spellIndex(what)))

const unit = (m: Match, side: Side, c: Omit<CardDef, 'cost'>, at: Point): Unit => ({
  id: m.nextId++, name: c.name, icon: c.icon, dmg: c.dmg, walk: c.walk, r: c.size, armor: c.armor, plates: c.armor, arms: c.arms,
  grab: [], hp: c.hp, max: c.hp, ghost: c.hp, ghostT: 0, wait: m.cfg.attackGap / c.speed, cd: 0, spells: {}, mend: 0, grudge: 0, trait: c.trait, traitT: 0, traitN: 0, swing: 0, hitT: 0,
  fly: null, target: null, reel: null, side, x: at.x, y: at.y,
})

/** Puts a creature on the field at once. Dev mode uses this directly */
export function spawn(m: Match, side: Side, kind: WizardName, index: number, at: Point): Unit {
  const c = m.cfg.wizards[kind].cards[index], u = unit(m, side, c, at)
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
  if (typeof c.what === 'number') return void spawn(m, p.side, p.kind, c.what, c.at!)
  const i = spellIndex(c.what), s = defOf(m, p).spells[i], stats = statsOf(m, p.side)
  if (pointless(m, p, s)) { // nothing left for it to work on, so the mana comes back
    p.mana = Math.min(m.cfg.manaCap, p.mana + s.cost)
    stats.manaSpent -= s.cost
    return
  }
  p.cd.spells[i] = s.cooldown
  stats.spells++
  m.fx.flash = { text: s.icon + ' ' + s.name + '!', col: s.col, t: 1 }
  m.fx.casts.push({ side: p.side, spell: s, from: { x: p.x, y: p.y }, to: reached(m, p, s), t: 0.5 })
  work(m, p, s)
}

/** What each spell does once its cast is done */
function work(m: Match, p: Wizard, s: SpellDef) {
  const mine = army(m, p), rival = other(m, p), theirs = army(m, rival)
  const on = (list: Unit[], time: number, power = 1) => {
    for (const u of list) u.spells[s.effect] = { left: time, power, name: s.name, icon: s.icon, col: s.col }
  }
  /** Breaks off whatever they were doing */
  const startle = () => { for (const u of theirs) { u.swing = 0; u.cd = Math.max(u.cd, 0.5) } }
  switch (s.effect) {
    case 'tough': return on(mine, s.time, s.cut)
    case 'fast': case 'frenzy': return on(mine, s.time, s.boost)
    case 'armor':
      for (const u of mine) { u.armor += s.plates; u.plates = Math.max(u.plates, u.armor) }
      return
    case 'grow': {
      const [u] = reached(m, p, s)
      u.max += s.hp
      u.hp += s.hp
      u.dmg += s.dmg
      u.r = Math.min(48, u.r + s.size)
      return void m.fx.puffs.push({ x: u.x, y: u.y - u.r, t: 1, icon: s.icon, size: 34 })
    }
    case 'slow': return on(theirs, s.time, s.drag)
    case 'fear': startle(); return on(theirs, s.time)
    case 'quake':
      startle()
      m.fx.shake = 1
      for (const u of theirs) u.armor = 0
      return on(theirs, s.time)
    case 'whirl':
      startle()
      theirs.forEach((u, i) => {
        const a = (i / theirs.length) * Math.PI * 2, d = theirs.length > 1 ? 14 : 0
        fling(u, { x: 180 + Math.cos(a) * d, y: 270 + p.side * -95 + Math.sin(a) * d })
      })
      return on(theirs, s.time)
    case 'meteor': {
      const [near] = reached(m, p, s), at = { x: near.x, y: near.y }
      m.fx.bursts.push({ ...at, t: 0.9, time: 0.9, r: s.radius, icon: s.icon })
      m.fx.shake = 0.8
      for (const u of m.units) if (u.side !== p.side && u.hp > 0 && dist(u, at) - u.r <= s.radius && hurt(m, u, s.dmg, s.name)) knock(m, u, at, 150)
      return
    }
    case 'boulder':
      return void m.rollers.push({ id: m.nextId++, side: p.side, x: p.x, y: p.y - p.side * (p.r + s.size), r: s.size, dmg: s.dmg, roll: s.roll, push: s.push, name: s.name, hit: [] })
    case 'bounty': return placeShards(m, p, s.mana, true)
    case 'steal': {
      const got = Math.min(s.mana, rival.mana)
      rival.mana -= got
      p.mana = Math.min(m.cfg.manaCap, p.mana + got)
      for (const [w, text, col] of [[rival, '-', '#ff8d99'], [p, '+', '#5fd0ff']] as const) m.fx.losses.push({ x: w.x, y: w.y - 30 * w.side, t: 1.2, text: `${text}${num(Math.floor(got * 2) / 2)} mana`, col })
      return
    }
    case 'decoy': {
      const at = { x: p.x, y: 270 + p.side * 45 }, c = { name: s.name, icon: s.icon, dmg: 0, walk: 0, hp: s.hp, size: 20, armor: 0, arms: 1, speed: 1 }
      m.units.push({ ...unit(m, p.side, c, at), decoy: { lure: s.lure, left: s.time } })
      return void m.fx.puffs.push({ ...at, t: 0.4 })
    }
  }
}

/** How many orders can wait in line */
export const QUEUE = 5
const idle = (p: Wizard) => !p.casting && !p.queue.length

/** Why a player can't ask for something right now, in a few words, or '' if they can. Being short of mana is fine: it waits */
export function refusal(m: Match, p: Wizard, what: Order): string {
  const i = spellIndex(what), cost = costOf(m, p, what)
  if (cost > m.cfg.manaCap) return 'Costs more than you can hold'
  if (i >= 0) {
    if (p.casting?.what === what || p.queue.includes(what)) return 'Already lined up'
    if (p.cd.spells[i] > 0) return `Ready in ${Math.ceil(p.cd.spells[i])}s`
    if (idle(p) && p.mana >= cost) return pointless(m, p, defOf(m, p).spells[i])
  }
  return p.queue.length >= QUEUE ? 'The line is full' : ''
}

/** A player's button. Starts it at once if possible, or else puts it in line. Returns why not, or '' */
export function order(m: Match, p: Wizard, what: Order): string {
  if (m.winner) return ''
  const why = refusal(m, p, what)
  if (!why && !(idle(p) && use(m, p, what))) p.queue.push(what)
  return why
}

/** Starts the next thing in line once there's mana for it and the shield is down. A spell with nothing to work on by then is dropped */
function serve(m: Match, p: Wizard) {
  if (p.casting || p.shield > 0 || !p.queue.length || p.mana < costOf(m, p, p.queue[0])) return
  use(m, p, p.queue.shift()!)
}

/** Whether there's enough mana to put a shield up */
export const canShield = (m: Match, p: Wizard) => p.mana >= m.cfg.shield.start

/** Keeps a shield up while it's held, there's mana for it and nothing is being cast. Runs every step */
function hold(m: Match, p: Wizard, held: boolean, dt: number) {
  const cost = m.cfg.shield.drain * dt, stats = statsOf(m, p.side), up = p.shield > 0
  // Needing more to start than to go on means an empty wizard can't live off the trickle
  if (!held || p.casting || p.mana < cost || !(up || canShield(m, p))) return void (p.shield = 0)
  if (!up) stats.shields++
  p.shield += dt
  p.mana -= cost
  stats.manaSpent += cost
}

/** What a whack would hit: the nearest enemy creature or wizard within reach */
function inReach(m: Match, p: Wizard): Unit | Wizard | undefined {
  const near = [...m.units.filter((u) => u.side !== p.side && u.hp > 0 && !u.fly), other(m, p)].filter((o) => gap(o, p) <= m.cfg.whack.reach)
  return near.length ? near.reduce((a, b) => (gap(b, p) < gap(a, p) ? b : a)) : undefined
}

/** A swing of the staff. Hurts one thing and leaves it where it stands. False while the last swing is still going */
export function whack(m: Match, p: Wizard): boolean {
  if (m.winner || p.cd.whack > 0) return false
  const o = inReach(m, p), a = o ? Math.atan2(o.y - p.y, o.x - p.x) : (-p.side * Math.PI) / 2
  p.cd.whack = m.cfg.whack.every
  m.fx.swats.push({ side: p.side, a, t: SWAT, hit: !!o })
  if (!o) return true
  m.fx.bursts.push({ x: o.x - Math.cos(a) * o.r * 0.7, y: o.y - Math.sin(a) * o.r * 0.7, t: 0.4, time: 0.4, r: 24 })
  m.fx.shake = Math.max(m.fx.shake, 0.12)
  if (hurt(m, o, m.cfg.whack.dmg, 'Whack') && isUnit(o) && o.hp <= 0) fall(m, o)
  return true
}
/** Seconds a swing stays on show */
export const SWAT = 0.28

/** Which wizards are on the rival's half */
export const raiding = (p: Wizard) => (p.side === 1 ? p.y < ARENA.h / 2 : p.y > ARENA.h / 2)

/** Enemy ground wears a wizard down. Leaving doesn't wind the timer back, so darting in and out isn't free */
function trespass(m: Match, p: Wizard, dt: number) {
  const { dmg, every } = m.cfg.raid
  if (!raiding(p) || (p.raidT += dt) < every) return
  p.raidT = 0
  if (dmg > 0) hurt(m, p, dmg, 'Enemy ground', true)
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

/** Returns whether any damage got through. `pierce` goes through a shield */
function hurt(m: Match, o: Unit | Wizard, dmg: number, by: string, pierce = false): boolean {
  const own = statsOf(m, o.side), enemy: Side = o.side === 1 ? -1 : 1
  if (!isUnit(o) && o.shield > 0 && !pierce) {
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
  const loss = dmg / ((isUnit(o) && o.spells.tough?.power) || 1), dealt = clamp(loss, 0, Math.max(0, o.hp)), killed = o.hp > 0 && o.hp <= loss
  o.hp -= loss
  const theirs = statsOf(m, enemy), card = cardStats(m, enemy, by), key = isUnit(o) ? 'toCreatures' : 'toWizard'
  theirs[key] += dealt
  card[key] += dealt
  if (isUnit(o)) {
    if (killed) {
      theirs.kills++
      card.kills++
      if (!o.decoy) cardStats(m, o.side, o.name).lost++
    } else grudge(m, o)
    o.ghostT = 0.7
    o.hitT = 0.25
    if (dealt > 0) m.fx.losses.push({ x: o.x + o.r * 0.8, y: o.y - o.r * 0.6, t: 0.8, text: '-' + (+loss.toFixed(1)), size: 13 + Math.min(9, loss * 1.5), col: o.side === 1 ? '#ffb3bb' : '#fff' })
  } else {
    o.hurtT = 0.4
    m.fx.losses.push({ x: o.x, y: o.y - 30 * o.side, t: 1.2, text: '-' + num(loss) })
  }
  return true
}

/** A creature that lived through that may hit harder from now on */
function grudge(m: Match, u: Unit) {
  const w = defOf(m, wizardOf(m, u.side)).passive
  if (w.effect !== 'grudge' || u.decoy || u.grudge >= w.top) return
  const more = Math.min(w.gain, w.top - u.grudge)
  u.grudge += more
  u.dmg += more
  m.fx.puffs.push({ x: u.x, y: u.y - u.r, t: 0.8, icon: w.icon, size: 22 })
}

/** Sends a creature through the air to a spot */
function fling(u: Unit, to: Point) {
  const far = dist(u, to)
  u.reel = null
  u.grab = []
  u.fly = { x: u.x, y: u.y, t: 0, far, time: flightTime(far), tx: to.x, ty: to.y }
}

const fall = (m: Match, u: Unit) => void m.fx.bursts.push({ x: u.x, y: u.y, t: 0.9, time: 0.9, r: u.r, icon: u.icon, dead: true })

/** Puts a creature back at its own end at once, keeping its health and everything else */
function respawn(m: Match, u: Unit) {
  m.fx.puffs.push({ x: u.x, y: u.y, t: 0.5 })
  u.x = clamp(u.x, u.r, 360 - u.r)
  u.y = u.side === 1 ? 465 : 75
  u.swing = 0
  u.target = u.reel = null
  u.grab = []
  m.fx.puffs.push({ x: u.x, y: u.y, t: 0.4 })
}

// A creature that survives a hit is thrown straight away from whoever hit it, keeping its health and everything else.
// One already rearing back to strike finishes its blow first, so small ones can't keep a giant from ever landing a hit
function knock(m: Match, u: Unit, from: Point, far: number) {
  if (u.hp <= 0) return fall(m, u)
  if (u.decoy) return // planted in the ground
  if (u.swing > 0) {
    if (!u.reel || far > u.reel.far) u.reel = { from: { x: from.x, y: from.y }, far }
    return
  }
  const d = dist(u, from), a = d ? (u.x - from.x) / d : 0, b = d ? (u.y - from.y) / d : u.side
  fling(u, { x: clamp(u.x + a * far, u.r, 360 - u.r), y: clamp(u.y + b * far, 75, 465) }) // the arena's edge stops a throw
}

// ---- Gathering mana ----
function spawnShards(m: Match, p: Wizard) {
  const g = defOf(m, p).gather, mine = m.shards.filter((s) => s.side === p.side)
  p.shardIn = g.every
  if ((g.style === 'fossil' || g.style === 'ore') && mine.length >= g.max) return
  placeShards(m, p, g.style === 'fossil' ? 1 : g.size)
}

/** Puts `mana` worth of this wizard's shards in its half. As a gift, crops come up ripe */
function placeShards(m: Match, p: Wizard, mana: number, gift = false) {
  const g = defOf(m, p).gather, y0 = p.side === 1 ? 320 : 55
  const add = (s: Omit<Shard, 'id' | 'side' | 'style'>) => m.shards.push({ id: m.nextId++, side: p.side, style: g.style, ...s })
  // Keep things that lie still apart, so taking one doesn't mean treading on another
  const open = (room: number) => {
    let spot: Point, tries = 0
    do spot = { x: 30 + m.rng() * 300, y: y0 + m.rng() * 165 }
    while (++tries < 20 && [p, ...m.shards.filter((s) => s.side === p.side)].some((o) => dist(o, spot) < room))
    return spot
  }
  switch (g.style) {
    case 'fossil':
      for (let i = 0; i < mana; i++) add({ ...open(75), value: 1, age: 0 })
      return
    case 'ore': return void add({ ...open(75), value: mana, age: 0 })
    case 'crop': {
      const wide = Math.min(36, 300 / mana), at = open(60), x = clamp(at.x - ((mana - 1) * wide) / 2, 30, 330 - (mana - 1) * wide)
      for (let i = 0; i < mana; i++) add({ x: x + i * wide, y: at.y, value: 1, age: gift ? g.ripe : 0 })
      return
    }
    case 'school': {
      const way = m.rng() < 0.5 ? 1 : -1, y = y0 + 35 + m.rng() * 95
      for (let i = 0; i < mana; i++)
        add({ x: (way === 1 ? -15 : 375) - way * i * 24, y, row: y + (i % 2 ? 22 : -22) * (i ? 1 : 0), value: 1, age: i * 0.5, vx: way * g.swim })
    }
  }
}

function gather(m: Match, p: Wizard, dt: number) {
  const g = defOf(m, p).gather
  if ((p.shardIn -= dt) <= 0) spawnShards(m, p)
  /** Either wizard can take what lies here. The owner comes first */
  const taker = (s: Shard) => [p, other(m, p)].find((w) => w.mana < m.cfg.manaCap && dist(s, w) <= m.cfg.pickup)
  const take = (p: Wizard, s: Shard, value: number) => {
    statsOf(m, p.side).manaGathered += Math.min(value, m.cfg.manaCap - p.mana)
    p.mana = Math.min(m.cfg.manaCap, p.mana + value)
    m.fx.puffs.push({ x: s.x, y: s.y - 14, t: 0.6, icon: '+' + value, size: 18 })
  }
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
    } else if (g.style === 'crop' && s.age > g.ripe + g.keep) {
      m.fx.puffs.push({ x: s.x, y: s.y, t: 0.6, icon: '🥀', size: 20 })
      return false
    }
    const w = taker(s)
    if (!w || (g.style === 'crop' && s.age < g.ripe)) return true
    if (g.style !== 'ore') return void take(w, s, s.value)
    if ((s.dug = (s.dug ?? 0) + dt) < g.dig) return true
    s.dug = 0
    take(w, s, 1)
    return --s.value > 0
  })
}

// ---- The computer wizard ----
/** Where it should head for mana, or nothing to stay put. `short` is how much mana it still needs */
function forage(m: Match, p: Wizard, speed: number, short: number): Point | null | undefined {
  const g = defOf(m, p).gather, mine = m.shards.filter((s) => s.side === p.side && s.x > 5 && s.x < 355)
  if (p.mana >= m.cfg.manaCap || !mine.length) return null
  const near = (list: Shard[]): Shard | undefined => list.sort((a, b) => dist(p, a) - dist(p, b))[0]
  if (g.style === 'ore') return near(mine)
  if (g.style === 'crop') return near(mine.filter((s) => s.age >= g.ripe)) ?? near(mine)
  if (g.style === 'school') {
    const s = near(mine)!, lead = dist(p, s) / speed
    return { x: clamp(s.x + (s.vx ?? 0) * lead, 22, 338), y: s.y }
  }
  // Takes fossils that are full grown, about to be trampled, or just enough for what it wants
  return near(mine.filter((s) => s.value >= g.top || (short > 0 && s.value >= short) || m.units.some((u) => u.side !== p.side && dist(u, s) < u.r + 55)))
}

/** One of the rival's shards worth a quick dash over the line, if the computer is healthy, short of mana and the coast is clear */
function loot(m: Match, p: Wizard, speed: number, short: number): Point | undefined {
  const g = defOf(m, other(m, p)).gather, { dmg, every } = m.cfg.raid
  if (short <= 0 || p.hp < p.maxHp * 0.4) return
  return m.shards
    .filter((s) => {
      if (s.side === p.side || s.vx || (g.style === 'crop' && s.age < g.ripe) || dist(p, s) > 200) return false
      const deep = Math.abs(s.y - ARENA.h / 2), toll = (((deep * 2) / speed + (g.style === 'ore' ? g.dig * s.value : 0)) / every) * dmg
      return toll <= s.value * 0.6 && !m.units.some((u) => u.side !== p.side && u.hp > 0 && dist(u, s) < 90)
    })
    .sort((a, b) => dist(p, a) - dist(p, b))[0]
}

/** Whether the computer would bother with a spell right now */
function worth(m: Match, p: Wizard, i: number): boolean {
  const s = defOf(m, p).spells[i], mine = army(m, p), theirs = army(m, other(m, p))
  if (!s || p.cd.spells[i] > 0 || pointless(m, p, s)) return false
  switch (s.effect) {
    case 'tough': case 'fast': case 'frenzy': case 'armor': return mine.length > 1
    case 'grow': return mine.some((u) => u.max >= 7)
    case 'slow': case 'fear': case 'whirl': case 'quake': return theirs.length > 1 || theirs.some((u) => u.r >= m.cfg.heavy)
    case 'meteor': return theirs.some((u) => dist(u, p) < 300)
    case 'boulder': return theirs.some((u) => Math.abs(u.x - p.x) < u.r + s.size - 8)
    case 'bounty': return p.mana < m.cfg.manaCap / 2
    case 'steal': return other(m, p).mana >= Math.min(s.mana, m.cfg.manaCap)
    case 'decoy': return theirs.some((u) => Math.abs(u.y - 270) < 110)
  }
}

function autoplay(m: Match, p: Wizard, dt: number) {
  const speed = m.cfg.walk.foe, { ai } = p
  const short = ai.want === null ? 0 : costOf(m, p, ai.want) - p.mana
  const goal = forage(m, p, speed, short) ?? loot(m, p, speed, short) ?? (raiding(p) ? { x: p.x, y: ARENA.h / 2 + p.side * 60 } : null)
  if (goal) {
    const d = dist(p, goal) || 1
    if (d > 6) walk(p, (goal.x - p.x) / d, (goal.y - p.y) / d, speed, dt)
  }
  ai.think += dt
  if (ai.think < m.cfg.aiThink) return
  ai.think = 0
  const danger = m.units.filter((u) => u.side !== p.side && u.hp > 0).map((u) => gap(u, p))
  if (danger.some((d) => d < 40)) blast(m, p)
  // Holds its shield up until the next decision if a blow worth stopping is on its way
  ai.guard = m.units.some((u) => u.side !== p.side && u.swing > 0 && u.dmg >= 1 && u.target === p && gap(u, p) <= m.cfg.reach)
  if (inReach(m, p)) whack(m, p)
  // Gives up on a spell once it's no longer worth casting
  if (typeof ai.want === 'string' && !worth(m, p, spellIndex(ai.want))) ai.want = null
  if (p.casting) return
  if (ai.want === null) {
    const { cards, spells } = defOf(m, p), good = spells.map((_, i) => i).filter((i) => worth(m, p, i)), any = (n: number) => Math.floor(m.rng() * n)
    ai.want = good.length && m.rng() < m.cfg.aiSpells ? `s${good[any(good.length)]}` : any(cards.length)
  }
  if (use(m, p, ai.want)) ai.want = null
}

// ---- Each moment of play ----
/** A wizard stands still while it casts */
function walk(p: Wizard, a: number, b: number, speed: number, dt: number) {
  if (p.casting) return
  const l = Math.max(1, Math.hypot(a, b))
  p.x = clamp(p.x + (a / l) * speed * dt, 22, 338)
  p.y = clamp(p.y + (b / l) * speed * dt, 45, 495)
}

function effects(m: Match, dt: number) {
  const { fx } = m, live = <T extends { t: number }>(l: T[]) => l.filter((e) => (e.t -= dt) > 0)
  fx.puffs = live(fx.puffs)
  fx.rings = live(fx.rings)
  fx.bursts = live(fx.bursts)
  fx.swats = live(fx.swats)
  fx.losses = live(fx.losses)
  fx.casts = live(fx.casts)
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

/** Moves the whole match on by dt seconds (keep dt at .05 or less). `held` is what the player is holding down */
export function step(m: Match, dt: number, held: Held = STILL) {
  const { cfg, you, foe } = m
  effects(m, dt)
  if (m.winner || (m.freeze -= dt) > 0) return // a blow holds the whole fight still for an instant
  if (m.clock >= m.stats.timeline.length) sample(m)
  m.clock += dt
  if (!you.auto) walk(you, held.x, held.y, cfg.walk.you, dt)
  if (m.cheats.infiniteMana) you.mana = cfg.manaCap
  if (m.cheats.noCooldowns) you.cd = { ...you.cd, blast: 0, spells: you.cd.spells.map(() => 0) }
  for (const p of [you, foe]) {
    const had = p.mana
    p.mana += dt / cfg.trickle
    statsOf(m, p.side).manaTrickled += Math.max(0, Math.min(cfg.manaCap, p.mana) - had)
    if (p.blastIn > 0 && (p.blastIn -= dt) <= 0) release(m, p)
    if (p.casting && (p.casting.t += dt) >= p.casting.time) {
      const done = p.casting
      p.casting = null
      finishCast(m, p, done)
    }
    hold(m, p, p.auto ? p.ai.guard && !(p === foe && m.cheats.idleFoe) : p === you && !!held.shield, dt)
    serve(m, p) // after the shield, so holding that comes before the next cast
    p.cd.whack -= dt
    p.cd.blast -= dt
    p.cd.spells = p.cd.spells.map((t) => t - dt)
    gather(m, p, dt)
    p.mana = Math.min(cfg.manaCap, p.mana)
  }
  for (const p of [you, foe]) if (p.auto && !(p === foe && m.cheats.idleFoe)) autoplay(m, p, dt)
  if (!you.auto && held.whack) whack(m, you)
  for (const p of [you, foe]) trespass(m, p, dt)
  advance(m, dt)
  rolling(m, dt)
  fight(m, dt)
  bury(m)
  if (foe.hp <= 0) m.winner = 'you'
  else if (you.hp <= 0) m.winner = 'foe'
  if (m.winner) sample(m)
}

/** Clears away the dead, and lets a passive bring something back */
function bury(m: Match) {
  const dead = m.units.filter((u) => u.hp <= 0)
  if (!dead.length) return
  m.units = m.units.filter((u) => u.hp > 0)
  for (const u of dead) {
    const { kind } = wizardOf(m, u.side), { passive, cards } = m.cfg.wizards[kind]
    if (passive.effect !== 'crumble' || u.decoy || u.name === cards[0].name) continue
    m.units.push(unit(m, u.side, { ...cards[0], hp: passive.hp, armor: 0 }, { x: u.x, y: u.y }))
  }
}

/** Boulders roll straight on, hitting every enemy creature in the way once */
function rolling(m: Match, dt: number) {
  m.rollers = m.rollers.filter((b) => {
    b.y -= b.side * b.roll * dt
    for (const u of m.units) {
      if (u.side === b.side || u.hp <= 0 || u.fly || b.hit.includes(u.id) || gap(u, b) > 0) continue
      b.hit.push(u.id)
      m.fx.shake = Math.max(m.fx.shake, 0.3)
      m.fx.bursts.push({ x: u.x, y: u.y, t: 0.5, time: 0.5, r: 40 })
      if (hurt(m, u, b.dmg, b.name)) knock(m, u, { x: b.x, y: b.y + b.side }, b.push)
    }
    return b.side === 1 ? b.y > -b.r : b.y < ARENA.h + b.r
  })
}

const sign = (m: Match, u: Unit) => void m.fx.puffs.push({ x: u.x, y: u.y - u.r, t: 0.8, icon: u.trait!.icon, size: 20 })

/** Abilities that pay out as time goes by */
function ripen(m: Match, u: Unit, dt: number) {
  const a = u.trait, p = wizardOf(m, u.side)
  if (!a || u.hp <= 0 || !('every' in a)) return
  const idle = a.effect === 'forage' ? p.mana >= m.cfg.manaCap : a.effect === 'fatten' ? u.traitN >= a.times : u.armor >= (m.cfg.wizards[p.kind].cards.find((c) => c.name === u.name)?.armor ?? 0)
  if (idle) return void (u.traitT = 0)
  if ((u.traitT += dt) < a.every) return
  u.traitT = 0
  u.traitN++
  sign(m, u)
  if (a.effect === 'forage') earn(m, p, 1)
  else if (a.effect === 'shell') u.armor++
  else { u.max++; u.hp++; u.dmg += a.dmg }
}

/** Mana a creature brings its wizard */
function earn(m: Match, p: Wizard, mana: number) {
  const got = Math.min(mana, m.cfg.manaCap - p.mana)
  if (got <= 0) return
  p.mana += got
  statsOf(m, p.side).manaGathered += got
  m.fx.puffs.push({ x: p.x, y: p.y - 30 * p.side, t: 0.8, icon: '+' + num(Math.ceil(got * 2) / 2), size: 18 })
}

/** Abilities that answer a blow that did damage */
function reply(m: Match, u: Unit, o: Unit | Wizard) {
  const a = u.trait
  if (a?.effect === 'feast' && isUnit(o) && o.hp <= 0 && u.hp > 0 && u.hp < u.max) { u.hp = Math.min(u.max, u.hp + a.heal); sign(m, u) }
  if (a?.effect === 'loot' && !isUnit(o)) { earn(m, wizardOf(m, u.side), a.mana); sign(m, u) }
  if (!isUnit(o) || o.trait?.effect !== 'spikes' || u.hp <= 0) return
  sign(m, o)
  if (hurt(m, u, o.trait.dmg, o.name) && u.hp <= 0) knock(m, u, o, 0)
}

/** Counts down a creature's spells, and heals it if its wizard's passive does that */
function tend(m: Match, u: Unit, dt: number) {
  for (const k of Object.keys(u.spells) as SpellEffect[]) if ((u.spells[k]!.left -= dt) <= 0) delete u.spells[k]
  if (u.decoy && u.hp > 0 && (u.decoy.left -= dt) <= 0) {
    u.hp = 0
    m.fx.puffs.push({ x: u.x, y: u.y, t: 0.4 })
  }
  ripen(m, u, dt)
  const w = defOf(m, wizardOf(m, u.side)).passive
  if (w.effect !== 'mend' || u.decoy || u.hp <= 0 || u.hp >= u.max) return void (u.mend = 0)
  if ((u.mend += dt) < w.every) return
  u.mend = 0
  u.hp = Math.min(u.max, u.hp + 1)
  m.fx.puffs.push({ x: u.x, y: u.y - u.r, t: 0.6, icon: '💚', size: 16 })
}
const stuck = (u: Unit) => !!(u.spells.whirl || u.spells.quake)

// Creatures in the air keep flying, the rest walk at the nearest enemy
function advance(m: Match, dt: number) {
  const { cfg, fx, you, foe } = m
  for (const u of m.units) {
    u.cd -= dt * (u.spells.frenzy?.power ?? 1)
    tend(m, u, dt)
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
    if (u.swing > 0 || u.hp <= 0 || u.decoy || stuck(u)) continue
    const pace = (u.walk * (u.spells.fast?.power ?? 1)) / (u.spells.slow?.power ?? 1)
    if (u.spells.fear) { // straight home
      u.target = null
      u.y = clamp(u.y + u.side * Math.max(pace, 40) * dt, 75, 465)
      continue
    }
    // The nearest enemy creature in sight comes first. A decoy can be seen from further off
    let t: Unit | Wizard = u.side === 1 ? foe : you, best = Infinity
    for (const o of m.units) {
      const d = dist(u, o)
      if (o.side !== u.side && o.hp > 0 && !o.fly && d < best && d < (o.decoy?.lure ?? cfg.sight)) {
        t = o
        best = d
      }
    }
    const d = dist(u, t) || 1, go = pace * dt
    u.target = t
    if (gap(u, t) > 0) {
      u.x += ((t.x - u.x) / d) * go
      u.y += ((t.y - u.y) / d) * go
    }
  }
}

/** Extra damage from running in a pack, or from a passive that preys on the hurt */
function bite(m: Match, u: Unit, o: Unit | Wizard) {
  const w = defOf(m, wizardOf(m, u.side)).passive, a = u.trait
  const pack = a?.effect === 'pack' ? Math.min(a.top, a.each * m.units.filter((f) => f !== u && f.side === u.side && f.name === u.name && f.hp > 0).length) : 0
  return pack + (w.effect === 'blood' && isUnit(o) && o.hp < o.max && o.armor <= 0 ? w.bonus : 0)
}

// First a creature rears back, then its blow lands. Blows that land together all count
function fight(m: Match, dt: number) {
  const { cfg, fx } = m
  const struck = new Map<Unit | Wizard, Unit>(), landed: Unit[] = [], home: Unit[] = [], back: Unit[] = [], fighters = m.units.filter((u) => u.hp > 0 && !u.fly)
  for (const u of fighters) {
    if (u.swing > 0) {
      if ((u.swing -= dt) <= 0) landed.push(u)
    } else if (!u.decoy && !stuck(u) && !u.spells.fear && u.cd <= 0 && u.target && gap(u, u.target) <= 0) {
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
    const heavy = u.r >= cfg.heavy
    for (const o of hit) {
      const d = dist(u, o) || 1, t = heavy ? 0.6 : 0.4
      fx.bursts.push({ x: o.x + ((u.x - o.x) / d) * o.r * 0.7, y: o.y + ((u.y - o.y) / d) * o.r * 0.7, t, time: t, r: heavy ? 46 : 24 })
      const through = hurt(m, o, u.dmg + bite(m, u, o), u.name)
      if (o === enemy) (through ? back : home).push(u) // one hit on a wizard and it starts over: respawned if it hurt, thrown if Shield stopped it
      if (through) {
        reply(m, u, o)
        if (!(struck.has(o) && struck.get(o)!.r >= u.r)) struck.set(o, u) // the biggest attacker decides the throw
      }
      m.freeze = Math.max(m.freeze, heavy ? cfg.hitstop.heavy : cfg.hitstop.light)
      fx.shake = Math.max(fx.shake, heavy ? 0.6 : 0.12)
    }
  }
  const throws = fighters.filter((u) => struck.has(u)).map((u) => {
    const by = struck.get(u)!
    return { u, from: { x: by.x, y: by.y }, far: pushDistance(cfg, by.r) * (by.trait?.effect === 'butt' ? by.trait.push : 1) }
  })
  for (const u of back) if (u.hp > 0) respawn(m, u)
  for (const u of home) if (u.hp > 0) knock(m, u, { x: u.x, y: u.y - u.side }, 400)
  for (const t of throws) if (!t.u.fly && !(t.u.hp > 0 && back.includes(t.u))) knock(m, t.u, t.from, t.far)
  for (const u of fighters) if (u.reel && u.swing <= 0 && !u.fly && u.hp > 0) knock(m, u, u.reel.from, u.reel.far)
}
