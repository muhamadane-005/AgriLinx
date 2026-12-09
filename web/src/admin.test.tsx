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

async function mount(path: string, role: 'admin' | 'super_admin' | 'technician' = 'admin') {
  const service = createDemoAuth();
  const acc = DEMO_ACCOUNTS.find((a) => a.role === role)!;
  await service.signIn(acc.email, acc.password);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <I18nProvider><AuthProvider service={service}>
        <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
      </AuthProvider></I18nProvider>,
    );
  });
  await flush();
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

async function type(el: Element, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
  await act(async () => {
    setter.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}
async function click(el: Element) { await act(async () => { (el as HTMLElement).click(); }); await flush(); }
const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
const field = (label: string) => [...host.querySelectorAll('label')].find((l) => l.textContent?.startsWith(label))!.querySelector('input,select,textarea')!;
async function submit(form: Element) { await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); await flush(); }

afterEach(() => { act(() => root.unmount()); host.remove(); sessionStorage.clear(); localStorage.clear(); });

describe('espace administrateur (démo)', () => {
  it('affiche le tableau de bord avec des indicateurs issus des données', async () => {
    await mount('/admin');
    expect(host.textContent).toContain('À traiter');
    expect(host.textContent).toContain('Installations à terminer : 1'); // Jardin Ndiaye est en cours de configuration
    expect(host.querySelector('a[href="/tech/install/demo-client-2"]')).not.toBeNull();
    expect(host.textContent).toContain('Clients par étape d\'installation');
    expect(host.textContent).toContain('Drone enregistré'); // activité récente
  });

  it('un technicien n\'accède pas aux pages d\'administration', async () => {
    await mount('/admin/drones', 'technician');
    expect(host.textContent).toContain('Accès non autorisé');
  });

  it('crée un client puis le retrouve par la recherche', async () => {
    await mount('/admin/clients');
    await click(button('Nouveau client'));
    await type(field('Nom'), 'Gueye');
    await type(field('Nom de l\'exploitation'), 'Ferme Gueye');
    await submit(host.querySelector('form')!);
    expect(host.textContent).toContain('Ferme Gueye');
    await type(host.querySelector('input[type=search]')!, 'zzz-inconnu');
    expect(host.textContent).toContain('Aucun résultat pour cette recherche');
  });

  it('enregistre un drone, affiche le secret une seule fois, puis l\'associe avec ce secret', async () => {
    await mount('/admin/drones');
    await click(button('Enregistrer un drone'));
    await type(field('Numéro de série'), 'UI-777');
    await type(field('Modèle'), 'Drone UI');
    await submit(host.querySelector('form')!);

    const secretEl = host.querySelector('[role=alertdialog] p.font-mono')!;
    const secret = secretEl.textContent!;
    expect(secret).toMatch(/^AGLK-DEMO-/);
    await click(button('J\'ai noté le secret'));
    expect(host.textContent).not.toContain(secret); // plus jamais affiché

    // associer le nouveau drone (4e de la liste)
    const card = [...host.querySelectorAll('tbody tr')].find((li) => li.textContent?.includes('UI-777'))!;
    await click([...card.querySelectorAll('button')].find((b) => b.textContent === 'Associer')!);
    await type(field('Client'), 'demo-client-2');
    await type(field('Exploitation'), 'demo-farm-2');

    // un mauvais secret est refusé avec un message compréhensible
    await type(field('Secret d\'activation'), 'AGLK-faux');
    await submit(host.querySelector('form')!);
    expect(host.textContent).toContain('identité du drone n\'est pas prouvée');

    await type(field('Secret d\'activation'), secret);
    await submit(host.querySelector('form')!);
    const after = [...host.querySelectorAll('tbody tr')].find((li) => li.textContent?.includes('UI-777'))!;
    expect(after.textContent).toContain('Associé');
    expect(after.textContent).toContain('Fatou Ndiaye');
  });

  it('crée un compte technicien et affiche le mot de passe provisoire une seule fois', async () => {
    await mount('/admin/users');
    await click(button('Créer un compte'));
    await type(field('Adresse e-mail'), 'nouveau@ex.sn');
    await type(field('Nom affiché'), 'Nouveau Tech');
    await submit(host.querySelector('form')!);
    expect(host.textContent).toContain('Mot de passe provisoire');
    await click(button('J\'ai transmis le mot de passe'));
    expect(host.textContent).not.toContain('Mot de passe provisoire');
    expect(host.textContent).toContain('Nouveau Tech');
  });

  it('un admin ne peut pas créer un administrateur (rôle absent de la liste)', async () => {
    await mount('/admin/users', 'admin');
    await click(button('Créer un compte'));
    const options = [...(field('Rôle') as HTMLSelectElement).options].map((o) => o.value);
    expect(options).not.toContain('admin');
    expect(options).not.toContain('super_admin');
    expect(options).toContain('technician');
  });
});
