import {
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Check,
  X,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Settings,
  Trophy,
  Target,
  HeartPulse,
  CircleHelp,
  Pause,
  Keyboard,
  MoveHorizontal,
  ShieldCheck,
  ScanLine,
  Camera,
  Play,
  RotateCcw,
  Activity,
  Timer,
  Focus,
  Sun,
  Hand,
  RefreshCw,
  TriangleAlert,
  UserRound,
  Crosshair,
} from 'lucide'

const icons = {
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Check,
  X,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Settings,
  Trophy,
  Target,
  HeartPulse,
  CircleHelp,
  Pause,
  Keyboard,
  MoveHorizontal,
  ShieldCheck,
  ScanLine,
  Camera,
  Play,
  RotateCcw,
  Activity,
  Timer,
  Focus,
  Sun,
  Hand,
  RefreshCw,
  TriangleAlert,
  UserRound,
  Crosshair,
}
function markup([tag, props, children = []]) {
  const attrs = Object.entries(props)
    .map(([k, v]) => k + '="' + v + '"')
    .join(' ')
  return '<' + tag + ' ' + attrs + '>' + children.map(markup).join('') + '</' + tag + '>'
}

const racket = `<svg viewBox="0 0 32 32" width="26" height="26" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">
<g transform="rotate(42 20 11)">
  <ellipse cx="20" cy="11" rx="8.1" ry="10.1"/>
  <path d="M13.5 17Q18.4 23 18.6 27h2.8Q21.6 23 26.5 17M18.5 27h3v9h-3z"/>
  <path opacity=".95" stroke-width="1" d="M17 2v18M20 1v20M23 2v18M13 7h14M12 11h16M13 15h14"/>
</g>
<circle cx="24" cy="26.5" r="3.5"/>
</svg>`
export const icon = (name) => (name === 'Racket' ? racket : markup(icons[name]))
export function fillIcons() {
  document.querySelectorAll('i[data-icon]').forEach((i) => (i.outerHTML = icon(i.dataset.icon)))
}
