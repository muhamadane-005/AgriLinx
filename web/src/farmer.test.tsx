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

async function mount(path: string, role: 'farmer' | 'admin' = 'farmer') {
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
async function go(href: string) { await click(link(href)!); }
async function submit(form: Element) { await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); await flush(); }

afterEach(() => { act(() => root.unmount()); host.remove(); sessionStorage.clear(); localStorage.clear(); });

describe('espace agriculteur — tableau de bord', () => {
  it('affiche l\'accueil, les compteurs, la dernière mission et les alertes importantes', async () => {
    await mount('/app');
    await waitText('Nouvelles observations');
    expect(has('Bonjour Ferme Diallo (démo) !')).toBe(true);
    expect(has('Exploitation : Ferme Diallo (fictive)')).toBe(true);
    // 3 nouvelles (obs 3, 4, 5), 4 à suivre (3 nouvelles + 1 sous surveillance), 1 traitée (obs 1 réglée), 2 parcelles, 4 missions
    const stats = [...host.querySelectorAll('p[data-stat]')].map((p) => p.textContent);
    expect(stats).toEqual(['3', '4', '1', '2', '4']);
    expect(has('Missions en échec : 1')).toBe(true);
    expect(has('Missions non traitées depuis plus de 24 h : 1')).toBe(true);
    expect(has('Observations à forte confiance du système à regarder : 2')).toBe(true);
    expect(has('Missions récentes')).toBe(true);
    expect(has('Cultures suivies')).toBe(true);
    expect(host.querySelectorAll('img').length).toBeGreaterThan(0); // accès rapide aux photos
    expect(link('/app/missions/demo-mission-4')).not.toBeNull();
  });

  it('propose les neuf rubriques, chacune menant à une vraie page', async () => {
    await mount('/app');
    await waitText('Nouvelles observations');
    const nav = host.querySelector('nav[aria-label]')!;
    const hrefs = [...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/app', '/app/fields', '/app/observations', '/app/missions', '/app/map', '/app/irrigation', '/app/history', '/ia', '/app/profile']);
    for (const [href, text] of [['/app/fields', 'Mes champs'], ['/app/missions', 'Missions'], ['/app/map', 'Carte de mes champs'], ['/app/irrigation', 'SIMULATION'], ['/app/history', 'Historique'], ['/ia', "Ce que reconnaît l'IA"], ['/app/profile', 'Mon profil']] as const) {
      await click(nav.querySelector(`a[href="${href}"]`)!);
      await waitText(text);
    }
  });

  it('sans rattachement à une exploitation : message clair, aucune donnée', async () => {
    // un administrateur n'a pas accès à /app
    await mount('/app', 'admin');
    expect(has('Accès non autorisé')).toBe(true);
  });
});

describe('espace agriculteur — champs', () => {
  it('liste les parcelles puis ouvre le détail avec carte, observations et missions', async () => {
    await mount('/app/fields');
    await waitText('Parcelle A (fictive)');
    expect(has('Culture : Tomates')).toBe(true);
    expect(has('Culture : Oignons')).toBe(true);
    await go('/app/fields/demo-parcel-1');
    await waitText('Observations sur cette parcelle');
    const map = host.querySelector('[data-testid=map]')!;
    expect(map.getAttribute('data-vertices')).toBe('4');
    expect(has('Jaunissement des feuilles')).toBe(true);
    expect(has('Taches sur les feuilles')).toBe(true);
    expect(has('Missions sur cette parcelle')).toBe(true);
    expect(link('/app/observations/demo-obs-3')).not.toBeNull();
  });
  it('une parcelle inconnue donne un message, pas une page vide', async () => {
    await mount('/app/fields/inconnue');
    await waitText('Parcelle introuvable');
  });
});

describe('espace agriculteur — observations', () => {
  it('filtre « À suivre » par défaut, « Toutes » montre aussi les réglées et non confirmées', async () => {
    await mount('/app/observations');
    await waitText('Observations');
    await waitFor(() => host.querySelectorAll('ul li a[href^="/app/observations/"]').length > 0, 'liste');
    const count = () => host.querySelectorAll('ul li a[href^="/app/observations/"]').length;
    expect(count()).toBe(4);
    expect(link('/app/observations/demo-obs-1')).toBeNull(); // réglée
    expect(button('À suivre')!.getAttribute('aria-pressed')).toBe('true');
    await click(button('Toutes')!);
    expect(count()).toBe(6);
    expect(link('/app/observations/demo-obs-6')).not.toBeNull(); // non confirmée
  });

  it('la fiche sépare observation, hypothèses et diagnostic, et rappelle que ce n\'est pas un diagnostic', async () => {
    await mount('/app/observations/demo-obs-3');
    await waitText('Ce qui est observé');
    expect(has('Taches sur les feuilles')).toBe(true);
    expect(has('Causes possibles (hypothèses)')).toBe(true);
    expect(has('Diagnostic')).toBe(true);
    expect(has('Aucun diagnostic n\'a été posé')).toBe(true);
    expect(has('pas un diagnostic')).toBe(true);
    expect(has('Confiance du système : 88 %')).toBe(true);
    expect(has('OBSERVATION SIMULÉE')).toBe(true);
    expect(has('Parcelle : Parcelle A (fictive)')).toBe(true);
    await waitFor(() => !!host.querySelector('img'), 'photo');
    expect(host.querySelector('img')!.getAttribute('alt')).toContain('Taches sur les feuilles');
    expect(host.textContent).not.toMatch(/traitez|appliquez|fongicide|insecticide/i);
    expect(link('/app/map?obs=demo-obs-3')).not.toBeNull();
  });

  it('position estimée : précision indiquée ; position du drone seule : présentée comme approximative', async () => {
    await mount('/app/observations/demo-obs-3');
    await waitText('Position estimée de la plante, à environ 5 m près');
    act(() => root.unmount()); host.remove();
    await mount('/app/observations/demo-obs-4');
    await waitText('Position approximative : seule la position du drone est connue');
    expect(has('à environ')).toBe(false);
  });

  it('retrouve les observations de la même zone et compare avant / maintenant', async () => {
    await mount('/app/observations/demo-obs-2');
    await waitText('Même zone : observations précédentes');
    await waitText('Avant');
    expect(has('Maintenant')).toBe(true);
    expect(link('/app/observations/demo-obs-1')).not.toBeNull();
    act(() => root.unmount()); host.remove();
    await mount('/app/observations/demo-obs-3');
    await waitText('Aucune autre observation connue à cet endroit');
  });

  it('affiche le suivi existant dans l\'ordre chronologique', async () => {
    await mount('/app/observations/demo-obs-1');
    await waitText('Intervention déclarée');
    expect(has('Arrosage ajusté')).toBe(true);
    expect(has('Nouveau statut : Réglée')).toBe(true);
  });

  it('statut : « Je surveille » met à jour la fiche et ajoute une trace ; « Vérifiée » n\'est pas proposé', async () => {
    await mount('/app/observations/demo-obs-3');
    await waitText('Que voulez-vous faire ?');
    expect(button('Vérifiée')).toBeUndefined();
    expect(has('Le statut « Vérifiée » est réservé')).toBe(true);
    await click(button('Je surveille')!);
    await waitText('Enregistré.');
    await waitText('Nouveau statut : Sous surveillance');
    expect(button('Je surveille')!.disabled).toBe(true);
    expect(button('Je surveille')!.getAttribute('aria-pressed')).toBe('true');
    expect(has('Sous surveillance')).toBe(true);
  });

  it('signaler une erreur de détection : statut « Non confirmée » et remarque conservée', async () => {
    await mount('/app/observations/demo-obs-3');
    await waitText('Que voulez-vous faire ?');
    await click(button('Signaler une erreur de détection')!);
    await type(host.querySelector('form textarea')!, 'Ce sont des taches de terre.');
    await submit(host.querySelector('form')!);
    await waitText('Erreur de détection signalée');
    expect(has('Ce sont des taches de terre.')).toBe(true);
    expect(has('Nouveau statut : Non confirmée')).toBe(true);
  });

  it('commentaire et intervention : texte obligatoire, puis ajouté au suivi', async () => {
    await mount('/app/observations/demo-obs-5');
    await waitText('Que voulez-vous faire ?');
    await click(button('Ajouter un commentaire')!);
    expect((host.querySelector('form textarea') as HTMLTextAreaElement).required).toBe(true);
    await type(host.querySelector('form textarea')!, '   ');
    await submit(host.querySelector('form')!); // texte vide : refusé par l'API
    await waitText('invalide');
    expect(has('Aucun suivi pour le moment')).toBe(true);
    await type(host.querySelector('form textarea')!, 'Vu ce matin, tout est sec.');
    await submit(host.querySelector('form')!);
    await waitText('Vu ce matin, tout est sec.');
    await click(button('Déclarer une intervention')!);
    await type(host.querySelector('form textarea')!, 'Arrosage de 20 minutes.');
    await submit(host.querySelector('form')!);
    await waitText('Intervention déclarée');
    expect(has('Arrosage de 20 minutes.')).toBe(true);
  });

  it('une observation inconnue donne un message', async () => {
    await mount('/app/observations/xxx');
    await waitText('Observation introuvable');
  });
});

describe('espace agriculteur — missions', () => {
  it('liste les missions du plus récent au plus ancien avec leur statut', async () => {
    await mount('/app/missions');
    await waitText('Échec');
    const hrefs = [...host.querySelectorAll('a[href^="/app/missions/"]')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/app/missions/demo-mission-3', '/app/missions/demo-mission-2', '/app/missions/demo-mission-4', '/app/missions/demo-mission-1']);
    expect(has('Analyse en cours')).toBe(true);
  });
  it('mission en échec : raison affichée ; mission en cours : message d\'attente ; terminée : ses observations', async () => {
    await mount('/app/missions/demo-mission-4');
    await waitText('Raison : Fichier vidéo incomplet');
    act(() => root.unmount()); host.remove();
    await mount('/app/missions/demo-mission-3');
    await waitText('Les résultats sont en cours de préparation');
    expect(has('Aucune observation pour cette mission')).toBe(true);
    act(() => root.unmount()); host.remove();
    await mount('/app/missions/demo-mission-2');
    await waitText('Observations de cette mission');
    expect(link('/app/observations/demo-obs-5')).not.toBeNull();
    expect(link('/app/observations/demo-obs-1')).toBeNull(); // autre mission
  });
});

describe('espace agriculteur — carte', () => {
  it('place tous les marqueurs ; la position du drone seule est marquée approximative', async () => {
    await mount('/app/map');
    await waitFor(() => !!host.querySelector('[data-testid=map]'), 'carte');
    const map = host.querySelector('[data-testid=map]')!;
    expect(map.getAttribute('data-zones')).toBe('2'); // parcelles cliquables
    expect(map.getAttribute('data-others')).toBe('0');
    expect(map.getAttribute('data-markers')).toBe('6');
    expect(map.getAttribute('data-vertices')).toBe('0');
    const m4 = host.querySelector('[data-marker=demo-obs-4]')!;
    expect(m4.getAttribute('data-approximate')).toBe('true');
    expect(m4.getAttribute('data-radius')).toBe('30');
    expect(host.querySelector('[data-marker=demo-obs-3]')!.getAttribute('data-approximate')).toBe('false');
    expect(host.querySelector('[data-marker=demo-obs-3]')!.getAttribute('data-radius')).toBe('5');
    expect(has('Cercle en pointillés')).toBe(true);
  });
  it('toucher un marqueur affiche photo, date, statut et lien vers la fiche', async () => {
    await mount('/app/map');
    await waitFor(() => !!host.querySelector('[data-marker=demo-obs-3]'), 'marqueur');
    await click(host.querySelector('[data-marker=demo-obs-3]')!);
    await waitText('Taches sur les feuilles');
    const region = host.querySelector('[role=region]')!;
    expect(region.querySelector('a')!.getAttribute('href')).toBe('/app/observations/demo-obs-3');
    await waitFor(() => !!region.querySelector('img'), 'photo du marqueur');
  });
  it('« Voir sur la carte » arrive avec l\'observation déjà sélectionnée', async () => {
    await mount('/app/map?obs=demo-obs-5');
    await waitText('Croissance inhabituelle');
    expect(host.querySelector('[role=region]')).not.toBeNull();
  });
});

describe('espace agriculteur — historique et profil', () => {
  it('l\'historique mêle vols, observations et actions, du plus récent au plus ancien', async () => {
    await mount('/app/history');
    await waitText('Intervention déclarée');
    expect(has('Vol du drone : Terminée')).toBe(true);
    expect(has('Observation : Jaunissement des feuilles')).toBe(true);
    const times = [...host.querySelectorAll('ol li a')].length;
    expect(times).toBe(4 + 6 + 4); // missions + observations + suivis
  });

  it('le profil enregistre langue et préférence vocale, et la langue s\'applique', async () => {
    await mount('/app/profile');
    await waitText('Préférence vocale');
    const selects = host.querySelectorAll('form select');
    await type(selects[1], 'off');
    await type(selects[0], 'en');
    await submit(host.querySelector('form')!);
    await waitText('Profile saved.');
    expect(localStorage.getItem('agrilynx.locale')).toBe('en');
    expect(has('My profile')).toBe(true);
    // la préférence est bien persistée (relecture via l'API, pas seulement l'état du formulaire)
    await click(host.querySelector('nav a[href="/app"]')!);
    await click(host.querySelector('nav a[href="/app/profile"]')!);
    await waitText('Voice preference');
    expect((host.querySelectorAll('form select')[1] as HTMLSelectElement).value).toBe('off');
  });

  it('la déconnexion est disponible depuis le profil', async () => {
    await mount('/app/profile');
    await waitText('Mon profil');
    const logout = [...host.querySelectorAll('button')].filter((b) => b.textContent === 'Se déconnecter');
    expect(logout.length).toBeGreaterThanOrEqual(1);
    await click(logout[logout.length - 1]);
    await waitFor(() => !!host.querySelector('form') && has('Connexion'), 'retour à la connexion');
  });
});
