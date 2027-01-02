import { presets, usePresets } from '../../game/presets'
import { useGame } from '../../game/store'
import './dev.css'
import { useDev } from './state'

/** Tells whoever opened a share link that they aren't playing the normal game, and how to get back */
export function TuneNotice() {
  const notice = usePresets((s) => s.notice), undo = usePresets((s) => s.undo), config = useGame((s) => s.config)
  if (!notice) return null
  const { name, count, skipped } = notice, mine = undo?.after === config && Object.keys(undo.before).length > 0
  const look = () => { useDev.setState({ onlyChanged: true, search: '', folded: false }); useGame.setState({ devOpen: true }); presets.dismiss() }
  const leave = () => { mine ? presets.undo() : presets.apply({}); presets.dismiss() }
  return (
    <div className="d-notice" role="status">
      <p>
        <b>{count ? `Shared version${name ? `: ${name}` : ''}` : 'This link has the normal numbers'}</b>
        {count > 0 && <> {count} {count === 1 ? 'number is' : 'numbers are'} different from the normal game, so matches won't count towards your record.</>}
        {skipped > 0 && <> {skipped} {skipped === 1 ? "setting in the link wasn't" : "settings in the link weren't"} recognised and {skipped === 1 ? 'was' : 'were'} ignored.</>}
      </p>
      <div className="d-buttons">
        <button onClick={presets.dismiss}>{count ? 'Play this version' : 'OK'}</button>
        {count > 0 && <button className="quiet" onClick={look}>See what's different</button>}
        {(count > 0 || mine) && <button className="quiet" onClick={leave}>{mine ? 'Back to my numbers' : 'Play the normal game'}</button>}
      </div>
    </div>
  )
}
