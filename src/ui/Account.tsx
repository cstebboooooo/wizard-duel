import { type FormEvent, useLayoutEffect, useRef, useState } from 'react'
import { NAME_MAX, records, tally, type Tally, useRecords } from '../data/records'
import { session } from '../game/session'
import { DEFAULT_CONFIG, WIZARDS } from '../sim/config'
import './account.css'

const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

/** Runs something that can fail, keeping track of whether it's under way and what went wrong */
function useTask() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null)
  const run = async (task: () => Promise<void>, done?: () => void) => {
    setBusy(true)
    setError(null)
    try { await task(); done?.() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return { busy, error, run }
}
const Problem = ({ children }: { children: string | null }) => <p className="a-problem" role="alert">{children}</p>

export function Account() {
  const dialog = useRef<HTMLDialogElement>(null), title = useRef<HTMLHeadingElement>(null)
  const { online, account, status } = useRecords()
  useLayoutEffect(() => {
    const d = dialog.current!
    // The browser keeps focus inside while it's open and puts it back where it was on close
    d.showModal()
    const field = matchMedia('(hover: hover)').matches && d.querySelector<HTMLElement>('input[type=email], #a-user')
    ;(field || title.current!).focus()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={dialog} className="layer a-layer" role="dialog" aria-labelledby="a-title"
      onCancel={(e) => { e.preventDefault(); session.closePanel() }}
      // Keys pressed in here aren't for the game
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') session.closePanel() }}
      onClick={(e) => { if (e.target === e.currentTarget) session.closePanel() }}
    >
      <div className="sheet a-sheet">
        <header className="a-head">
          <h2 id="a-title" ref={title} tabIndex={-1}>{account ? (online ? 'Your account' : 'Your profile') : 'Your record'}</h2>
          <button className="quiet" onClick={session.closePanel}>Close</button>
        </header>
        {account ? <SignedIn key={account.id} />
          : !online ? <Profile />
          : status === 'loading' ? <p className="muted a-lead" role="status">Signing you in…</p>
          : <SignIn />}
        <Record />
        {account && <button className="quiet a-out" onClick={() => void records.signOut()}>Sign out</button>}
      </div>
    </dialog>
  )
}

/** Username and password, kept on this device only */
function Profile() {
  const [fresh, setFresh] = useState(true), [name, setName] = useState(''), [password, setPassword] = useState(''), { busy, error, run } = useTask()
  const submit = (e: FormEvent) => { e.preventDefault(); void run(() => (fresh ? records.createProfile : records.openProfile)(name, password)) }
  return (
    <form onSubmit={submit}>
      <p className="muted a-lead">
        {fresh ? 'Make a profile to keep your own record on this device. It won’t show up on other devices, and a forgotten password can’t be reset.'
          : 'Sign in to a profile made on this device.'}
      </p>
      <label htmlFor="a-user">Username</label>
      <div className="a-row"><input id="a-user" required pattern=".*\S.*" title="Type a username" maxLength={NAME_MAX} autoComplete="username" autoCapitalize="none" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} /></div>
      <label htmlFor="a-pass" className="a-next">Password</label>
      <div className="a-row">
        <input id="a-pass" type="password" required maxLength={100} autoComplete={fresh ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <button className="a-wide" disabled={busy}>{fresh ? 'Create profile' : 'Sign in'}</button>
      <Problem>{busy ? null : error}</Problem>
      <button type="button" className="quiet a-wide" key={String(fresh)} onClick={() => { setFresh(!fresh); void run(async () => {}) }}>{fresh ? 'I already have a profile' : 'Make a new profile'}</button>
    </form>
  )
}

function SignIn() {
  const { google, error: earlier } = useRecords()
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false), { busy, error, run } = useTask()
  const submit = (e: FormEvent) => { e.preventDefault(); void run(() => records.signIn(email), () => setSent(true)) }
  if (sent) return (
    <section className="a-box" role="status">
      <h3>Check your email</h3>
      <p>We sent a sign-in link to <b className="a-email">{email.trim()}</b>. Open it on the device you want to play on.</p>
      <button className="quiet" onClick={() => setSent(false)}>Use another email</button>
    </section>
  )
  return (
    <form onSubmit={submit}>
      <p className="muted a-lead">Sign in to keep your record on every device. Until then, matches are saved on this one.</p>
      <label htmlFor="a-email">Email</label>
      <div className="a-row">
        <input id="a-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        <button disabled={busy}>{busy ? 'Sending…' : 'Email me a link'}</button>
      </div>
      {google && <button type="button" className="quiet a-wide" disabled={busy} onClick={() => void run(records.signInWithGoogle)}>Sign in with Google</button>}
      <Problem>{busy ? null : error ?? earlier}</Problem>
    </form>
  )
}

function SignedIn() {
  const { online, account, found } = useRecords()
  const [name, setName] = useState<string | null>(null), { busy, error, run } = useTask()
  if (!account) return null
  const save = (e: FormEvent) => { e.preventDefault(); void run(() => records.rename(name!), () => setName(null)) }
  return (
    <>
      {name === null ? (
        <div className="a-row a-who">
          <div>
            <div className="a-name">{account.name}</div>
            {account.email && <div className="muted a-email">{account.email}</div>}
          </div>
          <button className="quiet" onClick={() => setName(account.name)}>Change name</button>
        </div>
      ) : (
        <form onSubmit={save}>
          <label htmlFor="a-name">{online ? 'Display name' : 'Username'}</label>
          <div className="a-row">
            <input id="a-name" autoFocus required pattern=".*\S.*" maxLength={NAME_MAX} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} />
            <button disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" className="quiet" onClick={() => setName(null)}>Cancel</button>
          </div>
          <Problem>{error}</Problem>
        </form>
      )}
      {online ? <Sync /> : <p className="muted a-sync">Your matches are saved on this device.</p>}
      {found > 0 && (
        <section className="a-box">
          <h3>Are these yours?</h3>
          <p>{count(found, 'match', 'matches')} {found === 1 ? 'was' : 'were'} played on this device while signed out.</p>
          <div className="a-row">
            <button onClick={records.takeFound}>{online ? 'Add to my account' : 'Add to my profile'}</button>
            <button className="quiet" onClick={records.leaveFound}>Not mine</button>
          </div>
        </section>
      )}
    </>
  )
}

