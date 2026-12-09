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
type Role = 'admin' | 'technician' | 'farmer';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const flush = () => act(async () => { await sleep(20); });
async function waitFor(check: () => boolean, label: string) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await act(async () => { await sleep(20); });
  }
  throw new Error(`Délai dépassé : ${label}\n${host.textContent}`);
}

async function mount(path: string, role: Role = 'technician') {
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
const button = (text: string, scope: ParentNode = host) => [...scope.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
const hasButton = (text: string) => !!button(text);
const field = (label: string, scope: ParentNode = host) => [...scope.querySelectorAll('label')].find((l) => l.textContent?.startsWith(label))!.querySelector('input,select,textarea')!;
async function submit(form: Element) { await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); await flush(); }

// ~100 m × 100 m près de Kaffrine (fictif)
const SQUARE = [
  { lng: -15.5005, lat: 14.0995 }, { lng: -15.4995, lat: 14.0995 }, { lng: -15.4995, lat: 14.1005 }, { lng: -15.5005, lat: 14.1005 },
];
async function setRing(ring: unknown) {
  await type(host.querySelector('textarea[aria-label=stub-ring]')!, JSON.stringify(ring));
  await click(button('stub-set-ring'));
}

afterEach(() => { act(() => root.unmount()); host.remove(); sessionStorage.clear(); localStorage.clear(); });

describe('espace technicien — assistant d\'installation (démo)', () => {
  it('liste les clients et propose de reprendre ou de démarrer une installation', async () => {
    await mount('/tech');
    expect(host.textContent).toContain('Nouvelle installation');
    expect(host.textContent).toContain('Jardin Ndiaye');
    expect(host.querySelector('a[href="/tech/install/demo-client-2"]')).not.toBeNull();
  });

  it('crée un client et passe à l\'étape exploitation', async () => {
    await mount('/tech/install/new');
    await type(field('Nom'), 'Thiam');
    await type(field('Nom de l\'exploitation'), 'Ferme Thiam');
    await submit(host.querySelector('form')!);
    await waitFor(() => host.textContent!.includes('Utiliser ma position actuelle'), 'étape exploitation');
    expect(host.textContent).toContain('Ferme Thiam');
  });

  it('parcours complet : parcelle dessinée, drone associé, validation, rapport', async () => {
    await mount('/tech/install/demo-client-2'); // client en configuration, exploitation créée, ni parcelle ni drone
    // l'assistant reprend à la première étape incomplète (parcelles) ; les étapes suivantes restent verrouillées
    await waitFor(() => hasButton('Ajouter une parcelle'), 'étape parcelles');
    const stepBtn = (n: string) => [...host.querySelectorAll('ol[aria-label] button')].find((b) => b.textContent?.includes(n))! as HTMLButtonElement;
    expect(stepBtn('4. Drone').disabled).toBe(true);
    expect(stepBtn('5. Validation').disabled).toBe(true);

    await click(button('Ajouter une parcelle'));
    await click([...host.querySelectorAll('[role=tab]')].find((b) => b.textContent === 'Dessin sur la carte')!);
    await setRing(SQUARE);
    const panel = () => host.querySelector('section[aria-live=polite]')!.textContent!;
    expect(panel()).toMatch(/4 sommets/);
    expect(panel()).toMatch(/Superficie/);
    expect(panel()).toMatch(/1[,.]1\d ha/); // ≈ 108 m × 110 m ≈ 1,19 ha
    expect(panel()).toContain('pas un outil de délimitation cadastrale');

    // un contour qui se croise est refusé et ne peut pas être enregistré
    await setRing([SQUARE[0], SQUARE[2], SQUARE[1], SQUARE[3]]);
    expect(panel()).toContain('Le contour se croise');
    expect((button('Enregistrer') as HTMLButtonElement).disabled).toBe(true);

    await setRing(SQUARE);
    await type(field('Nom de la parcelle'), 'Parcelle Test');
    await type(field('Culture'), 'Maïs');
    await submit(host.querySelector('form')!);
    await waitFor(() => host.textContent!.includes('Parcelle Test — Maïs'), 'parcelle listée');
    expect(host.textContent).toMatch(/1 parcelle\(s\)/);

    await click(button('Étape suivante'));
    await waitFor(() => host.textContent!.includes('Associer un drone à cette exploitation'), 'étape drone');
    await type(field('Drone de l\'inventaire'), 'AGL-000002');
    await type(field('Secret d\'activation'), 'AGLK-faux');
    await click(button('Associer'));
    expect(host.textContent).toContain('identité du drone n\'est pas prouvée');
    await type(field('Secret d\'activation'), 'AGLK-DEMO-0002');
    await click(button('Associer'));
    await waitFor(() => host.textContent!.includes('Identité du drone vérifiée'), 'drone associé');
    expect(host.textContent).toContain('est donc pas simulé'); // le test de synchronisation n'est jamais présenté comme réussi

    await click(button('Étape suivante'));
    await waitFor(() => hasButton('Valider l\'installation'), 'étape validation');
    expect((button('Valider l\'installation') as HTMLButtonElement).disabled).toBe(true); // reconnaissance requise
    await act(async () => { (host.querySelector('input[type=checkbox]') as HTMLInputElement).click(); });
    expect((button('Valider l\'installation') as HTMLButtonElement).disabled).toBe(false);
    await click(button('Valider l\'installation'));
    // validation définitive : une confirmation explicite est demandée, le focus démarre sur « Annuler »
    const dialog = host.querySelector('[role=alertdialog]')!;
    expect(dialog.textContent).toContain('test de synchronisation n\'a pas été effectué');
    expect(document.activeElement).toBe(button('Annuler', dialog));
    await click(button('Annuler', dialog));
    expect(host.querySelector('[role=alertdialog]')).toBeNull();
    await click(button('Valider l\'installation'));
    await click(button('Valider l\'installation', host.querySelector('[role=alertdialog]')!));
    await waitFor(() => host.textContent!.includes('Installation validée'), 'installation validée');

    await click(host.querySelector('a[href="/tech/report/demo-client-2"]')!);
    await waitFor(() => host.textContent!.includes('Superficie totale'), 'rapport');
    expect(host.textContent).toContain('Parcelle Test');
    expect(host.textContent).toContain('AGL-000002');
    expect(host.textContent).toContain('DÉMONSTRATION');
    expect(host.textContent).toContain('Moussa Démo (technicien)');
    expect(hasButton('Exporter (JSON)')).toBe(true);
  });

  it('relevé GPS simulé : identifié comme simulation, points enregistrés, contour fermé, superficie calculée', async () => {
    await mount('/tech/install/demo-client-2?step=3');
    await waitFor(() => hasButton('Ajouter une parcelle'), 'étape parcelles');
    await click(button('Ajouter une parcelle'));
    expect(host.textContent).toContain('SIMULATION');
    await click(button('Démarrer le relevé'));
    for (let i = 0; i < 4; i++) {
      await click(button('Enregistrer ce point'));
      if (i < 3) await click(button('Avancer au point suivant (simulation)'));
    }
    expect(host.textContent).toContain('Superficie provisoire');
    await click(button('Fermer le contour'));
    const panel = host.querySelector('section[aria-live=polite]')!.textContent!;
    expect(panel).toMatch(/4 sommets/);
    expect(panel).toMatch(/Précision moyenne des points : ± 4,8 m/); // 4, 5, 6, 4 → moyenne 4,75 → 4,8
  });

  it('importe un GeoJSON et signale les trous ignorés', async () => {
    await mount('/tech/install/demo-client-2?step=3');
    await waitFor(() => hasButton('Ajouter une parcelle'), 'étape parcelles');
    await click(button('Ajouter une parcelle'));
    await click([...host.querySelectorAll('[role=tab]')].find((b) => b.textContent === 'Importation de fichier')!);
    const ring = [...SQUARE, SQUARE[0]].map((p) => [p.lng, p.lat]);
    const geo = JSON.stringify({ type: 'Feature', properties: { name: 'Champ importé' }, geometry: { type: 'Polygon', coordinates: [ring, ring] } });
    const input = host.querySelector('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [{ name: 'champ.geojson', size: geo.length, text: async () => geo }] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await waitFor(() => host.textContent!.includes('1 polygone(s) trouvé(s)'), 'import');
    expect(host.textContent).toContain('Les trous (zones exclues) sont ignorés');
    await click(button('Utiliser ce polygone'));
    expect((field('Nom de la parcelle') as HTMLInputElement).value).toBe('Champ importé');
    expect(host.querySelector('section[aria-live=polite]')!.textContent).toMatch(/4 sommets/);
  });

  it('refuse un fichier illisible avec un message clair', async () => {
    await mount('/tech/install/demo-client-2?step=3');
    await waitFor(() => hasButton('Ajouter une parcelle'), 'étape parcelles');
    await click(button('Ajouter une parcelle'));
    await click([...host.querySelectorAll('[role=tab]')].find((b) => b.textContent === 'Importation de fichier')!);
    const input = host.querySelector('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [{ name: 'x.geojson', size: 5, text: async () => '{oups' }] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await waitFor(() => host.textContent!.includes('Fichier GeoJSON illisible'), 'erreur import');
  });

  it('un technicien ne voit pas le bouton de suppression de parcelle ; un administrateur oui', async () => {
    await mount('/tech/install/demo-client-1?step=3');
    await waitFor(() => host.textContent!.includes('Parcelle A (fictive)'), 'parcelles');
    expect(hasButton('Supprimer')).toBe(false);
    act(() => root.unmount()); host.remove();
    await mount('/tech/install/demo-client-1?step=3', 'admin');
    await waitFor(() => host.textContent!.includes('Parcelle A (fictive)'), 'parcelles');
    expect(hasButton('Supprimer')).toBe(true);
  });
});
