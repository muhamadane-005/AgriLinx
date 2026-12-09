import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { createDemoAuth, DEMO_ACCOUNTS } from './auth/demoAuth';
import { I18nProvider } from './i18n/I18nProvider';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;

async function mount(path: string, loginAs?: 'farmer' | 'technician' | 'admin') {
  const service = createDemoAuth();
  if (loginAs) {
    const acc = DEMO_ACCOUNTS.find((a) => a.role === loginAs)!;
    await service.signIn(acc.email, acc.password);
  }
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <I18nProvider>
        <AuthProvider service={service}>
          <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
        </AuthProvider>
      </I18nProvider>,
    );
  });
}

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  sessionStorage.clear();
  localStorage.clear();
});

describe('application (mode démo)', () => {
  it('envoie un visiteur anonyme vers la connexion, sans bandeau de démonstration', async () => {
    await mount('/app');
    expect(host.textContent).not.toContain('MODE DÉMONSTRATION');
    expect(host.querySelector('form')).not.toBeNull();
  });

  it('un agriculteur voit son espace', async () => {
    await mount('/', 'farmer');
    expect(host.textContent).toContain('Bonjour Ferme Diallo (démo) !');
  });

  it('un agriculteur ne peut pas ouvrir l\'espace administrateur ni technicien', async () => {
    await mount('/admin', 'farmer');
    expect(host.textContent).toContain('Accès non autorisé');
    act(() => root.unmount());
    host.remove();
    await mount('/tech', 'farmer');
    expect(host.textContent).toContain('Accès non autorisé');
  });

  it('un technicien accède à /tech mais pas à /admin', async () => {
    await mount('/tech', 'technician');
    expect(host.textContent).toContain('Nouvelle installation');
    act(() => root.unmount());
    host.remove();
    await mount('/admin', 'technician');
    expect(host.textContent).toContain('Accès non autorisé');
  });

  it('une langue non validée garde le français et l\'indique', async () => {
    localStorage.setItem('agrilynx.locale', 'wo');
    await mount('/login');
    expect(host.textContent).toContain('Se connecter');
    expect(host.textContent).toContain('en cours de validation');
    expect(document.documentElement.lang).toBe('fr');
  });

  it('l\'anglais s\'affiche entièrement', async () => {
    localStorage.setItem('agrilynx.locale', 'en');
    await mount('/login');
    expect(host.textContent).toContain('Sign in');
    expect(host.textContent).not.toContain('DEMO MODE');
  });
});
