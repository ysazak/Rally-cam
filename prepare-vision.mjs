import { cpSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Keep the camera loader and WASM binaries in sync with the installed JS API.
const vision = dirname(fileURLToPath(import.meta.resolve('@mediapipe/tasks-vision')))
cpSync(join(vision, 'wasm'), 'public/wasm', { recursive: true })
