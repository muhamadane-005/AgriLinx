import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { createDemoAuth, DEMO_ACCOUNTS } from './auth/demoAuth';
import { I18nProvider } from './i18n/I18nProvider';
import { IrrigationPage } from './pages/farmer/IrrigationPage';

// jsdom n'a pas de WebGL : un faux moteur enregistre les commandes et laisse le test déclencher les rappels.
const h = vi.hoisted(() => ({ instances: [] as Array<Record<string, any>> }));
vi.mock('./sim/FieldSimulation', () => {
  class FieldSimulation {
    calls: string[] = [];
    constructor(public host: HTMLElement, public cb: Record<string, (...a: any[]) => void>, public opts: unknown) { h.instances.push(this as unknown as Record<string, any>); }
    startFlight() { this.calls.push('flight'); }
    guide() { this.calls.push('guide'); }
    markTreated() { this.calls.push('treat'); }
    setCamera(m: string) { this.calls.push(`cam:${m}`); }
    setSpeed(v: number) { this.calls.push(`speed:${v}`); }
    toggleManual() { this.calls.push('manual'); }
    toggleFault() { this.calls.push('fault'); }
    nudgeCamera() { this.calls.push('nudge'); }
    dispose() { this.calls.push('dispose'); }
  }
  return { FieldSimulation };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const flush = () => act(async () => { await sleep(20); });
async function mountApp(path: string, role?: 'farmer' | 'admin' | 'technician') {
  const service = createDemoAuth();
  if (role) { const acc = DEMO_ACCOUNTS.find((a) => a.role === role)!; await service.signIn(acc.email, acc.password); }
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(<I18nProvider><AuthProvider service={service}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></AuthProvider></I18nProvider>); });
  // la page de démonstration est chargée à la demande : attendre qu'elle soit affichée (lent quand la machine est chargée)
  for (let i = 0; i < 250 && (host.querySelector('[role=status]')?.textContent?.includes('Chargement') || !host.textContent); i++) await flush();
  await flush();
}
async function click(el: Element) { await act(async () => { (el as HTMLElement).click(); }); await flush(); }
const button = (text: string, scope: ParentNode = host) => [...scope.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
const sim = () => h.instances[h.instances.length - 1]!;
const fire = async (name: string, ...args: unknown[]) => { await act(async () => { sim().cb[name]!(...args); }); };

beforeEach(() => { h.instances.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); sessionStorage.clear(); localStorage.clear(); });

