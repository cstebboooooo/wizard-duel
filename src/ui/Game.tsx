import { useSyncExternalStore } from 'react'
import { useGame } from '../game/store'
import { rivalOf } from '../sim/config'
import './game/game.css'
import { Arena } from './game/Arena'
import { Cards } from './game/Cards'
import { Powers } from './game/Powers'
import { Side } from './game/Side'
import { Stick } from './game/Stick'
import { Toolbar } from './game/Toolbar'

// Keep in step with the same query in game.css
const WIDE = matchMedia('(min-width: 700px) and (min-aspect-ratio: 4/3)'), TOUCH = matchMedia('(any-pointer: coarse)')
const useMedia = (q: MediaQueryList) => useSyncExternalStore((f) => { q.addEventListener('change', f); return () => q.removeEventListener('change', f) }, () => q.matches)

/** The match itself, shown while it is being played, paused or over */
export function Game() {
  const hero = useGame((s) => s.hero), wide = useMedia(WIDE), touch = useMedia(TOUCH)
  if (!hero) return null
  const rival = rivalOf(hero)
  return wide ? (
    <main className="g-game wide">
      <div className="g-side you" data-tips-within>
        <Side who="you" kind={hero}>
          <div className="g-powers">{touch && <Stick />}<Powers who="you" kind={hero} /></div>
        </Side>
        {!touch && <p className="g-keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk</span><span><kbd>Space</kbd> pause</span><span><kbd>`</kbd> dev mode</span></p>}
      </div>
      <Arena numbers={false} />
      <div className="g-side foe" data-tips-within>
        <Toolbar />
        <Side who="foe" kind={rival}><div className="g-powers"><Powers who="foe" kind={rival} /></div></Side>
      </div>
    </main>
  ) : (
    <main className="g-game narrow">
      <Toolbar />
      <Arena numbers />
      <div className="g-controls">
        <Cards who="you" kind={hero} />
        <div className="g-powers"><Stick /><Powers who="you" kind={hero} /></div>
      </div>
    </main>
  )
}
