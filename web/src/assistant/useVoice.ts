import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocaleCode } from '../i18n/types';

/** Seules ces langues ont une voix et une reconnaissance prévues. Wolof, sérère et pulaar : NON pris en charge. */
export type VoiceLang = 'fr' | 'en';
export const voiceLangFor = (locale: LocaleCode): VoiceLang | null => (locale === 'fr' || locale === 'en' ? locale : null);
const BCP47: Record<VoiceLang, string> = { fr: 'fr-FR', en: 'en-US' };

interface RecognitionResultLike { 0: { transcript: string }; length: number }
interface RecognitionLike {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<RecognitionResultLike> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type ListenError = 'denied' | 'no_speech' | 'failed';

/**
 * Synthèse (lecture à voix haute) et reconnaissance vocales du NAVIGATEUR. Rien n'est simulé :
 * si l'appareil n'a pas la capacité ou pas de voix pour la langue, les booléens le disent et l'interface l'affiche.
 */
export function useVoice(lang: VoiceLang | null, speechAllowed: boolean) {
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
  const Recognition = recognitionCtor();
  const [hasVoice, setHasVoice] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const voice = useRef<SpeechSynthesisVoice | null>(null);
  const rec = useRef<RecognitionLike | null>(null);

  useEffect(() => {
    if (!synth || !lang) { setHasVoice(false); return; }
    const pick = () => {
      voice.current = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) ?? null;
      setHasVoice(!!voice.current);
    };
    pick();
    synth.addEventListener?.('voiceschanged', pick);
    return () => synth.removeEventListener?.('voiceschanged', pick);
  }, [synth, lang]);

  const stop = useCallback(() => { synth?.cancel(); setSpeaking(false); }, [synth]);
  useEffect(() => () => { synth?.cancel(); rec.current?.abort(); }, [synth]);

  const canSpeak = !!synth && !!lang && speechAllowed && hasVoice;
  const speak = useCallback((text: string) => {
    if (!synth || !lang || !speechAllowed || !text) return false;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = BCP47[lang]; u.rate = 0.95;
    if (voice.current) u.voice = voice.current;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(u);
    return true;
  }, [synth, lang, speechAllowed]);

  const canListen = !!Recognition && !!lang;
  const listen = useCallback((onText: (text: string) => void, onError: (e: ListenError) => void) => {
    if (!Recognition || !lang) return;
    rec.current?.abort();
    const r = new Recognition();
    r.lang = BCP47[lang]; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e) => { const text = e.results[0]?.[0]?.transcript?.trim(); if (text) onText(text); else onError('no_speech'); };
    r.onerror = (e) => onError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'no-speech' ? 'no_speech' : 'failed');
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    try { r.start(); } catch { setListening(false); onError('failed'); }
  }, [Recognition, lang]);
  const stopListening = useCallback(() => { rec.current?.stop(); setListening(false); }, []);

  return { supportsSpeech: !!synth, hasVoice, canSpeak, speak, stop, speaking, canListen, listen, stopListening, listening };
}
