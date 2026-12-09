import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { createDemoAuth, DEMO_ACCOUNTS } from './auth/demoAuth';
import { I18nProvider } from './i18n/I18nProvider';

vi.mock('./map/MapView', async () => ({ default: (await import('./test/MapViewStub')).MapViewStub }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const flush = () => act(async () => { await sleep(20); });
async function waitFor(check: () => boolean, label: string) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await act(async () => { await sleep(20); });
  }
  throw new Error(`Délai dépassé : ${label}\n${host.textContent}`);
}
const has = (text: string) => host.textContent!.includes(text);
const waitText = (text: string) => waitFor(() => has(text), text);

async function mount(path: string, role: 'farmer' | 'technician' | 'admin' = 'farmer') {
  const service = createDemoAuth();
  const acc = DEMO_ACCOUNTS.find((a) => a.role === role)!;
  await service.signIn(acc.email, acc.password);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<I18nProvider><AuthProvider service={service}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></AuthProvider></I18nProvider>);
  });
  await flush();
}
async function type(el: Element, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}
async function click(el: Element) { await act(async () => { (el as HTMLElement).click(); }); await flush(); }
const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined;
const link = (href: string) => host.querySelector(`a[href="${href}"]`) as HTMLAnchorElement | null;
const field = (label: string) => [...host.querySelectorAll('label')].find((l) => l.textContent?.startsWith(label))!.querySelector('input,select,textarea')!;
const obsLinks = () => [...host.querySelectorAll('ul li a[href^="/app/observations/"]')].map((a) => a.getAttribute('href')!.split('/').pop());
async function submit(form: Element) { await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); await flush(); }

afterEach(() => { act(() => root.unmount()); host.remove(); sessionStorage.clear(); localStorage.clear(); });