function Sync() {
  const { status, error, waiting } = useRecords(), left = waiting ? `${count(waiting, 'match', 'matches')} still to upload.` : ''
  return (
    <div className="a-sync" data-status={status} role="status">
      <span>{status === 'loading' ? 'Syncing…' : status === 'error' ? `${error} ${left || 'Your matches are safe on this device.'}` : left || 'Everything is saved to your account.'}</span>
      {status === 'error' && <button className="quiet" onClick={records.retry}>Try again</button>}
    </div>
  )
}

const percent = ({ wins, losses }: Tally) => (wins + losses ? Math.round((wins / (wins + losses)) * 100) + '%' : '–')

function Record() {
  const { matches, saved } = useRecords(), all = tally(matches), other = matches.length - all.wins - all.losses
  return (
    <section className="a-record">
      {!saved && <p className="a-problem" role="alert">This browser isn’t letting the game save, so new matches will be gone when you close it.</p>}
      <table className="num">
        <thead><tr><th scope="col">Playing as</th><th scope="col">Wins</th><th scope="col">Losses</th><th scope="col">Win rate</th></tr></thead>
        <tbody>
          {WIZARDS.map((w) => {
            const t = tally(matches, w)
            return <tr key={w}><th scope="row"><span aria-hidden>{DEFAULT_CONFIG.wizards[w].icon}</span> {w}</th><td>{t.wins}</td><td>{t.losses}</td><td>{percent(t)}</td></tr>
          })}
        </tbody>
        <tfoot><tr><th scope="row">Overall</th><td>{all.wins}</td><td>{all.losses}</td><td>{percent(all)}</td></tr></tfoot>
      </table>
      {other > 0 && <p className="muted a-note">{count(other, 'match', 'matches')} played with dev mode changes {other === 1 ? 'isn’t' : 'aren’t'} counted.</p>}
    </section>
  )
}
