const FILLERS = /\b(u+h*m+|u+h+|basically|actually|literally|you know|i mean|kind of|sort of)\b/gi

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0
}

export interface Delivery {
  pace: number
  paceNote: string
  fillers: number
}

// Simple facts about how an answer was spoken. Null until there is enough to
// judge, because a pace from three words means nothing.
export function measureDelivery(spoken: string, seconds: number): Delivery | null {
  const words = countWords(spoken)
  if (words < 15 || seconds < 8) return null
  const pace = Math.round((words / seconds) * 60)
  return {
    pace,
    paceNote: pace > 170 ? 'fast, slow down a little' : pace < 100 ? 'slow, or with long pauses' : 'a comfortable pace',
    fillers: spoken.match(FILLERS)?.length ?? 0,
  }
}
