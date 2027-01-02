import { type CardDef, type Config, pushDistance, summonTime, windupTime, WIZARDS } from '../../sim/config'

const short = (n: number) => String(+n.toFixed(1)), secs = (n: number) => `${short(n)}s`

const COLUMNS: [string, (c: Config, card: CardDef) => string][] = [
  ['Mana', (_, k) => short(k.cost)],
  ['Health', (_, k) => short(k.hp)],
  ['Armor', (_, k) => (k.armor ? short(k.armor) : '–')],
  ['Damage', (_, k) => short(k.dmg) + (k.arms > 1 ? ` × ${k.arms}` : '')],
  ['Attacks every', (c, k) => secs(c.attackGap / k.speed)],
  ['Wind-up', (c, k) => secs(windupTime(c, k.size))],
  ['Throws', (c, k) => short(Math.max(0, pushDistance(c, k.size)) * (k.trait?.effect === 'butt' ? k.trait.push : 1))],
  ['Walks', (_, k) => short(k.walk)],
  ['Summon time', (c, k) => secs(summonTime(c, k.cost))],
  ['Ability', (_, k) => (k.trait ? `${k.trait.icon} ${k.trait.name}` : '–')],
]

export const CompareTable = ({ config }: { config: Config }) => (
  <div className="m-table">
    <table className="num">
      <thead><tr><th scope="col">Creature</th>{COLUMNS.map(([name]) => <th key={name} scope="col">{name}</th>)}</tr></thead>
      {WIZARDS.map((w) => (
        <tbody key={w}>
          <tr className="m-side"><th scope="rowgroup" colSpan={COLUMNS.length + 1}><span>{config.wizards[w].icon} {w}</span></th></tr>
          {config.wizards[w].cards.map((card) => (
            <tr key={card.name}>
              <th scope="row"><i aria-hidden>{card.icon}</i>{card.name}</th>
              {COLUMNS.map(([name, read]) => <td key={name}>{read(config, card)}</td>)}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  </div>
)
