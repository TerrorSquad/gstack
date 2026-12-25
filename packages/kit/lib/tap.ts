// Runs in the page, before its own code: everything it plays through Web Audio also goes to a recorder.
// `heard(true)` starts listening; `heard(false)` gives what was heard and how long after the start it began.
export function tap(): void {
  const taps = new WeakMap<BaseAudioContext, MediaStreamAudioDestinationNode>()
  const chunks: Blob[] = []
  let recorder: MediaRecorder | undefined
  let asked: number | undefined
  let after = 0
  const begin = () => {
    if (asked === undefined || recorder?.state !== 'inactive') return
    after = (performance.now() - asked) / 1000
    recorder.start()
  }
  const connect = AudioNode.prototype.connect as (...a: unknown[]) => AudioNode
  AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode, ...rest: number[]) {
    if (to instanceof AudioDestinationNode) {
      const context = this.context as AudioContext
      let out = taps.get(context)
      if (!out) {
        out = context.createMediaStreamDestination()
        taps.set(context, out)
        // ponytail: the first context only; games and apps have one
        if (!recorder) {
          recorder = new MediaRecorder(out.stream, { audioBitsPerSecond: 256_000 })
          recorder.addEventListener('dataavailable', (e) => chunks.push(e.data))
          begin()
        }
      }
      connect.call(this, out)
    }
    return connect.call(this, to, ...rest)
  } as typeof AudioNode.prototype.connect
  ;(window as unknown as { heard: unknown }).heard = (on: boolean) => {
    if (on) {
      asked = performance.now()
      return begin()
    }
    const running = recorder
    if (!running || running.state === 'inactive') return
    return new Promise((done) => {
      running.addEventListener('stop', () => {
        const reader = new FileReader()
        reader.addEventListener('load', () =>
          done({ after, data: String(reader.result).split(',')[1] }),
        )
        reader.readAsDataURL(new Blob(chunks))
      })
      running.stop()
    })
  }
}
