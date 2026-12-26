let context: AudioContext | undefined
let enabled = true

export function toggleSound() {
  enabled = !enabled
  return enabled
}

// A short pitch drop and a sharp attack give each piece a wooden tap.
export function tap(kind: 'select' | 'move' | 'capture') {
  if (!enabled || !window.AudioContext) {
    return
  }
  context ??= new AudioContext()
  if (context.state === 'suspended') {
    void context.resume()
  }
  const time = context.currentTime
  const frequency = { select: 690, move: 325, capture: 190 }[kind]
  const duration = kind === 'capture' ? .24 : .095
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'triangle'
  oscillator.frequency.setValueAtTime(frequency, time)
  oscillator.frequency.exponentialRampToValueAtTime(frequency / 4, time + duration)
  gain.gain.setValueAtTime(.14, time)
  gain.gain.exponentialRampToValueAtTime(.0001, time + duration)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(time)
  oscillator.stop(time + duration)
}
