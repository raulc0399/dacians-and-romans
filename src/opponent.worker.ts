import { chooseMove, type Difficulty } from './game/ai'
import type { State } from './game/rules'

self.onmessage = ({ data }: MessageEvent<{ state: State; level: Difficulty; history: State[] }>) => {
  self.postMessage(chooseMove(data.state, data.level, data.history))
}
