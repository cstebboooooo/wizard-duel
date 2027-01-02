import { useGame } from '../game/store'
import { Account } from './Account'
import { Codex } from './Codex'
import { DevPanel } from './dev/DevPanel'
import { TuneNotice } from './dev/TuneNotice'
import { Game } from './Game'
import { History } from './History'
import { Menu } from './Menu'
import { PauseMenu } from './PauseMenu'
import { PostGame } from './PostGame'

export function App() {
  const phase = useGame((s) => s.phase), panel = useGame((s) => s.panel), devOpen = useGame((s) => s.devOpen)
  return (
    <>
      {phase === 'menu' ? <Menu /> : <Game />}
      {phase === 'paused' && !panel && !devOpen && <PauseMenu />}
      {phase === 'over' && !panel && <PostGame />}
      {panel === 'codex' && <Codex />}
      {panel === 'account' && <Account />}
      {panel === 'history' && <History />}
      {devOpen && <DevPanel />}
      <TuneNotice />
    </>
  )
}