describe('espace agriculteur — tableau de bord enrichi', () => {
  it('affiche cultures suivies, parcelles avec statut de suivi, missions récentes et accès rapides', async () => {
    await mount('/app');
    await waitText('Cultures suivies');
    expect(has('Tomates')).toBe(true);
    expect(has('Oignons')).toBe(true);
    expect(has('À regarder')).toBe(true); // les deux parcelles ont des observations nouvelles
    const quick = host.querySelector('nav[aria-label="Accès rapides"]')!;
    expect([...quick.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/app/fields', '/app/observations', '/app/map', '/app/history']);
    expect(link('/app/missions/demo-mission-2')).not.toBeNull();
  });
});

describe('espace agriculteur — filtres d\'observations', () => {
  it('filtre par statut, parcelle, culture, catégorie et date, puis réinitialise', async () => {
    await mount('/app/observations');
    await waitFor(() => obsLinks().length > 0, 'liste');
    expect(obsLinks().sort()).toEqual(['demo-obs-2', 'demo-obs-3', 'demo-obs-4', 'demo-obs-5']);
    await click(button('À examiner')!);
    expect(obsLinks().sort()).toEqual(['demo-obs-3', 'demo-obs-4', 'demo-obs-5']);
    await click(button('Toutes')!);
    expect(obsLinks()).toHaveLength(6);
    await type(field('Parcelle'), 'demo-parcel-2');
    expect(obsLinks().sort()).toEqual(['demo-obs-4', 'demo-obs-5', 'demo-obs-6']);
    expect(has('3 observation(s) affichée(s)')).toBe(true);
    await type(field('Parcelle'), '');
    await type(field('Culture'), 'Tomates');
    expect(obsLinks().sort()).toEqual(['demo-obs-1', 'demo-obs-2', 'demo-obs-3']);
    await type(field('Catégorie d\'anomalie'), 'leaf_spots');
    expect(obsLinks()).toEqual(['demo-obs-3']);
    await type(field('Du'), '2999-01-01'); // aucune observation après cette date
    expect(obsLinks()).toEqual([]);
    await click(button('Réinitialiser les filtres')!);
    expect(obsLinks().sort()).toEqual(['demo-obs-2', 'demo-obs-3', 'demo-obs-4', 'demo-obs-5']);
    expect(button('À suivre')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('conserve le contexte : la fiche propose précédente/suivante dans la liste filtrée et les filtres reviennent', async () => {
    await mount('/app/observations');
    await waitFor(() => obsLinks().length > 0, 'liste');
    await click(button('À examiner')!);
    await click(link('/app/observations/demo-obs-3')!);
    await waitText('Ce qui est observé');
    const nav = host.querySelector('nav[aria-label="Autres observations de la liste"]')!;
    expect(nav.textContent).toContain('sur 3'); // 3 à examiner : obs 3, 4, 5
    expect(nav.querySelectorAll('a')).toHaveLength(1); // 3 et 4/5 sont de la même date : une seule voisine de chaque côté au plus
    await click(link('/app/observations')!);
    await waitFor(() => obsLinks().length > 0, 'liste revenue');
    expect(button('À examiner')!.getAttribute('aria-pressed')).toBe('true');
    expect(obsLinks()).toHaveLength(3);
  });
});

describe('espace agriculteur — fiche d\'observation et parcelles', () => {
  it('n\'invente aucune classe prédite et propose guidage, carte et lecture', async () => {
    await mount('/app/observations/demo-obs-3');
    await waitText('Ce qui est observé');
    expect(has('Classe prédite : non fournie')).toBe(true);
    expect(has('Source du résultat : demo-simulated-0')).toBe(true);
    expect(has('Parcelle : Parcelle A (fictive) · Tomates')).toBe(true);
    expect(link('/app/observations/demo-obs-3/guide')).not.toBeNull();
    expect(link('/app/map?parcel=demo-parcel-1')).not.toBeNull();
    expect(button('Écouter l\'explication')).toBeDefined();
  });

  it('la liste des parcelles montre variété/suivi/observations et mène à la carte et à l\'historique de la parcelle', async () => {
    await mount('/app/fields');
    await waitText('Parcelle A (fictive)');
    expect(has('3 observation(s) au total')).toBe(true); // parcelle A : obs 1, 2, 3
    expect(has('Dernière :')).toBe(true);
    expect(link('/app/map?parcel=demo-parcel-1')).not.toBeNull();
    expect(link('/app/history?parcel=demo-parcel-2')).not.toBeNull();
  });

  it('la fiche d\'une parcelle montre ses observations sur la carte', async () => {
    await mount('/app/fields/demo-parcel-1');
    await waitFor(() => !!host.querySelector('[data-testid=map]'), 'carte');
    expect(host.querySelector('[data-testid=map]')!.getAttribute('data-markers')).toBe('3');
  });

  it('l\'historique peut être limité à une parcelle', async () => {
    await mount('/app/history?parcel=demo-parcel-1');
    await waitText('Historique de la parcelle : Parcelle A (fictive)');
    expect(link('/app/missions/demo-mission-4')).toBeNull(); // mission en échec sur la parcelle B seulement
    expect(link('/app/missions/demo-mission-2')).not.toBeNull();
    await click(button('Tout l\'historique')!);
    expect(link('/app/missions/demo-mission-4')).not.toBeNull();
  });
});

describe('espace agriculteur — carte', () => {
  it('toucher une parcelle affiche sa fiche ; les marqueurs sont colorés selon le statut', async () => {
    await mount('/app/map');
    await waitFor(() => !!host.querySelector('[data-zone=demo-parcel-2]'), 'zone');
    expect(host.querySelector('[data-marker=demo-obs-3]')!.getAttribute('data-tone')).toBe('alert'); // nouvelle
    expect(host.querySelector('[data-marker=demo-obs-2]')!.getAttribute('data-tone')).toBe('ok'); // en suivi
    expect(host.querySelector('[data-marker=demo-obs-1]')!.getAttribute('data-tone')).toBe('done'); // réglée
    await click(host.querySelector('[data-zone=demo-parcel-2]')!);
    await waitText('Parcelle B (fictive)');
    expect(link('/app/fields/demo-parcel-2')).not.toBeNull();
    expect(host.querySelector('[data-zone=demo-parcel-2]')!.getAttribute('data-selected')).toBe('true');
  });

  it('« Ma position » en démonstration est une position SIMULÉE, annoncée comme telle', async () => {
    await mount('/app/map');
    await waitFor(() => !!host.querySelector('[data-testid=map]'), 'carte');
    expect(host.querySelector('[data-testid=map]')!.getAttribute('data-me')).toBe('false');
    await click(button('Ma position')!);
    await waitText('POSITION SIMULÉE');
    expect(host.querySelector('[data-testid=map]')!.getAttribute('data-me')).toBe('true');
  });
});

describe('espace agriculteur — missions', () => {
  it('filtre par état et résume les observations générées', async () => {
    await mount('/app/missions');
    await waitText('Missions');
    const missionLinks = () => host.querySelectorAll('a[href^="/app/missions/"]').length;
    expect(missionLinks()).toBe(4);
    await click(button('En échec')!);
    expect(missionLinks()).toBe(1);
    await click(button('Terminées')!);
    expect(missionLinks()).toBe(2);
    await click(link('/app/missions/demo-mission-2')!);
    await waitText('observation(s) générée(s)');
    expect(has('4 observation(s) générée(s), dont 4 à suivre')).toBe(true);
  });
});

describe('espace agriculteur — guidage', () => {
  it('une observation de démonstration n\'est jamais guidée « en vrai » : bandeaux et simulation étiquetés', async () => {
    await mount('/app/observations/demo-obs-3/guide');
    await waitText('Guidage vers l\'observation');
    expect(has('DÉMONSTRATION : les coordonnées de cette observation sont fictives')).toBe(true);
    expect(has('SIMULATION : votre position est fictive')).toBe(true);
    await click(button('Lancer la simulation')!);
    await waitText('Direction générale');
    expect(has('Précision simulée')).toBe(true);
    expect(has('pas un itinéraire praticable')).toBe(true);
    expect(host.querySelector('[role=img][aria-label^="Direction générale"]')).not.toBeNull();
    expect(host.querySelector('[data-testid=map]')!.getAttribute('data-me')).toBe('true');
  });
  it('une observation inconnue donne un message', async () => {
    await mount('/app/observations/inconnue/guide');
    await waitText('Observation introuvable');
  });
});

describe('assistant de l\'espace agriculteur', () => {
  it('répond avec les données réelles, ouvre la rubrique demandée et dit ses limites sans voix', async () => {
    await mount('/app');
    await waitText('Besoin d\'aide ?');
    await click(button('Besoin d\'aide ?')!);
    const panel = host.querySelector('[role=dialog]')!;
    expect(panel.textContent).toContain('Ce navigateur ne sait pas lire à voix haute');
    expect(panel.textContent).toContain('ne propose pas la reconnaissance vocale');
    await click([...panel.querySelectorAll('button')].find((b) => b.textContent === 'Montre-moi mes parcelles')!);
    await waitText('Mes champs');
    expect(host.querySelector('[role=dialog]')!.textContent).toContain('Votre exploitation compte 2 parcelle(s)');
    expect(host.querySelector('[role=dialog]')!.textContent).toContain('Parcelle A (fictive) (Tomates)');
  });

  it('lit l\'observation ouverte, en signalant qu\'elle est simulée et qu\'aucun diagnostic n\'est posé', async () => {
    await mount('/app/observations/demo-obs-3');
    await waitText('Ce qui est observé');
    await click(button('Écouter l\'explication')!);
    const msg = host.querySelector('[role=dialog] [role=status]')!.textContent!;
    expect(msg).toContain('Observation : Taches sur les feuilles');
    expect(msg).toContain('Cette observation est simulée');
    expect(msg).toContain('Aucun diagnostic n\'a été posé');
  });

  it('utilise la synthèse vocale du navigateur quand elle existe, et la reconnaissance pour comprendre une commande', async () => {
    const spoken: string[] = [];
    const g = globalThis as unknown as Record<string, unknown>;
    g.SpeechSynthesisUtterance = class { text: string; lang = ''; rate = 1; voice: unknown = null; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(text: string) { this.text = text; } };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'fr-FR', name: 'Voix test' }], speak: (u: { text: string }) => spoken.push(u.text), cancel: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined } });
    class FakeRecognition {
      lang = ''; interimResults = false; maxAlternatives = 1;
      onresult: ((e: { results: Array<Array<{ transcript: string }>> }) => void) | null = null; onerror: unknown = null; onend: (() => void) | null = null;
      start() { setTimeout(() => this.onresult?.({ results: [[{ transcript: 'Quelles sont mes missions ?' }]] }), 0); }
      stop() { /* rien */ } abort() { /* rien */ }
    }
    g.webkitSpeechRecognition = FakeRecognition;
    try {
      await mount('/app');
      await click(button('Besoin d\'aide ?')!);
      const panel = () => host.querySelector('[role=dialog]')!;
      expect(panel().textContent).not.toContain('ne sait pas lire');
      await click(button('Parler')!);
      await waitText('Vous avez 4 mission(s)');
      expect(has('J\'ai entendu : « Quelles sont mes missions ? »')).toBe(true);
      expect(spoken.at(-1)).toContain('Vous avez 4 mission(s)');
      expect(has('Missions')).toBe(true);
    } finally {
      delete g.SpeechSynthesisUtterance; delete g.webkitSpeechRecognition;
      delete (window as unknown as Record<string, unknown>).speechSynthesis;
    }
  });
});

