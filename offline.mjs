import { build } from 'esbuild'
import { readFileSync as read, writeFileSync, readdirSync } from 'node:fs'
const b64 = (file) => read('dist/' + file).toString('base64')
const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'esm',
  write: false,
  minify: true,
  plugins: [
    {
      name: 'inline',
      setup(b) {
        b.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }))
        b.onLoad({ filter: /tracking\.js$/ }, (args) => ({
          contents: read(args.path, 'utf8')
            .replace(
              "await FilesetResolver.forVisionTasks('/wasm')",
              '{wasmLoaderPath:window.localGame.loader,wasmBinaryPath:window.localGame.wasm}',
            )
            .replace(
              "modelAssetPath: '/models/pose_landmarker_lite.task'",
              'modelAssetBuffer:window.localGame.model',
            ),
        }))
        b.onLoad({ filter: /court\.js$/ }, (args) => ({
          contents: read(args.path, 'utf8').replace("'/bay.png'", 'window.localGame.bay'),
        }))
      },
    },
  ],
})
const script = result.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')
const css = read('dist/assets/' + readdirSync('dist/assets').find((n) => n.endsWith('.css')), 'utf8')
  .replace(/url\(\/(assets\/[^)]+)\)/g, (_, name) => 'url(data:font/woff2;base64,' + b64(name) + ')')
  .replaceAll('url(/sunset.png)', 'var(--scene)')
const html = read('index.html', 'utf8')
  .replace(/<link rel="preload".*\/>/, '')
  .replaceAll('/ball.svg', 'data:image/svg+xml;base64,' + b64('ball.svg'))
  .replace(
    '</head>',
    () => `<style>${css}</style></head>`,
  )
  .replace(
    '<script type="module" src="/src/main.js"></script>',
    () => `<script type="module">
const bytes=s=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const file=(s,type)=>URL.createObjectURL(new Blob([bytes(s)],{type}))
document.documentElement.style.setProperty('--scene','url('+file('${b64('sunset.png')}','image/png')+')')
window.localGame={bay:file('${b64('bay.png')}','image/png'),loader:file('${b64('wasm/vision_wasm_internal.js')}','text/javascript'),wasm:file('${b64('wasm/vision_wasm_internal.wasm')}','application/wasm'),model:bytes('${b64('models/pose_landmarker_lite.task')}')}
${script}
</script><template>${readdirSync('dist/licenses')
      .map((n) => read('dist/licenses/' + n, 'utf8').replaceAll('<', '&lt;'))
      .join('\n')}</template>`,
  )
writeFileSync('RallyCam-3.html', html)
