window.global = window // fix "global is not defined" error in react-image-lightbox

import ReactDOM from 'react-dom'
import './index.css'
import { loadRuntimeConfig } from './config'
import { registerSW } from 'virtual:pwa-register'

registerSW({ immediate: true })

async function bootstrap() {
  await loadRuntimeConfig()
  const { default: App } = await import('./App')
  ReactDOM.render(<App />, document.getElementById('root'))
}

bootstrap()
