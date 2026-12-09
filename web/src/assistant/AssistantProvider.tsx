import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMatch, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useAdminApi } from '../data/AdminApiProvider';
import { useLoad } from '../data/useLoad';
import { CAUSE_COUNT, isOpen, latestMission } from '../domain/observations';
import { useI18n } from '../i18n/I18nProvider';
import { LOCALES } from '../i18n/types';
import { useFarmerData } from '../pages/farmer/FarmerData';
import { CloseIcon, VoiceIcon } from '../ui/icons';
import { btnSecondary, useFormatDate } from '../ui/kit';
import { parseIntent, type Intent } from './intents';
import { useVoice, voiceLangFor } from './useVoice';

interface AssistantApi { /** Ouvre l'assistant et exécute la demande. */ ask: (intent: Intent) => void }
const Ctx = createContext<AssistantApi | null>(null);
export const useAssistant = (): AssistantApi => useContext(Ctx) ?? { ask: () => undefined };

const SUGGESTIONS: Array<{ intent: Intent; key: string }> = [
  { intent: 'observations', key: 'assistant.s.observations' },
  { intent: 'parcels', key: 'assistant.s.parcels' },
  { intent: 'missions', key: 'assistant.s.missions' },
  { intent: 'map', key: 'assistant.s.map' },
  { intent: 'explain', key: 'assistant.s.explain' },
];

/**
 * Assistant de l'espace agriculteur : répond à partir des données RÉELLES de l'exploitation, ouvre les rubriques,
 * lit les réponses à voix haute et écoute des commandes lorsque le navigateur le permet.
 * Aucun modèle de langage : les demandes sont reconnues par mots-clés (voir intents.ts) ; il dit clairement quand il ne comprend pas.
 */
