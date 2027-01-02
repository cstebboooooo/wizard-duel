// Everything that talks to Supabase. The library is only downloaded once somebody signs in.
import type { AuthError, PostgrestError, User } from '@supabase/supabase-js'
import type { MatchResult } from '../game/store'
import { KEEP, toMatch } from './shelf'

const url: string | undefined = import.meta.env.VITE_SUPABASE_URL, key: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const configured = !!url && !!key
export const googleEnabled = configured && import.meta.env.VITE_SUPABASE_GOOGLE === 'true'

const SESSION_KEY = 'wizard-duel:session'
const PAGE = 1000

export interface Person { id: string; name: string; email: string | null }
export class RemoteError extends Error {
  /** The server refused this particular match, so sending it again alone won't help but others may go through */
  constructor(message: string, readonly refused = false) { super(message) }
}

const AUTH_ERRORS: Record<string, string> = {
  email_address_not_authorized: 'This game can’t send email to that address yet. Its owner needs to set up an email sender.',
  over_email_send_rate_limit: 'Too many sign-in emails have gone out. Try again in an hour.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes.',
  email_address_invalid: 'That email address doesn’t look right.',
  validation_failed: 'That email address doesn’t look right.',
  signup_disabled: 'New accounts are closed at the moment.',
  otp_disabled: 'New accounts are closed at the moment.',
  otp_expired: 'That sign-in link has expired or was already used. Ask for a new one.',
  access_denied: 'Sign-in was cancelled.',
}
const OFFLINE = 'Can’t reach the server.'
const authError = (e: AuthError) => new RemoteError(AUTH_ERRORS[e.code ?? ''] ?? (e.name === 'AuthRetryableFetchError' ? OFFLINE : e.message))
function check({ error, status }: { error: PostgrestError | null; status: number }) {
  if (!error) return
  if (!status) throw new RemoteError(OFFLINE)
  // Postgres codes: 22 and 23 are bad or disallowed values, 42501 is a row that isn't yours
  throw new RemoteError(error.message, /^(22|23|42501)/.test(error.code))
}

export const hasSession = () => { try { return !!localStorage.getItem(SESSION_KEY) } catch { return false } }
/** For signing out before the library has loaded */
export const dropSession = () => { try { localStorage.removeItem(SESSION_KEY) } catch { /* blocked */ } }

/** Whether this page was opened by a sign-in link, and if so how that went */
export function returned(): { signedIn: boolean; error: string | null } {
  const hash = new URLSearchParams(location.hash.slice(1)), query = new URLSearchParams(location.search)
  const from = [hash, query].find((p) => p.has('error') && (p.has('error_code') || p.has('error_description')))
  if (!from) return { signedIn: hash.has('access_token'), error: null }
  history.replaceState(null, '', location.pathname)
  return { signedIn: false, error: AUTH_ERRORS[from.get('error_code') ?? ''] ?? AUTH_ERRORS[from.get('error')!] ?? from.get('error_description') ?? 'Sign-in didn’t work. Try again.' }
}

const toPerson = ({ id, email, user_metadata: meta }: User): Person =>
  ({ id, email: email ?? null, name: String(meta?.full_name || meta?.name || email?.split('@')[0] || 'Player').slice(0, 24) })

const RESULT = 'id, played_at, hero, rival, outcome, duration, official, tweaks, rating, note'
const fromRow = ({ played_at, timeline, stats, ...row }: Record<string, any>) => toMatch({ ...row, playedAt: played_at, stats: { ...stats, timeline } })
function toRow(owner: string, m: MatchResult) {
  const { playedAt, stats: { timeline, ...stats }, ...rest } = m
  return { ...rest, user_id: owner, played_at: playedAt, stats, timeline }
}

/** `onPerson` hears who is signed in, now and whenever it changes. 'unreachable' is somebody signed in whose session can't be renewed while offline */
export async function connect(onPerson: (p: Person | null | 'unreachable') => void) {
  const { createClient } = await import('@supabase/supabase-js')
  // 'implicit' lets the link in the email be opened in a different browser from the one that asked for it
  const db = createClient(url!, key!, { auth: { storageKey: SESSION_KEY, flowType: 'implicit' } })
  db.auth.onAuthStateChange((event, session) => {
    if (session) onPerson(toPerson(session.user))
    else onPerson(event !== 'SIGNED_OUT' && hasSession() ? 'unreachable' : null)
  })

  /** Nothing is sent unless it's sent as the person it belongs to */
  const as = async (owner: string) => {
    const { data, error } = await db.auth.getSession()
    if (error) throw authError(error)
    if (data.session?.user.id !== owner) throw new RemoteError('Sign in again to sync.')
  }
  const redirect = location.origin + location.pathname

  return {
    async emailLink(email: string) {
      const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } })
      if (error) throw authError(error)
    },
    async google() {
      const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect } })
      if (error) throw authError(error)
    },
    /** This browser only; other devices stay signed in */
    async signOut() { await db.auth.signOut({ scope: 'local' }) },

    async name(owner: string): Promise<string | null> {
      await as(owner)
      const got = await db.from('profiles').select('name').eq('id', owner).maybeSingle()
      check(got)
      return got.data?.name ?? null
    },
    async rename(owner: string, name: string) {
      await as(owner)
      check(await db.from('profiles').upsert({ id: owner, name }))
    },

    /** Sending a match that is already there just updates it */
    async push(owner: string, matches: MatchResult[]) {
      await as(owner)
      check(await db.from('matches').upsert(matches.map((m) => toRow(owner, m))))
    },
    async rate(owner: string, { id, rating, note }: MatchResult) {
      await as(owner)
      check(await db.from('matches').update({ rating, note }).eq('id', id).eq('user_id', owner))
    },
    /** Every result, with stats and timelines only for the newest, and only when `complete` says some are missing here */
    async pull(owner: string, complete: (id: string, detail: 'stats' | 'timeline') => boolean): Promise<MatchResult[]> {
      await as(owner)
      const select = (columns: string, from: number, count: number) =>
        db.from('matches').select(columns).eq('user_id', owner).order('played_at', { ascending: false }).order('id').range(from, from + count - 1)
      const rows = new Map<string, Record<string, any>>()
      for (let from = 0, more = true; more; from += PAGE) {
        const got = await select(RESULT, from, PAGE)
        check(got)
        const page = (got.data ?? []) as Record<string, any>[]
        for (const r of page) rows.set(r.id, r)
        more = page.length === PAGE
      }
      const ids = [...rows.keys()]
      for (const [detail, columns] of [['stats', 'id, stats, config'], ['timeline', 'id, timeline']] as const) {
        if (ids.slice(0, KEEP[detail]).every((id) => complete(id, detail))) continue
        const got = await select(columns, 0, KEEP[detail])
        check(got)
        for (const r of (got.data ?? []) as Record<string, any>[]) if (rows.has(r.id)) Object.assign(rows.get(r.id)!, r)
      }
      return [...rows.values()].map(fromRow).filter((m) => m !== null)
    },
  }
}
export type Remote = Awaited<ReturnType<typeof connect>>