describe('démonstration 3D (publique, simulée)', () => {
  it('est accessible sans compte, se dit simulation et décrit les cinq étapes', async () => {
    await mountApp('/demo');
    expect(host.querySelector('h1')!.textContent).toBe('Démonstration : comment ça marche');
    expect(host.querySelector('[role=note]')!.textContent).toContain('SIMULATION');
    const steps = [...host.querySelectorAll('ol li')].map((li) => li.querySelector('p')!.textContent);
    expect(steps).toEqual(['1Photo', '2IA', '3GPS', '4Voix', '5Arrosage']);
    expect(host.textContent).toContain('démarre sous 30 % et s\'arrête à 70 %');
    expect(host.querySelector('a[href="/login"]')).not.toBeNull(); // invité : « Se connecter »
    expect(h.instances).toHaveLength(1);
  });

  it('pilote le moteur : survol, guidage seulement quand un signe est repéré, caméra, vitesse, recommencer', async () => {
    await mountApp('/demo');
    expect((button('Guider le cultivateur') as HTMLButtonElement).disabled).toBe(true);
    await click(button('Lancer le survol'));
    expect(sim().calls).toContain('flight');
    await fire('onFlight', 'fly');
    expect((button('Survol en cours…') as HTMLButtonElement).disabled).toBe(true);
    await fire('onStep', 0, true);
    expect(host.querySelector('ol li[aria-current=step]')!.textContent).toContain('Photo');

    await fire('onStats', { analyzed: 40, detected: 1, treated: 0, water: 12.4 });
    await fire('onEvent', { k: 'detected', crop: 'mil', conf: 87, gps: '14.10600° N · 15.55200° O' }, 75);
    expect(host.textContent).toContain('Signe détecté sur Mil : Jaunissement des feuilles. Confiance 87 %');
    expect(host.textContent).toContain('01:15');
    await fire('onGuideAvailable', true);
    await click(button('Guider le cultivateur'));
    expect(sim().calls).toContain('guide');

    await click(button('Suivre le drone'));
    expect(sim().calls).toContain('cam:drone');
    expect(button('Suivre le drone').getAttribute('aria-pressed')).toBe('true');
    const range = host.querySelector('input[type=range]') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(range, '3');
      range.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(sim().calls).toContain('speed:3');

    const first = sim();
    await click(button('Recommencer'));
    expect(first.calls).toContain('dispose');
    expect(h.instances).toHaveLength(2);
    expect(host.textContent).not.toContain('Signe détecté sur Mil'); // le journal est vidé
  });

  it('la fiche d\'observation rappelle que ce n\'est pas un diagnostic et permet de marquer comme traitée', async () => {
    await mountApp('/demo');
    await fire('onObservation', { crop: 'ara', conf: 91, gps: '14.10590° N · 15.55120° O' });
    const card = host.querySelector('section[aria-labelledby=obs-title]')!;
    expect(card.textContent).toContain('Taches sur les feuilles');
    expect(card.textContent).toContain('91 %');
    expect(card.textContent).toContain('À vérifier');
    expect(card.textContent).toContain('pas un diagnostic');
    await click(button('Marquer comme traitée'));
    expect(sim().calls).toContain('treat');
    await fire('onObservation', null);
    expect(host.querySelector('section[aria-labelledby=obs-title]')).toBeNull();
  });

  it('affiche l\'arrosage et relaie les commandes (arrêt manuel, panne simulée)', async () => {
    await mountApp('/demo');
    await fire('onIrrigation', { moisture: 28, reading: 22, pump: false, manual: false, fault: true, locked: true, sensorAlert: true, litres: 40 }, [{ moisture: 30, pump: false }, { moisture: 28, pump: true }]);
    expect(host.textContent).toContain('BLOQUÉE (sécurité)');
    expect(host.textContent).toContain('22 %');
    expect(host.textContent).toContain('figée');
    expect(host.querySelector('svg[role=img] polyline')).not.toBeNull();
    await click(button('Réparer le capteur'));
    await click(button('Arrêt manuel'));
    expect(sim().calls).toEqual(expect.arrayContaining(['fault', 'manual']));
  });

  it('le texte du journal suit la langue (anglais)', async () => {
    await mountApp('/demo');
    await fire('onEvent', { k: 'landed', analyzed: 240, toCheck: 3 }, 5);
    expect(host.textContent).toContain('Survol terminé : 240 plantes analysées, 3 à vérifier.');
    const select = host.querySelector('select') as HTMLSelectElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(select, 'en');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(host.textContent).toContain('Flight over: 240 plants analysed, 3 to check.');
    expect(host.querySelector('h1')!.textContent).toBe('Demo: how it works');
  });

  it('signale clairement un navigateur sans WebGL', async () => {
    await mountApp('/demo');
    await fire('onUnsupported');
    expect(host.querySelector('[role=alert]')!.textContent).toContain('WebGL indisponible');
    expect((button('Lancer le survol') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('accès à la démonstration depuis l\'application', () => {
  it('la connexion propose la démonstration sans compte', async () => {
    await mountApp('/login');
    expect(host.querySelector('a[href="/demo"]')!.textContent).toContain('sans compte');
  });

  it('un utilisateur connecté retrouve son espace depuis la démonstration ; le menu du compte la propose à tous les rôles', async () => {
    await mountApp('/demo', 'farmer');
    expect(host.querySelector('a[href="/app"]')).not.toBeNull();
    act(() => root.unmount()); host.remove();
    await mountApp('/tech', 'technician');
    await click(host.querySelector('button[aria-expanded]')!);
    expect(host.querySelector('a[href="/demo"]')).not.toBeNull();
  });
});

describe('page Arrosage de l\'espace agriculteur', () => {
  it('démo : simulation annoncée, panne simulée journalisée', async () => {
    await mountApp('/app/irrigation', 'farmer');
    expect(host.textContent).toContain('SIMULATION — aucun capteur ni aucune pompe réels');
    expect(host.textContent).toContain('ARRÊT');
    await click(button('Simuler une panne de capteur'));
    expect(host.textContent).toContain('Panne simulée : le capteur reste bloqué sur une valeur basse.');
    expect(button('Réparer le capteur')).toBeDefined();
  });

  it('production : aucune valeur inventée, un message clair', async () => {
    const service = { ...createDemoAuth(), mode: 'production' as const };
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root.render(<I18nProvider><AuthProvider service={service}><MemoryRouter><IrrigationPage /></MemoryRouter></AuthProvider></I18nProvider>); });
    await flush();
    expect(host.textContent).toContain('Aucun capteur d\'arrosage connecté');
    expect(host.textContent).not.toContain('SIMULATION');
    expect(host.querySelector('[role=status]')).toBeNull();
  });
});
