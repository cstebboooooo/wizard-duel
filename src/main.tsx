import { createRoot } from 'react-dom/client'
import { records } from './data/records'
import { listen } from './game/input'
import { initPresets } from './game/presets'
import { startLoop } from './game/session'
import './styles/base.css'
import { App } from './ui/App'

records.init()
listen()
startLoop()
initPresets()
createRoot(document.getElementById('root')!).render(<App />)
