// Simple username and password profiles, kept in this browser and nowhere else. They keep people who share a
// device apart. They aren't real security: anyone who can open this browser's storage can read or change matches.
// Used until Supabase is set up (see remote.ts), which replaces them with accounts that work on every device.
import { prefs } from './shelf'

interface Profile { id: string; name: string; salt: string; hash: string }
const KEY = 'profiles'

const isProfile = (v: unknown): v is Profile => typeof v === 'object' && v !== null && ['id', 'name', 'salt', 'hash'].every((k) => typeof (v as Record<string, unknown>)[k] === 'string')
const all = (): Profile[] => { const v = prefs.get<unknown>(KEY); return Array.isArray(v) ? v.filter(isProfile) : [] }
function save(profiles: Profile[]) {
  prefs.set(KEY, profiles)
  if (all().length !== profiles.length) throw new Error('This browser isn’t letting the game save, so it can’t keep a profile.')
}
/** Names are matched without minding capitals, so "Max" and "max" are one person */
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

const hex = (b: Uint8Array) => [...b].map((n) => n.toString(16).padStart(2, '0')).join('')
/** People reuse passwords, so only a scrambled version is ever saved */
async function scramble(password: string, salt: string) {
  const text = new TextEncoder(), key = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits'])
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 200_000 }, key, 256)))
}

const TAKEN = 'That username is already used on this device.'
const account = ({ id, name }: Profile) => ({ id, name, email: null })

/** Errors carry a message that can be shown as is */
export const profiles = {
  find(id: string) { const p = all().find((q) => q.id === id); return p ? account(p) : null },
  async create(name: string, password: string) {
    name = name.trim()
    if (!name) throw new Error('Pick a username.')
    if (!password) throw new Error('Pick a password.')
    if (all().some((p) => same(p.name, name))) throw new Error(TAKEN)
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))), made = { id: 'local:' + crypto.randomUUID(), name, salt, hash: await scramble(password, salt) }
    save([...all(), made])
    return account(made)
  },
  async open(name: string, password: string) {
    const p = all().find((q) => same(q.name, name))
    if (!p) throw new Error('There’s no profile with that username on this device.')
    if ((await scramble(password, p.salt)) !== p.hash) throw new Error('Wrong password.')
    return account(p)
  },
  rename(id: string, name: string) {
    if (all().some((p) => p.id !== id && same(p.name, name))) throw new Error(TAKEN)
    save(all().map((p) => (p.id === id ? { ...p, name } : p)))
  },
}
