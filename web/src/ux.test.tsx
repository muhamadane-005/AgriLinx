import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { createDemoAuth, DEMO_ACCOUNTS } from './auth/demoAuth';
import { I18nProvider } from './i18n/I18nProvider';
import { ConfirmDialog } from './ui/ConfirmDialog';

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
const has = (t: string) => host.textContent!.includes(t);
async function mount(path: string, role: 'farmer' | 'admin' | 'technician') {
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
async function click(el: Element) { await act(async () => { (el as HTMLElement).click(); }); await flush(); }
const button = (text: string, scope: ParentNode = host) => [...scope.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
const hrefs = (nav: Element) => [...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'));
const navs = () => [...host.querySelectorAll('nav[aria-label="Navigation principale"]')];
async function key(el: Element, k: string, shiftKey = false) {
  await act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true })); });
}

afterEach(() => { act(() => root.unmount()); host.remove(); sessionStorage.clear(); localStorage.clear(); });

describe('navigation commune, selon le rôle', () => {
  it('administrateur : menu complet avec accès à l\'assistant d\'installation ; 5 entrées dans la barre du téléphone', async () => {
    await mount('/admin', 'admin');
    const [side, bottom] = navs();
    expect(hrefs(side)).toEqual(['/admin', '/admin/clients', '/admin/drones', '/admin/farms', '/tech', '/sync', '/ia', '/admin/users']);
    expect(hrefs(bottom)).toEqual(['/admin', '/admin/clients', '/admin/drones', '/admin/farms', '/tech']);
    expect(side.querySelector('a[aria-current=page]')!.getAttribute('href')).toBe('/admin');
  });

  it('agriculteur : 9 rubriques sur grand écran, 5 sur téléphone ; les autres dans le menu du compte', async () => {
    await mount('/app/fields', 'farmer');
    const [side, bottom] = navs();
    expect(hrefs(side)).toHaveLength(9);
    expect(hrefs(bottom)).toEqual(['/app', '/app/fields', '/app/observations', '/app/missions', '/app/map']);
    expect(side.querySelector('a[aria-current=page]')!.getAttribute('href')).toBe('/app/fields');
    await click(host.querySelector('button[aria-expanded]')!);
    const menu = document.getElementById(host.querySelector('button[aria-expanded]')!.getAttribute('aria-controls')!)!;
    expect(hrefs(menu)).toEqual(['/app/irrigation', '/app/history', '/ia', '/app/profile', '/demo']);
  });

  it('menu latéral : sections nommées, repli mémorisé sur l\'appareil, libellés toujours lisibles par les lecteurs d\'écran', async () => {
    await mount('/admin', 'admin');
    const side = navs()[0]!;
    expect([...side.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Pilotage', 'Terrain', 'Administration']);
    const aside = host.querySelector('aside')!;
    expect(aside.className).toContain('lg:w-64');
    await click(button('Réduire le menu'));
    expect(host.querySelector('aside')!.className).not.toContain('lg:w-64');
    expect(localStorage.getItem('agrilynx.nav.collapsed')).toBe('1');
    // réduit : les libellés restent dans le DOM (sr-only), et le bouton propose de l'agrandir
    expect(side.querySelector('a[href="/admin/clients"]')!.textContent).toBe('Clients');
    expect(host.querySelector('button[aria-label="Agrandir le menu"]')).not.toBeNull();
    await click(host.querySelector('button[aria-label="Agrandir le menu"]')!);
    expect(host.querySelector('aside')!.className).toContain('lg:w-64');
    expect(localStorage.getItem('agrilynx.nav.collapsed')).toBe('0');
  });

  it('menu latéral : la préférence « réduit » est relue au chargement suivant', async () => {
    localStorage.setItem('agrilynx.nav.collapsed', '1');
    await mount('/admin', 'admin');
    expect(host.querySelector('aside')!.className).not.toContain('lg:w-64');
    expect(host.querySelector('button[aria-label="Agrandir le menu"]')).not.toBeNull();
  });

  it('listes d\'administration : vrai tableau avec en-têtes de colonnes (une carte par ligne sur téléphone, même balisage)', async () => {
    await mount('/admin/drones', 'admin');
    await waitFor(() => host.querySelector('table') !== null, 'tableau des drones');
    const heads = [...host.querySelectorAll('thead th[scope=col]')].map((th) => th.textContent);
    expect(heads).toEqual(['Drone', 'Modèle et n° de série', 'Propriétaire', 'Dernière synchronisation', 'Actions']);
    expect(host.querySelector('table caption')!.textContent).toBe('Drones');
    expect(host.querySelectorAll('tbody tr').length).toBe(3);
    // chaque cellule porte son étiquette pour la présentation « carte » du téléphone
    expect([...host.querySelectorAll('tbody tr:first-child td[data-label]')].map((td) => td.getAttribute('data-label'))).toEqual(['Modèle et n° de série', 'Propriétaire', 'Dernière synchronisation']);
  });

  it('technicien : pas de menu latéral (un seul espace), mais un fil d\'Ariane', async () => {
    await mount('/tech/install/demo-client-2', 'technician');
    await waitFor(() => has('Assistant d\'installation'), 'assistant');
    expect(navs()).toHaveLength(0);
    const crumbs = host.querySelector('nav[aria-label="Fil d\'Ariane"]')!;
    expect(crumbs.textContent).toContain('Installations');
    expect(crumbs.querySelector('a[href="/tech"]')).not.toBeNull();
    expect(crumbs.querySelector('[aria-current=page]')!.textContent).toContain('Fatou Ndiaye');
  });

  it('même une page introuvable garde le menu : jamais d\'impasse', async () => {
    await mount('/page-inconnue', 'farmer');
    expect(has('Page introuvable')).toBe(true);
    expect(navs()).toHaveLength(2);
  });

  it('lien d\'évitement vers le contenu principal, et un seul titre de niveau 1 par page', async () => {
    await mount('/admin/clients', 'admin');
    expect(host.querySelector('a[href="#main"]')!.textContent).toBe('Aller au contenu principal');
    expect(host.querySelector('main#main')).not.toBeNull();
    expect(host.querySelectorAll('h1')).toHaveLength(1);
  });
});

describe('menu du compte', () => {
  it('s\'ouvre, indique l\'identité, se ferme avec Échap en rendant le focus, et permet de se déconnecter', async () => {
    await mount('/admin', 'admin');
    const trigger = host.querySelector('button[aria-expanded]') as HTMLButtonElement;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    await click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(has('admin@demo.agrilynx.test')).toBe(true);
    await key(trigger, 'Escape');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    await click(trigger);
    await click(button('Se déconnecter'));
    await waitFor(() => has('Se connecter'), 'retour à la connexion');
  });
});

describe('actions sensibles : confirmation', () => {
  it('désactiver un compte demande confirmation, annuler ne change rien, confirmer applique et notifie', async () => {
    await mount('/admin/users', 'super_admin' as never);
    await waitFor(() => has('Moussa Démo'), 'comptes');
    const row = () => [...host.querySelectorAll('tbody tr')].find((li) => li.textContent?.includes('Moussa Démo (technicien)'))!;
    await click(button('Désactiver', row()));
    const dialog = host.querySelector('[role=alertdialog]')!;
    expect(dialog.textContent).toContain('Désactiver ce compte ?');
    expect(dialog.textContent).toContain('Moussa Démo (technicien)');
    await click(button('Annuler', dialog));
    expect(row().textContent).not.toContain('Désactivé');
    await click(button('Désactiver', row()));
    await click(button('Désactiver le compte', host.querySelector('[role=alertdialog]')!));
    await waitFor(() => !host.querySelector('[role=alertdialog]'), 'fermeture');
    expect(row().textContent).toContain('Désactivé');
    expect(host.querySelector('[role=region][aria-label=Notifications]')!.textContent).toContain('Compte de Moussa Démo (technicien) désactivé.');
  });

  it('retirer un drone du service passe par une confirmation dédiée', async () => {
    await mount('/admin/drones', 'admin');
    await waitFor(() => has('AGL-000002'), 'drones');
    const card = [...host.querySelectorAll('tbody tr')].find((li) => li.textContent?.includes('AGL-000002'))!;
    await click(button('Retirer du service', card));
    expect(host.querySelector('[role=alertdialog]')!.textContent).toContain('Retirer du service');
    await click(button('Retirer du service', host.querySelector('[role=alertdialog]')!));
    await waitFor(() => [...host.querySelectorAll('tbody tr')].find((li) => li.textContent?.includes('AGL-000002'))!.textContent!.includes('Retiré du service'), 'drone retiré');
    expect(host.querySelector('[role=region][aria-label=Notifications]')!.textContent).toContain('Action effectuée sur le drone AGL-000002');
  });
});

describe('retours d\'action', () => {
  it('enregistrer un client affiche une notification de succès qui peut être fermée', async () => {
    await mount('/admin/clients', 'admin');
    await waitFor(() => has('Nouveau client'), 'page');
    await click(button('Nouveau client'));
    const lastName = [...host.querySelectorAll('label')].find((l) => l.textContent?.startsWith('Nom'))!.querySelector('input')!;
    const farm = [...host.querySelectorAll('label')].find((l) => l.textContent?.startsWith('Nom de l\'exploitation'))!.querySelector('input')!;
    for (const [el, v] of [[lastName, 'Gueye'], [farm, 'Ferme Gueye']] as const) {
      await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
    }
    expect(has('Les champs marqués d\'une * sont obligatoires.')).toBe(true);
    await act(async () => { host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await waitFor(() => has('Client enregistré.'), 'notification');
    await click(host.querySelector('button[aria-label="Fermer la notification"]')!);
    expect(has('Client enregistré.')).toBe(false);
  });

  it('une liste sans client affiche un état vide explicite ; un filtre sans résultat propose d\'effacer', async () => {
    await mount('/admin/clients', 'admin');
    await waitFor(() => has('Nouveau client'), 'page');
    const search = host.querySelector('input[type=search]') as HTMLInputElement;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'zzz'); search.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(has('Aucun résultat pour cette recherche')).toBe(true);
    await click(button('Effacer la recherche'));
    expect(has('Mamadou Diallo')).toBe(true);
  });
});

describe('boîte de confirmation (accessibilité)', () => {
  function Harness({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
    return (
      <I18nProvider>
        <button id="opener">Ouvrir</button>
        <ConfirmDialog open title="Titre" message="Message" confirmLabel="Valider" onConfirm={onConfirm} onCancel={onCancel} />
      </I18nProvider>
    );
  }
  it('rôle, nom et description accessibles ; focus piégé ; Échap annule', async () => {
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
    const calls: string[] = [];
    await act(async () => { root.render(<Harness onConfirm={() => calls.push('ok')} onCancel={() => calls.push('cancel')} />); });
    const d = host.querySelector('[role=alertdialog]')!;
    expect(d.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(d.getAttribute('aria-labelledby')!)!.textContent).toBe('Titre');
    expect(document.getElementById(d.getAttribute('aria-describedby')!)!.textContent).toBe('Message');
    const cancel = button('Annuler', d), ok = button('Valider', d);
    expect(document.activeElement).toBe(cancel);
    ok.focus(); await key(ok, 'Tab');
    expect(document.activeElement).toBe(cancel); // Tab depuis le dernier élément revient au premier
    await key(cancel, 'Tab', true);
    expect(document.activeElement).toBe(ok);
    await key(d, 'Escape');
    expect(calls).toEqual(['cancel']);
  });
});

describe("images de référence de l'IA", () => {
  it("galerie des 4 classes : images réelles légendées comme illustrations, sélection d'une classe, comparaison avec une plante saine", async () => {
    await mount('/ia', 'farmer');
    expect(host.querySelector('h1')!.textContent).toBe("Ce que reconnaît l'IA");
    expect(host.querySelector('[role=note]')!.textContent).toContain("ni des résultats d'analyse");
    const cards = [...host.querySelectorAll('ul button[aria-pressed]')].filter((b) => b.textContent!.includes('base'));
    expect(cards.map((c) => c.querySelector('.font-extrabold')!.textContent)).toEqual(['Tache foliaire à Alternaria', 'Rosette', 'Rouille', 'Plante saine']);
    const imgs = [...host.querySelectorAll('img')];
    expect(imgs.every((i) => i.getAttribute('loading') === 'lazy' && /\/ia\/(alternaria|rosette|rust|healthy)\/\d(-sm)?\.webp$/.test(i.getAttribute('src')!))).toBe(true);
    expect(host.textContent).toContain('non analysée');
    expect(host.textContent).toContain('Comparer avec une plante saine');
    await click(cards[2]);
    expect(host.querySelector('#ia-detail')!.textContent).toBe('Rouille');
    expect(host.textContent).toContain('Rust');
    await click(cards[3]);
    expect(host.querySelector('#ia-detail')!.textContent).toBe('Plante saine');
    expect(host.textContent).not.toContain('Comparer avec une plante saine');
  });

  it("image introuvable : repli lisible, pas d'icône cassée", async () => {
    await mount('/ia', 'farmer');
    const img = host.querySelector('article img')!;
    await act(async () => { img.dispatchEvent(new Event('error')); });
    expect(host.querySelector('article [role=img]')!.textContent).toBe('Image indisponible');
  });

  it("la fiche d'observation distingue l'image analysée d'une image fictive de démonstration", async () => {
    await mount('/app/observations/demo-obs-3', 'farmer');
    await waitFor(() => has('pas une analyse réelle'), "légende de l'image");
    expect(host.querySelector('figure figcaption')!.textContent).toContain('Exemple de démonstration');
  });
});

describe("page d'accueil publique", () => {
  async function mountAnonymous(path = '/') {
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
    await act(async () => { root.render(<I18nProvider><AuthProvider service={createDemoAuth()}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></AuthProvider></I18nProvider>); });
    await flush();
  }
  it("un visiteur voit l'accueil : un seul h1, accès connexion et démonstration, sections ancrées, images de référence légendées", async () => {
    await mountAnonymous();
    expect(host.querySelectorAll('h1')).toHaveLength(1);
    expect(host.querySelector('h1')!.textContent).toContain('Voir vos cultures de plus haut');
    const to = (label: string) => [...host.querySelectorAll('main a')].filter((a) => a.textContent!.includes(label)).map((a) => a.getAttribute('href'));
    expect(to('Se connecter')).toContain('/login');
    expect(to('Voir la démonstration 3D')).toContain('/demo');
    const nav = host.querySelector('header nav')!;
    const anchors = [...nav.querySelectorAll('a')].map((a) => a.getAttribute('href')!);
    expect(anchors).toEqual(['#vision', '#features', '#ai', '#gallery', '#tools', '#benefits']);
    anchors.forEach((h) => expect(host.querySelector(h)).not.toBeNull());
    expect(host.textContent).toContain("ni des résultats d'analyse");
    expect(host.textContent).toContain('est en préparation'); // le modèle n'est pas présenté comme branché
    expect([...host.querySelectorAll('img[loading=lazy]')].length).toBeGreaterThan(5);
  });
  it('menu mobile : ouverture, fermeture par Échap, état exposé', async () => {
    await mountAnonymous();
    const burger = host.querySelector('button[aria-controls=landing-menu]')!;
    expect(burger.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('#landing-menu')).toBeNull();
    await click(burger);
    expect(host.querySelector('#landing-menu')).not.toBeNull();
    expect(burger.getAttribute('aria-expanded')).toBe('true');
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(host.querySelector('#landing-menu')).toBeNull();
  });
  it('un utilisateur connecté arrive toujours sur son espace', async () => {
    await mount('/', 'farmer');
    expect(host.querySelector('#landing-title')).toBeNull();
    expect(has('Bonjour Ferme Diallo')).toBe(true);
  });
});