describe('espace technicien — installation enrichie', () => {
  it('relève la région et la langue préférée du client', async () => {
    await mount('/tech/install/new', 'technician');
    await type(field('Nom'), 'Thiam');
    await type(field('Nom de l\'exploitation'), 'Ferme Thiam');
    await type(field('Région'), 'Kaffrine');
    await type(field('Langue préférée'), 'en');
    await submit(host.querySelector('form')!);
    await waitText('Ferme Thiam');
    await click([...host.querySelectorAll('ol button')].find((b) => b.textContent!.includes('Client'))!);
    await waitText('Kaffrine');
    expect(has('Langue : English')).toBe(true);
  });

  it('configure le matériel du drone associé : enregistré, repris dans le récapitulatif, jamais présenté comme un test de liaison', async () => {
    await mount('/tech/install/demo-client-1?step=4', 'technician');
    await waitText('Configuration matérielle du drone');
    expect(has('PAS que la liaison radio')).toBe(true);
    await type(field('Caméra installée'), 'Cam 4K');
    await type(field('Module GPS'), 'GNSS-1');
    await type(field('État à la livraison'), 'verified');
    await submit(host.querySelector('form[aria-label="Configuration matérielle du drone"]')!);
    await waitText('Configuration du drone enregistrée.');
    await click([...host.querySelectorAll('ol button')].find((b) => b.textContent!.includes('Récapitulatif') || b.textContent!.includes('Validation'))!);
    await waitText('Configuration du drone');
    expect(has('Cam 4K')).toBe(true);
    expect(has('Vérifié par le technicien')).toBe(true);
    expect(has('Non testée')).toBe(true);
  });

  it('retrouve un brouillon de parcelle interrompu (saisie et points) après réouverture', async () => {
    await mount('/tech/install/demo-client-2?step=3', 'technician');
    await waitText('Ajouter une parcelle');
    await click(button('Ajouter une parcelle')!);
    await type(field('Nom de la parcelle'), 'Parcelle brouillon');
    await type(field('Culture'), 'Maïs');
    await click([...host.querySelectorAll('[role=tab]')].find((b) => b.textContent === 'Dessin sur la carte')!);
    await waitFor(() => !!host.querySelector('textarea[aria-label=stub-ring]'), 'carte de dessin');
    expect(host.querySelector('[data-testid=map]')!.getAttribute('data-vertex-kind')).toBe('manual');
    await type(host.querySelector('textarea[aria-label=stub-ring]')!, JSON.stringify([{ lng: -15.5005, lat: 14.0995 }, { lng: -15.4995, lat: 14.0995 }, { lng: -15.4995, lat: 14.1005 }]));
    await click(button('stub-set-ring')!);
    expect(JSON.parse(localStorage.getItem('agrilynx.parcelDraft.demo-client-2.new')!).ring).toHaveLength(3);
    // l'appareil s'éteint : on rouvre l'application
    act(() => root.unmount()); host.remove();
    await mount('/tech/install/demo-client-2?step=3', 'technician');
    await waitText('Ajouter une parcelle');
    await click(button('Ajouter une parcelle')!);
    await waitText('Brouillon retrouvé');
    expect((field('Nom de la parcelle') as HTMLInputElement).value).toBe('Parcelle brouillon');
    expect(has('3 point(s)')).toBe(true);
    await click(button('Effacer le brouillon')!);
    expect((field('Nom de la parcelle') as HTMLInputElement).value).toBe('');
    expect(localStorage.getItem('agrilynx.parcelDraft.demo-client-2.new')).toBeNull();
  });
});
