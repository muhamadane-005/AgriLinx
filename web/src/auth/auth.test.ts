import { createDemoAuth, DEMO_ACCOUNTS } from './demoAuth';
import { homePathFor } from './roles';
import { createAuthService } from './createAuthService';
import { AuthError, type SessionUser } from './types';

describe('routage par rôle', () => {
  it('envoie chaque rôle vers son espace', () => {
    expect(homePathFor('super_admin')).toBe('/admin');
    expect(homePathFor('admin')).toBe('/admin');
    expect(homePathFor('technician')).toBe('/tech');
    expect(homePathFor('farmer')).toBe('/app');
  });
});

describe('authentification de démonstration', () => {
  beforeEach(() => sessionStorage.clear());

  it('refuse un mauvais mot de passe', async () => {
    const auth = createDemoAuth();
    await expect(auth.signIn(DEMO_ACCOUNTS[0].email, 'faux')).rejects.toBeInstanceOf(AuthError);
  });

  it('connecte puis déconnecte, sans exposer le mot de passe dans la session', async () => {
    const auth = createDemoAuth();
    let current: SessionUser | null = null;
    auth.subscribe((u) => (current = u));
    const farmer = DEMO_ACCOUNTS.find((a) => a.role === 'farmer')!;
    await auth.signIn(farmer.email, farmer.password);
    expect(current).not.toBeNull();
    expect(current!.role).toBe('farmer');
    expect(current!.clientId).toBe('demo-client-1');
    expect(JSON.stringify(current)).not.toContain(farmer.password);
    await auth.signOut();
    expect(current).toBeNull();
  });
});

describe('séparation démo / production', () => {
  it('le mode production sans configuration Firebase échoue explicitement', () => {
    const setup = createAuthService('production');
    expect(setup.ok).toBe(false);
  });
  it('le mode démo est identifié comme tel', () => {
    const setup = createAuthService('demo');
    expect(setup.ok && setup.service.mode).toBe('demo');
  });
});
