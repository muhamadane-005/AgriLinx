import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { createDemoAuth, DEMO_ACCOUNTS } from './auth/demoAuth';
import { I18nProvider } from './i18n/I18nProvider';
import { getDemoTarget } from './pages/sync/SyncPage';
import { createSimulatedPackage } from './sync/simulated';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const flush = () => act(async () => { await sleep(20); });
async function waitFor(check: () => boolean, label: string, tries = 300) {
  for (let i = 0; i < tries; i++) {
    if (check()) return;
    await act(async () => { await sleep(20); });
  }
  throw new Error(`Délai dépassé : ${label}\n${host.textContent}`);
}
const has = (s: string) => host.textContent!.includes(s);
async function mount(path: string, role: 'admin' | 'technician' | 'farmer' = 'technician') {
  const service = createDemoAuth();
  const acc = DEMO_ACCOUNTS.find((a) => a.role === role)!;
  await service.signIn(acc.email, acc.password);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(<I18nProvider><AuthProvider service={service}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></AuthProvider></I18nProvider>); });
  await flush();
}
async function click(el: Element) { await act(async () => { (el as HTMLElement).click(); }); await flush(); }
const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);

afterEach(() => { act(() => root.unmount()); host.remove(); sessionStorage.clear(); localStorage.clear(); });

describe('AgriLYNX Sync (démonstration)', () => {
  it('annonce la simulation, la règle « jamais de suppression » et l\'adaptateur Wi-Fi indisponible', async () => {
    await mount('/sync');
    expect(host.querySelector('h1')!.textContent).toBe('Synchronisation des drones');
    expect(host.querySelector('[role=note]')!.textContent).toContain('simulé en mémoire');
    expect(has('ne supprime jamais les fichiers d\'origine')).toBe(true);
    expect(has('aucun protocole n\'est supposé')).toBe(true);
    expect(button('Envoyer à la plateforme')).toBeUndefined(); // rien à envoyer sans mission vérifiée
  });

  it('mission valide : vérifications conformes, envoi, confirmation du serveur, historique', async () => {
    await mount('/sync');
    await click(button('Mission valide')!);
    await waitFor(() => has('La mission est conforme : vous pouvez l\'envoyer.'), 'vérification');
    const labels = [...host.querySelectorAll('section[aria-labelledby=sync-checks] li > p')].map((p) => p.textContent);
    expect(labels).toHaveLength(7);
    expect(labels.every((l) => l!.includes('Conforme'))).toBe(true);
    expect(host.querySelector('dl[aria-label="Contenu de la mission"]')!.textContent).toContain('AGL-000001');
    await click(button('Envoyer à la plateforme')!);
    await waitFor(() => has('Reçue et vérifiée par le serveur (démonstration)'), 'réception');
    expect(host.querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('100');
    const row = host.querySelector('section[aria-labelledby=sync-step4] li')!;
    expect(row.textContent).toContain('3 fichier(s) revérifié(s)');
    expect(row.textContent).toContain('Reçue');
  });

  it('fichier altéré : l\'échec désigne le fichier et l\'envoi est impossible', async () => {
    await mount('/sync');
    await click(button('Fichier altéré')!);
    await waitFor(() => has('n\'est pas conforme'), 'vérification');
    expect(has('video/flight.demo.bin a été altéré ou mal copié')).toBe(true);
    expect(has('Altéré')).toBe(true);
    expect(button('Envoyer à la plateforme')).toBeUndefined();
    expect(host.querySelector('section[aria-labelledby=sync-step3]')).toBeNull();
  });

  it('drone inconnu et heures incohérentes sont refusés avec une explication', async () => {
    await mount('/sync');
    await click(button('Drone inconnu')!);
    await waitFor(() => has('n\'existe pas dans l\'inventaire AgriLYNX'), 'drone');
    await click(button('Heures incohérentes')!);
    await waitFor(() => has('en dehors de la période de la mission'), 'heures');
    expect(button('Envoyer à la plateforme')).toBeUndefined();
  });

  it('coupure réseau : l\'envoi s\'interrompt puis reprend là où il s\'était arrêté', async () => {
    await mount('/sync');
    await click(button('Mission valide')!);
    await waitFor(() => !!button('Envoyer à la plateforme'), 'prêt à envoyer');
    getDemoTarget().injectNetworkFailures(5);
    await click(button('Envoyer à la plateforme')!);
    await waitFor(() => has('Envoi interrompu'), 'interruption');
    expect(has('sans tout renvoyer')).toBe(true);
    await click(button('Reprendre l\'envoi')!);
    await waitFor(() => has('Reçue et vérifiée par le serveur'), 'reprise');
  });

  it('import manuel : un dossier de mission choisi sur disque est vérifié et marqué « Import manuel »', async () => {
    await mount('/sync');
    const sim = createSimulatedPackage('ok');
    const picked = [...sim.files].map(([path, f]) => Object.assign(f, { webkitRelativePath: `CARTE_SD/MISSION/${path}` }));
    const input = host.querySelector('input[aria-label="Choisir un dossier"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: picked, configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await waitFor(() => has('La mission est conforme'), 'vérification');
    expect(has('Import manuel')).toBe(true);
    expect(has('MISSION')).toBe(true);
  });

  it('dossier sans manifeste : message précis, rien n\'est envoyé', async () => {
    await mount('/sync');
    const input = host.querySelector('input[aria-label="Choisir des fichiers"]') as HTMLInputElement;
    const sim = createSimulatedPackage('ok');
    Object.defineProperty(input, 'files', { value: [sim.files.get('video/flight.demo.bin')!], configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await waitFor(() => has('manifest.json est introuvable'), 'manifeste absent');
    expect(button('Envoyer à la plateforme')).toBeUndefined();
  });

  it('accessible à l\'administrateur par le menu, au technicien par l\'accueil, pas à l\'agriculteur', async () => {
    await mount('/tech');
    expect(host.querySelector('a[href="/sync"]')).not.toBeNull();
    act(() => root.unmount()); host.remove();
    await mount('/admin', 'admin');
    expect(host.querySelector('a[href="/sync"]')).not.toBeNull();
    act(() => root.unmount()); host.remove();
    await mount('/sync', 'farmer');
    expect(has('Accès non autorisé')).toBe(true);
  });
});