export function AssistantProvider({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const api = useAdminApi();
  const navigate = useNavigate();
  const date = useFormatDate();
  const { parcels, missions, observations } = useFarmerData();
  const obsMatch = useMatch('/app/observations/:id');
  const { data: profile } = useLoad(() => api.getProfile(user?.uid ?? ''), [api, user?.uid]);
  const lang = voiceLangFor(locale);
  const speechAllowed = profile?.voice !== 'off';
  const voice = useVoice(lang, speechAllowed);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const fab = useRef<HTMLButtonElement>(null);
  const messageNow = message || t('assistant.hello');

  const explain = useCallback((): string => {
    const o = obsMatch ? observations.find((x) => x.id === obsMatch.params.id) : undefined;
    if (!o) return '';
    const parts = [
      t('assistant.explain.intro', { symptom: t(`symptom.${o.symptom}.name`), parcel: parcels.find((p) => p.id === o.parcelId)?.name ?? '' }),
      o.simulated ? t('assistant.explain.simulated') : '',
      t(`symptom.${o.symptom}.explanation`),
      t('symptom.section.causes') + ' : ' + Array.from({ length: CAUSE_COUNT[o.symptom] }, (_, i) => t(`symptom.${o.symptom}.cause${i + 1}`)).join(' ; ') + '.',
      t('symptom.diagnosis.none'),
      t('symptom.disclaimer'),
    ];
    return parts.filter(Boolean).join(' ');
  }, [obsMatch, observations, parcels, t]);

  const run = useCallback((intent: Intent) => {
    let text = '';
    let to: string | null = null;
    const effective: Intent = intent === 'explain' && !obsMatch ? 'observations' : intent;
    switch (effective) {
      case 'observations': {
        const fresh = observations.filter((o) => o.status === 'new').length;
        text = observations.length === 0 ? t('assistant.obs.none')
          : t('assistant.obs.summary', { total: observations.length, open: observations.filter(isOpen).length, fresh })
            + (intent === 'explain' ? ' ' + t('assistant.explain.openOne') : '');
        to = '/app/observations'; break;
      }
      case 'parcels':
        text = parcels.length === 0 ? t('assistant.parcels.none') : t('assistant.parcels.summary', { count: parcels.length, names: parcels.map((p) => `${p.name} (${p.crop})`).join(', ') });
        to = '/app/fields'; break;
      case 'missions': {
        const m = latestMission(missions);
        text = !m ? t('assistant.missions.none') : t('assistant.missions.summary', { count: missions.length, date: date(m.startedAt), status: t(`status.mission.${m.status}`) });
        to = '/app/missions'; break;
      }
      case 'map':
        text = t('assistant.map.summary', { count: observations.filter((o) => o.position).length });
        to = '/app/map'; break;
      case 'history':
        text = t('assistant.history.summary'); to = '/app/history'; break;
      case 'explain':
        text = explain(); break;
      case 'help':
        text = t('assistant.help'); break;
      default:
        text = t('assistant.unknown');
    }
    setMessage(text);
    setOpen(true);
    if (to) navigate(to);
    voice.speak(text);
  }, [observations, parcels, missions, obsMatch, explain, navigate, t, date, voice]);

  const ask = useCallback((intent: Intent) => run(intent), [run]);
  const api2 = useMemo(() => ({ ask }), [ask]);

  function listen() {
    voice.stop();
    voice.listen(
      (text) => { setNotice(t('assistant.heard', { text })); run(parseIntent(text)); },
      (e) => setNotice(t(`assistant.listen.${e}`)),
    );
  }

  const stopRef = useRef(voice.stop);
  stopRef.current = voice.stop;
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); stopRef.current(); fab.current?.focus(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const unsupportedLang = lang === null;
  const langName = LOCALES.find((l) => l.code === locale)?.nativeName ?? locale;
  const limits: string[] = [];
  if (unsupportedLang) limits.push(t('assistant.limit.lang', { language: langName }));
  else {
    if (!speechAllowed) limits.push(t('assistant.limit.voiceOff'));
    else if (!voice.supportsSpeech) limits.push(t('assistant.limit.noSynthesis'));
    else if (!voice.hasVoice) limits.push(t('assistant.limit.noVoice'));
    if (!voice.canListen) limits.push(t('assistant.limit.noRecognition'));
  }

  return (
    <Ctx.Provider value={api2}>
      {children}
      <button ref={fab} type="button" aria-expanded={open} aria-controls="assistant-panel" onClick={() => { setOpen((v) => !v); voice.stop(); }}
        className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-3 z-40 flex min-h-12 items-center gap-2 rounded-full bg-forest-800 py-2 pl-3 pr-4 font-semibold text-white shadow-lift transition hover:bg-forest-700 lg:bottom-6 lg:right-6">
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-leaf-100 text-forest-800"><VoiceIcon /></span>
        <span>{t('assistant.fab')}</span>
      </button>
      {open && (
        <div id="assistant-panel" ref={panel} tabIndex={-1} role="dialog" aria-label={t('assistant.title')}
          className="scroll-contain fixed bottom-[calc(9.5rem+env(safe-area-inset-bottom))] right-3 z-40 max-h-[calc(100dvh-12rem)] w-[min(24rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl bg-white shadow-lift ring-1 ring-forest-900/15 lg:bottom-24 lg:right-6">
          <div className="flex items-start justify-between gap-2 rounded-t-2xl bg-forest-800 p-4 text-white">
            <div><h2 className="font-display text-lg font-semibold">{t('assistant.title')}</h2><p className="text-sm text-leaf-100">{t('assistant.subtitle')}</p></div>
            <button type="button" aria-label={t('common.close')} onClick={() => { setOpen(false); voice.stop(); fab.current?.focus(); }} className="flex size-10 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25"><CloseIcon /></button>
          </div>
          <div className="space-y-3 p-4">
            <p role="status" aria-live="polite" className="rounded-xl bg-leaf-100 p-3 text-forest-900">{messageNow}</p>
            {notice && <p role="status" className="text-sm font-semibold text-forest-800">{notice}</p>}
            <ul className="grid gap-2">
              {SUGGESTIONS.map((s) => (
                <li key={s.intent}><button type="button" className={`${btnSecondary} w-full !justify-start text-left`} onClick={() => { setNotice(''); run(s.intent); }}>{t(s.key)}</button></li>
              ))}
            </ul>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" className={btnSecondary} disabled={!voice.canSpeak} onClick={() => voice.speak(messageNow)}>{t('assistant.listenBtn')}</button>
              <button type="button" className={btnSecondary} disabled={!voice.canListen || voice.listening} aria-pressed={voice.listening} onClick={listen}>{voice.listening ? t('assistant.listening') : t('assistant.speakBtn')}</button>
              <button type="button" className={btnSecondary} disabled={!voice.speaking && !voice.listening} onClick={() => { voice.stop(); voice.stopListening(); }}>{t('assistant.stopBtn')}</button>
            </div>
            {limits.length > 0 && <ul role="note" className="space-y-1 rounded-lg bg-amber-100 p-3 text-sm text-amber-900">{limits.map((l) => <li key={l}>{l}</li>)}</ul>}
            <p className="text-xs text-forest-700">{t('assistant.privacy')}</p>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
