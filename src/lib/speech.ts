import { useSyncExternalStore } from 'react'

// Asking once at startup makes browsers begin loading their voices.
if ('speechSynthesis' in window) window.speechSynthesis.getVoices()

/** The device's own Japanese voice, so there are no sound files to download. */
function japaneseVoice(): SpeechSynthesisVoice | undefined {
  if (!('speechSynthesis' in window)) return undefined
  return window.speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase().startsWith('ja'))
}

function canSpeakJapanese(): boolean {
  return japaneseVoice() !== undefined
}

export function speakJapanese(text: string): void {
  const voice = japaneseVoice()
  if (!voice) return
  const speech = new SpeechSynthesisUtterance(text)
  speech.voice = voice
  speech.lang = voice.lang
  speech.rate = 0.9
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(speech)
}

function subscribeToVoices(onChange: () => void): () => void {
  if (!('speechSynthesis' in window)) return () => {}
  window.speechSynthesis.addEventListener?.('voiceschanged', onChange)
  // Browsers load voices late, and the event can fire before we listen, or never.
  const checks = [100, 1000].map((delay) => window.setTimeout(onChange, delay))
  return () => {
    window.speechSynthesis.removeEventListener?.('voiceschanged', onChange)
    checks.forEach((check) => window.clearTimeout(check))
  }
}

/** Whether this device has a Japanese voice. */
export function useJapaneseVoice(): boolean {
  return useSyncExternalStore(subscribeToVoices, canSpeakJapanese)
}
