import { useState } from 'react'
import { EXTREMES, fromText, type Preset, presets, toJson, toLink, usePresets } from '../../game/presets'
import { useGame } from '../../game/store'
import { type Changes, changesIn } from '../../sim/tunables'

const same = (a: Changes, b: Changes) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())
const count = (n: number) => `${n} ${n === 1 ? 'number' : 'numbers'} changed`
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)

export function Sharing() {
  const saved = usePresets((s) => s.saved), config = useGame((s) => s.config), changes = changesIn(config), total = Object.keys(changes).length
  const [name, setName] = useState(''), [pasted, setPasted] = useState(''), [message, setMessage] = useState('')
  const inUse = [...saved, ...EXTREMES].find((p) => same(p.changes, changes)), current: Preset = { name: name.trim() || inUse?.name || '', changes }

  const save = () => setMessage(presets.save(name) ? `Saved "${name.trim()}" on this device.` : "Couldn't save it. This browser may be blocking storage.")
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setMessage(`${what} copied.`)
    } catch {
      setPasted(text)
      setMessage("The browser wouldn't copy it, so it's in the box below to copy by hand.")
    }
  }
  const load = () => {
    const found = fromText(pasted)
    if (!found) return setMessage("That isn't a share link or copied numbers, so nothing changed.")
    presets.apply(found.changes)
    setPasted('')
    setName(found.name)
    setMessage(`Loaded ${found.name ? `"${found.name}"` : 'it'}: ${count(Object.keys(found.changes).length)}.` + (found.skipped ? ` Ignored ${found.skipped} that made no sense.` : ''))
  }

  return (
    <>
      <form className="d-save" onSubmit={(e) => { e.preventDefault(); save() }}>
        <input aria-label="Name for these numbers" placeholder="Name these numbers" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <button disabled={!name.trim()}>{saved.some((p) => p.name === name.trim()) ? 'Replace' : 'Save'}</button>
      </form>
      <div className="d-buttons">
        <button className="quiet" disabled={!total} onClick={() => copy(toLink(current), 'Link')}>Copy share link</button>
        <button className="quiet" disabled={!total} onClick={() => copy(toJson(current), 'Text')}>Copy as text</button>
      </div>
      <p className="d-note">
        {total ? `A share link opens the game with your ${total === 1 ? 'changed number' : `${total} changed numbers`}.` : 'Change a number first to have something to share.'}
        {LOCAL && ' You are on a local copy, so a link only works on this computer.'}
      </p>
      <form className="d-save" onSubmit={(e) => { e.preventDefault(); load() }}>
        <textarea aria-label="Share link or copied text" placeholder="Paste a share link or copied text" rows={1} value={pasted} onChange={(e) => setPasted(e.target.value)} />
        <button className="quiet" disabled={!pasted.trim()}>Load</button>
      </form>
      <p className="d-message" role="status">{message}</p>
      {saved.length > 0 && <h4>Saved on this device</h4>}
      <ul className="d-presets">{saved.map((p) => <PresetRow key={p.name} preset={p} about={count(Object.keys(p.changes).length)} on={p === inUse} remove={() => presets.remove(p.name)} load={() => setName(p.name)} />)}</ul>
      <h4>Extremes, for a quick feel</h4>
      <ul className="d-presets">{EXTREMES.map((p) => <PresetRow key={p.name} preset={p} about={p.about} on={p === inUse} />)}</ul>
    </>
  )
}

interface RowProps { preset: Preset; about: string; on: boolean; load?: () => void; remove?: () => void }

function PresetRow({ preset, about, on, load, remove }: RowProps) {
  const [sure, setSure] = useState(false)
  return (
    <li className={on ? 'on' : ''}>
      <span><b>{preset.name}</b><small>{about}</small></span>
      {remove && <button className="d-link" onPointerLeave={() => setSure(false)} onClick={() => (sure ? remove() : setSure(true))}>{sure ? 'Delete for good?' : 'Delete'}</button>}
      <button className="quiet" disabled={on} onClick={() => { presets.apply(preset.changes); load?.() }}>{on ? 'In use' : 'Load'}</button>
    </li>
  )
}
