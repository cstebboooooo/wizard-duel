import { type KeyboardEvent, useState } from 'react'
import { session } from '../game/session'
import { useGame } from '../game/store'
import { type Config, type WizardName, WIZARDS } from '../sim/config'
import { describeBlast, describeCard, describeMana, describePassive, describeShield, describeSpell, describeWhack } from '../sim/describe'
import { CompareTable } from './menu/CompareTable'
import './menu/menu.css'
import { Rules } from './menu/Rules'
import { useDialog } from './menu/useDialog'
import { DescriptionView } from './Tooltip'

type Tab = WizardName | 'both' | 'compare' | 'rules'
const SHARED: [Tab, string][] = [['both', 'Every wizard'], ['compare', 'Compare creatures'], ['rules', 'Rules you can’t see']]

/** What everything does. Written from the live numbers, so it follows dev mode changes */
export function Codex() {
  const config = useGame((s) => s.config), hero = useGame((s) => s.hero), { ref, trapTab } = useDialog<HTMLDivElement>()
  const [tab, setTab] = useState<Tab>(hero ?? WIZARDS[0])
  const tabs: [Tab, string][] = [...WIZARDS.map((w): [Tab, string] => [w, `${config.wizards[w].icon} ${w}`]), ...SHARED]

  const onKeyDown = (e: KeyboardEvent) => {
    trapTab(e)
    const way = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (way && (e.target as HTMLElement).role === 'tab') {
      const next = tabs[(tabs.findIndex(([t]) => t === tab) + way + tabs.length) % tabs.length][0]
      setTab(next)
      document.getElementById(`m-tab-${next}`)?.focus()
    }
    // Scrolling keys belong to the page here: the game would swallow the arrows and take Space or P as "resume"
    if (e.key !== 'Escape' && e.key !== '`') e.stopPropagation()
  }

  return (
    <div className="layer" onClick={(e) => e.target === e.currentTarget && session.closePanel()}>
      <div ref={ref} className="sheet wide m-codex" role="dialog" aria-modal="true" aria-labelledby="m-codex" tabIndex={-1} onKeyDown={onKeyDown}>
        <header>
          <h2 id="m-codex">How things work</h2>
          <button className="quiet" onClick={session.closePanel}>Close</button>
        </header>
        <div className="m-tabs" role="tablist" aria-labelledby="m-codex">
          {tabs.map(([t, label]) => (
            <button
              key={t} id={`m-tab-${t}`} role="tab" aria-selected={t === tab} aria-controls="m-page"
              tabIndex={t === tab ? 0 : -1} data-first={t === tab || undefined} onClick={() => setTab(t)}
            >{label}</button>
          ))}
        </div>
        <div key={tab} id="m-page" className="m-page" role="tabpanel" aria-labelledby={`m-tab-${tab}`} tabIndex={0}>
          <Page tab={tab} config={config} />
        </div>
      </div>
    </div>
  )
}

function Page({ tab, config }: { tab: Tab; config: Config }) {
  if (tab === 'compare') return <CompareTable config={config} />
  if (tab === 'rules') return <Rules config={config} />
  if (tab === 'both') return <Entries title="What every wizard can do" list={[describeShield(config), describeWhack(config), describeBlast(config)]} />
  return (
    <>
      <Entries title="Creatures" list={config.wizards[tab].cards.map((c) => describeCard(config, c))} />
      <Entries title="Spells" list={config.wizards[tab].spells.map((s) => describeSpell(config, tab, s))} />
      <Entries title="Passive and mana" list={[describePassive(config, tab), describeMana(config, tab)]} />
    </>
  )
}

const Entries = ({ title, list }: { title: string; list: ReturnType<typeof describeShield>[] }) => (
  <section>
    <h3>{title}</h3>
    <div className="m-entries">{list.map((d) => <article key={d.title} className="m-entry"><DescriptionView description={d} /></article>)}</div>
  </section>
)
