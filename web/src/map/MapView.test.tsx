import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import MapView from './MapView';
import { tileProviders, searchPlace } from './providers';
import type { Ring } from '../geo/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SQUARE: Ring = [
  { lng: -15.5005, lat: 14.0995 }, { lng: -15.4995, lat: 14.0995 }, { lng: -15.4995, lat: 14.1005 }, { lng: -15.5005, lat: 14.1005 },
];
let root: Root;
let host: HTMLElement;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('MapView (vrai Leaflet dans jsdom)', () => {
  it('affiche un marqueur numéroté par sommet et un polygone', async () => {
    await act(async () => { root.render(<MapView ring={SQUARE} editable />); });
    const markers = host.querySelectorAll('.leaflet-marker-icon');
    expect(markers).toHaveLength(4);
    expect([...markers].map((m) => m.textContent)).toEqual(['1', '2', '3', '4']);
    expect(host.querySelectorAll('path.leaflet-interactive, svg path').length).toBeGreaterThan(0);
    expect(host.querySelectorAll('.leaflet-marker-draggable')).toHaveLength(4);
  });
  it('sans mode édition, les sommets ne sont pas déplaçables', async () => {
    await act(async () => { root.render(<MapView ring={SQUARE} />); });
    expect(host.querySelectorAll('.leaflet-marker-draggable')).toHaveLength(0);
  });
  it('affiche la position de l\'utilisateur et son cercle de précision', async () => {
    await act(async () => { root.render(<MapView ring={[]} me={{ lng: -15.5, lat: 14.1, accuracy: 8 }} />); });
    expect(host.querySelectorAll('path').length).toBeGreaterThanOrEqual(2);
  });
  it('mode dessin : un clic sur la carte ajoute un sommet', async () => {
    const calls: Ring[] = [];
    await act(async () => { root.render(<MapView ring={SQUARE.slice(0, 2)} drawing onRingChange={(r) => calls.push(r)} />); });
    const pane = host.querySelector('.leaflet-container')!;
    await act(async () => { pane.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 5, clientY: 5 })); });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(3);
    expect(Number.isFinite(calls[0][2].lat)).toBe(true);
  });
  it('sans mode dessin, un clic n\'ajoute rien', async () => {
    const calls: Ring[] = [];
    await act(async () => { root.render(<MapView ring={[]} onRingChange={(r) => calls.push(r)} />); });
    await act(async () => { host.querySelector('.leaflet-container')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(calls).toHaveLength(0);
  });
});

describe('MapView — observations', () => {
  const markers = [
    { id: 'a', lng: -15.5, lat: 14.1, radius: 5, approximate: false, label: 'Taches — Position estimée' },
    { id: 'b', lng: -15.501, lat: 14.101, radius: 30, approximate: true, label: 'Flétrissement — Position approximative' },
  ];
  it("un marqueur par observation, un cercle d'incertitude chacun (pointillés si approximatif), clic rapporté", async () => {
    const clicked: string[] = [];
    await act(async () => { root.render(<MapView ring={[]} showVertices={false} markers={markers} onMarkerClick={(id) => clicked.push(id)} />); });
    const icons = [...host.querySelectorAll('.leaflet-marker-icon')];
    expect(icons).toHaveLength(2);
    expect(icons.map((i) => i.getAttribute('title'))).toEqual(markers.map((m) => m.label));
    const dashed = [...host.querySelectorAll('path')].filter((p) => p.getAttribute('stroke-dasharray'));
    expect(dashed).toHaveLength(1); // seule l'observation approximative est en pointillés
    await act(async () => { (icons[1] as HTMLElement).click(); });
    expect(clicked).toEqual(['b']);
  });
  it('showVertices=false masque les sommets numérotés', async () => {
    await act(async () => { root.render(<MapView ring={SQUARE} showVertices={false} />); });
    expect(host.querySelectorAll('.leaflet-marker-icon')).toHaveLength(0);
  });
});

describe('fournisseurs de carte', () => {
  it('OpenStreetMap par défaut ; le satellite n\'existe que s\'il est configuré', () => {
    expect(tileProviders({}).map((p) => p.label)).toEqual(['standard']);
    const withSat = tileProviders({ VITE_SATELLITE_TILES_URL: 'https://tuiles.exemple/{z}/{x}/{y}', VITE_SATELLITE_TILES_ATTRIBUTION: '© Fournisseur' });
    expect(withSat.map((p) => p.label)).toEqual(['standard', 'satellite']);
    expect(withSat[1].attribution).toBe('© Fournisseur');
  });
  it('recherche de localité : requête encodée, résultats filtrés, erreur HTTP signalée', async () => {
    const seen: string[] = [];
    const ok = (async (url: string) => { seen.push(url); return { ok: true, json: async () => [{ display_name: 'Kaffrine, Sénégal', lat: '14.1', lon: '-15.55' }, { display_name: '', lat: 'x', lon: 'y' }] }; }) as unknown as typeof fetch;
    const r = await searchPlace('Kaffrine', { fetchImpl: ok, endpoint: 'https://geo.exemple/search' });
    expect(r).toEqual([{ label: 'Kaffrine, Sénégal', lat: 14.1, lng: -15.55 }]);
    expect(seen[0]).toContain('q=Kaffrine');
    expect(await searchPlace(' a ', { fetchImpl: ok })).toEqual([]); // trop court : aucun appel réseau
    const ko = (async () => ({ ok: false, status: 503 })) as unknown as typeof fetch;
    await expect(searchPlace('Thiès', { fetchImpl: ko, endpoint: 'https://geo.exemple/search' })).rejects.toThrow('geocoder_503');
  });
});
