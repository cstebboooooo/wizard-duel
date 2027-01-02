import { useGame } from '../../game/store'
import type { WizardName } from '../../sim/config'
import { CARD_SPECS, inGroup, tunable } from '../../sim/tunables'
import { NumberField, NumberRow } from './NumberRow'
import { useDev } from './state'

/** Creatures side by side to compare, with the full story of whichever number was touched last above them */
export function WizardNumbers({ wizard }: { wizard: WizardName }) {
  const { cards, spell, gather } = useGame((s) => s.config).wizards[wizard], base = `wizards.${wizard}.`
  const at = (card: string, stat: string) => tunable(`${base}cards.${card}.${stat}`)!
  const picked = useDev((s) => s.picked[wizard]) ?? at(cards[0].name, 'hp').path
  const pick = (path: string) => useDev.setState((s) => ({ picked: { ...s.picked, [wizard]: path } }))
  const rest = inGroup(wizard).filter((t) => !t.path.includes('.cards.'))
  return (
    <>
      <div className="d-picked"><NumberRow key={picked} tunable={tunable(picked)!} /></div>
      <table className="d-table d-creatures">
        <caption>Type over any number, or pick one to get its slider above</caption>
        <thead><tr><th />{cards.map((c) => <th key={c.name} scope="col" title={c.name}><span aria-hidden>{c.icon}</span>{c.name}</th>)}</tr></thead>
        <tbody>
          {Object.entries(CARD_SPECS).map(([stat, spec]) => (
            <tr key={stat}>
              <th scope="row" title={spec.hint}>{spec.label}</th>
              {cards.map((c) => {
                const t = at(c.name, stat)
                return <td key={c.name} className={t.path === picked ? 'picked' : ''}><NumberField tunable={t} label={`${c.name}: ${spec.label.toLowerCase()}`} onFocus={() => pick(t.path)} /></td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <h4>{spell.icon} {spell.name}</h4>
      {rest.filter((t) => t.of).map((t) => <NumberRow key={t.path} tunable={t} />)}
      <h4>{gather.style === 'fossil' ? '🦴 Fossils' : '💎 Shard schools'}</h4>
      {rest.filter((t) => !t.of).map((t) => <NumberRow key={t.path} tunable={t} />)}
    </>
  )
}
