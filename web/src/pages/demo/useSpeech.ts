import { useCallback, useEffect, useRef } from 'react';

/** Voix du navigateur (synthèse vocale locale). Silencieux si le navigateur n'en propose pas ou si `enabled` est faux. */
export function useSpeech(enabled: boolean, lang: 'fr' | 'en') {
  const voice = useRef<SpeechSynthesisVoice | null>(null);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  useEffect(() => {
    if (!supported) return;
    const pick = () => { voice.current = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) ?? null; };
    pick();
    window.speechSynthesis.addEventListener?.('voiceschanged', pick);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', pick);
  }, [supported, lang]);
  useEffect(() => { if (supported && !enabled) window.speechSynthesis.cancel(); }, [supported, enabled]);
  useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); }, [supported]);
  return useCallback((text: string, cancel = false) => {
    if (!supported || !enabled) return;
    if (cancel) window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'en' ? 'en-US' : 'fr-FR'; u.rate = 1.02;
    if (voice.current) u.voice = voice.current;
    window.speechSynthesis.speak(u);
  }, [supported, enabled, lang]);
}
