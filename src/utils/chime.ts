// Bell-like "ding-ding-ding" (C, E, G), played twice. Made in the browser, no sound file needed.
// Soft start and a gentle ring-out so it is noticeable but not harsh; a limiter keeps it from clipping.
//
// Browsers block sound on a page until the user has clicked or typed on it once since it loaded.
// One shared audio context is kept and resumed on the first click / key press anywhere on the page,
// so after that every chime plays, even when the tab is in the background.

let ctx: AudioContext | null = null

function context(): AudioContext | null {
  if (ctx)
    return ctx

  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext

    ctx = new Ctx()
  }
  catch {
    ctx = null
  }

  return ctx
}

// Turn sound on at the first click or key press (the browser allows it only then)
function unlock() {
  const c = context()
  if (c && c.state === 'suspended')
    c.resume().catch(() => {})

  if (!c || c.state === 'running') {
    document.removeEventListener('pointerdown', unlock)
    document.removeEventListener('keydown', unlock)
  }
}

document.addEventListener('pointerdown', unlock)
document.addEventListener('keydown', unlock)

export function playChime() {
  const c = context()
  if (!c)
    return

  if (c.state === 'suspended')
    c.resume().catch(() => {}) // works only once the user has clicked the page; until then it stays silent

  const limiter = c.createDynamicsCompressor()

  limiter.threshold.value = -10
  limiter.ratio.value = 12
  limiter.connect(c.destination)

  // One bell strike: a warm main tone plus two quieter overtones that fade faster
  const strike = (freq: number, at: number) => {
    const partials = [
      { mult: 1, level: 0.45, decay: 1.4 },
      { mult: 2, level: 0.12, decay: 0.6 },
      { mult: 3, level: 0.05, decay: 0.35 },
    ]

    partials.forEach(({ mult, level, decay }) => {
      const osc = c.createOscillator()
      const gain = c.createGain()

      osc.type = 'sine'
      osc.frequency.value = freq * mult
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(level, at + 0.015) // soft attack, no click
      gain.gain.exponentialRampToValueAtTime(0.0001, at + decay)
      osc.connect(gain).connect(limiter)
      osc.start(at)
      osc.stop(at + decay + 0.05)
    })
  }

  const notes = [1046.5, 1318.5, 1568] // C6, E6, G6
  const now = c.currentTime + 0.05

  for (const round of [0, 1.1]) // the whole chime twice, about a second apart
    notes.forEach((freq, i) => strike(freq, now + round + i * 0.16))
}
