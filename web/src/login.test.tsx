import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { createDemoAuth, DEMO_ACCOUNTS } from './auth/demoAuth';
import { AuthError, type AuthService } from './auth/types';
import { I18nProvider } from './i18n/I18nProvider';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(check: () => boolean, label: string) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await act(async () => { await sleep(20); });
  }
  throw new Error(`Délai dépassé : ${label}\n${host.textContent}`);
}
async function mount(service: AuthService = createDemoAuth()) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<I18nProvider><AuthProvider service={service}><MemoryRouter initialEntries={['/login']}><App /></MemoryRouter></AuthProvider></I18nProvider>);
  });
}
async function type(el: Element, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function click(el: Element) { await act(async () => { (el as HTMLElement).click(); }); }
async function submit() { await act(async () => { host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await sleep(30); }); }
const email = () => host.querySelector('#login-email') as HTMLInputElement;
const password = () => host.querySelector('#login-password') as HTMLInputElement;
const has = (t: string) => host.textContent!.includes(t);
const farmer = DEMO_ACCOUNTS.find((a) => a.role === 'farmer')!;

afterEach(() => { act(() => root.unmount()); host.remove(); sessionStorage.clear(); localStorage.clear(); });

describe('page de connexion', () => {
  it('chaque champ a un libellé visible relié au champ ; le formulaire se valide lui-même', async () => {
    await mount();
    expect(host.querySelector('label[for=login-email]')!.textContent).toBe('Adresse e-mail');
    expect(host.querySelector('label[for=login-password]')!.textContent).toBe('Mot de passe');
    expect(email().autocomplete).toBe('username');
    expect(password().autocomplete).toBe('current-password');
    expect(host.querySelector('form')!.noValidate).toBe(true);
    expect(host.querySelector('h1')!.textContent).toBe('Connexion');
  });

  it('envoi à vide : messages précis reliés aux champs, focus sur le premier, aucune connexion tentée', async () => {
    const calls: string[] = [];
    const base = createDemoAuth();
    await mount({ ...base, subscribe: base.subscribe, signIn: async (e, p) => { calls.push(e); return base.signIn(e, p); } });
    await submit();
    expect(has('Saisissez votre adresse e-mail.')).toBe(true);
    expect(has('Saisissez votre mot de passe.')).toBe(true);
    expect(email().getAttribute('aria-invalid')).toBe('true');
    expect(email().getAttribute('aria-describedby')).toBe('login-email-note');
    expect(document.activeElement).toBe(email());
    expect(calls).toEqual([]);
  });

  it('e-mail incomplet signalé ; l\'erreur disparaît dès la correction', async () => {
    await mount();
    await type(email(), 'abc'); await type(password(), 'x'); await submit();
    expect(has('semble incomplète')).toBe(true);
    await type(email(), 'abc@exemple.com');
    expect(has('semble incomplète')).toBe(false);
    expect(email().getAttribute('aria-invalid')).toBeNull();
  });

  it('mauvais mot de passe : message clair (role=alert), on reste sur la page, le bouton redevient actif', async () => {
    await mount();
    await type(email(), farmer.email); await type(password(), 'faux'); await submit();
    await waitFor(() => !!host.querySelector('[role=alert]'), 'message d\'erreur');
    expect(host.querySelector('[role=alert]')!.textContent).toContain('incorrect');
    expect(host.querySelector('form')).not.toBeNull();
    expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('une erreur réseau a son propre message', async () => {
    const base = createDemoAuth();
    await mount({ ...base, subscribe: base.subscribe, signIn: async () => { throw new AuthError('network'); } });
    await type(email(), farmer.email); await type(password(), 'x'); await submit();
    await waitFor(() => has('Connexion impossible'), 'erreur réseau');
  });

  it('pendant la connexion : bouton désactivé, « Connexion… », formulaire marqué occupé, pas de double envoi', async () => {
    let release!: () => void;
    let calls = 0;
    const base = createDemoAuth();
    await mount({ ...base, subscribe: base.subscribe, signIn: (e, p) => { calls++; return new Promise<void>((r) => { release = () => r(base.signIn(e, p)); }); } });
    await type(email(), farmer.email); await type(password(), farmer.password); await submit();
    const btn = host.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toContain('Connexion…');
    expect(host.querySelector('form')!.getAttribute('aria-busy')).toBe('true');
    await submit();
    expect(calls).toBe(1);
    await act(async () => { release(); await sleep(30); });
  });

  it('le bouton œil affiche / masque le mot de passe et annonce son état', async () => {
    await mount();
    expect(password().type).toBe('password');
    await click(host.querySelector('button[aria-label="Afficher le mot de passe"]')!);
    expect(password().type).toBe('text');
    const hide = host.querySelector('button[aria-label="Masquer le mot de passe"]')!;
    expect(hide.getAttribute('aria-pressed')).toBe('true');
    await click(hide);
    expect(password().type).toBe('password');
  });

  it('avertit quand le verrouillage des majuscules est actif', async () => {
    await mount();
    await act(async () => { password().dispatchEvent(new KeyboardEvent('keydown', { key: 'A', bubbles: true, modifierCapsLock: true })); });
    expect(has('Verrouillage des majuscules activé')).toBe(true);
    await act(async () => { password().dispatchEvent(new KeyboardEvent('keyup', { key: 'A', bubbles: true, modifierCapsLock: false })); });
    expect(has('Verrouillage des majuscules activé')).toBe(false);
  });

  it('un compte de démonstration remplit les champs ; la connexion reste à valider puis mène à son espace', async () => {
    await mount();
    await click(host.querySelector('button[aria-label*="Agriculteur"]')!);
    expect(email().value).toBe(farmer.email);
    expect(password().value).toBe(farmer.password);
    expect(host.querySelector('button[aria-pressed=true][aria-label*="Agriculteur"]')).not.toBeNull();
    expect(host.querySelector('form')).not.toBeNull(); // pas encore connecté
    await submit();
    await waitFor(() => has('Bonjour Ferme Diallo'), 'espace agriculteur');
  });

  it('l\'e-mail saisi avec des espaces autour est accepté', async () => {
    await mount();
    await type(email(), `  ${farmer.email}  `); await type(password(), farmer.password); await submit();
    await waitFor(() => has('Bonjour Ferme Diallo'), 'espace agriculteur');
  });

  it('en production, aucun compte de démonstration ni bandeau démo n\'est proposé', async () => {
    const base = createDemoAuth();
    await mount({ ...base, mode: 'production', subscribe: base.subscribe });
    expect(has('Comptes de démonstration')).toBe(false);
    expect(has('MODE DÉMONSTRATION')).toBe(false);
  });

  it('s\'affiche entièrement en anglais, accroche comprise', async () => {
    localStorage.setItem('agrilynx.locale', 'en');
    await mount();
    expect(host.querySelector('h1')!.textContent).toBe('Sign in');
    expect(has('Observe intelligently.')).toBe(true);
    await submit();
    expect(has('Enter your e-mail address.')).toBe(true);
    expect(host.querySelector('button[aria-label="Show password"]')).not.toBeNull();
  });

  it('un seul sélecteur de langue, et l\'accroche en trois lignes', async () => {
    await mount();
    expect(host.querySelectorAll('select')).toHaveLength(1);
    expect(host.querySelectorAll('aside p span.block')).toHaveLength(3);
  });
});
