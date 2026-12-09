import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { GeoPoint, Ring } from '../geo/types';
import { tileProviders } from './providers';

/** Marqueur d'observation : le cercle est l'incertitude de position ; en pointillés si la position est seulement approximative. */
export interface MapMarker {
  id: string;
  lng: number;
  lat: number;
  /** Rayon d'incertitude en mètres. */
  radius: number;
  approximate: boolean;
  /** Texte accessible (info-bulle et lecteur d'écran). */
  label: string;
  selected?: boolean;
  /** Couleur : `alert` (à examiner, défaut), `ok` (vérifiée ou suivie), `done` (résolue / sans suite). */
  tone?: 'alert' | 'ok' | 'done';
}

/** Parcelle cliquable (consultation) : le contour porte une info-bulle et peut être sélectionné. */
export interface MapZone {
  id: string;
  ring: Ring;
  label: string;
  selected?: boolean;
}

export interface MapViewProps {
  ring: Ring;
  /** Les sommets sont déplaçables au glisser. */
  editable?: boolean;
  /** Un clic sur la carte ajoute un sommet. */
  drawing?: boolean;
  onRingChange?: (ring: Ring) => void;
  /** Autres parcelles de l'exploitation, affichées en gris. */
  others?: Ring[];
  /** Position courante de l'utilisateur (avec précision en mètres). */
  me?: (GeoPoint & { accuracy?: number }) | null;
  /** Déplace la carte ; changer `nonce` relance le déplacement. */
  flyTo?: (GeoPoint & { zoom?: number; nonce: number }) | null;
  label?: string;
  /** Faux : contour seul, sans les numéros de sommets (consultation). */
  showVertices?: boolean;
  markers?: MapMarker[];
  onMarkerClick?: (id: string) => void;
  zones?: MapZone[];
  onZoneClick?: (id: string) => void;
  /** Origine des sommets du contour : `gps` (mesurés sur le terrain) ou `manual` (placés à la main sur la carte). */
  vertexKind?: 'gps' | 'manual';
}

const TONES = { alert: '#c2410c', ok: '#0369a1', done: '#557d3e' } as const;

const SENEGAL = L.latLng(14.5, -14.5);
const vertexIcon = (n: number, kind: 'gps' | 'manual') =>
  L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13],
    html: `<div style="width:26px;height:26px;border-radius:${kind === 'manual' ? '6px' : '50%'};background:${kind === 'manual' ? '#b7791f' : '#36532a'};color:#f5f1e8;border:2px solid #f5f1e8;font:700 12px system-ui;display:flex;align-items:center;justify-content:center">${n}</div>` });

/** Carte Leaflet (chargée à la demande). Toute la logique géométrique reste dans src/geo, hors de ce composant. */
export default function MapView({ ring, editable, drawing, onRingChange, others = [], me, flyTo, label, markers = [], onMarkerClick, showVertices = true, zones = [], onZoneClick, vertexKind = 'gps' }: MapViewProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);
  const latest = useRef({ ring, drawing, editable, onRingChange, onMarkerClick, onZoneClick });
  latest.current = { ring, drawing, editable, onRingChange, onMarkerClick, onZoneClick };

  useEffect(() => {
    if (!el.current) return;
    fitted.current = false; // le mode strict de React remonte la carte : elle doit se recadrer
    const m = L.map(el.current, { center: SENEGAL, zoom: 6 });
    const providers = tileProviders();
    const bases: Record<string, L.TileLayer> = {};
    providers.forEach((p) => { bases[p.label] = L.tileLayer(p.url, { attribution: p.attribution, maxZoom: p.maxZoom }); });
    bases[providers[providers.length - 1].label].addTo(m); // le satellite, s'il est configuré, est affiché par défaut
    if (providers.length > 1) L.control.layers(bases).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => {
      const s = latest.current;
      if (s.drawing && s.onRingChange) s.onRingChange([...s.ring, { lng: e.latlng.lng, lat: e.latlng.lat }]);
    });
    map.current = m;
    setTimeout(() => m.invalidateSize(), 0);
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    for (const o of others) L.polygon(o.map((p) => [p.lat, p.lng] as [number, number]), { color: '#9c6a37', weight: 2, fillOpacity: 0.15, interactive: false }).addTo(g);
    for (const z of zones) {
      L.polygon(z.ring.map((p) => [p.lat, p.lng] as [number, number]), { color: z.selected ? '#26391b' : '#9c6a37', weight: z.selected ? 4 : 2, fillColor: z.selected ? '#557d3e' : '#9c6a37', fillOpacity: z.selected ? 0.3 : 0.15 })
        .bindTooltip(z.label, { sticky: true })
        .on('click', () => latest.current.onZoneClick?.(z.id))
        .addTo(g);
    }
    if (ring.length >= 3) L.polygon(ring.map((p) => [p.lat, p.lng] as [number, number]), { color: '#36532a', weight: 3, fillColor: '#557d3e', fillOpacity: 0.3, interactive: false }).addTo(g);
    else if (ring.length === 2) L.polyline(ring.map((p) => [p.lat, p.lng] as [number, number]), { color: '#36532a', weight: 3, interactive: false }).addTo(g);
    if (showVertices) ring.forEach((p, i) => {
      const mk = L.marker([p.lat, p.lng], { icon: vertexIcon(i + 1, vertexKind), draggable: !!editable, keyboard: false }).addTo(g);
      if (editable) {
        mk.on('dragend', () => {
          const ll = mk.getLatLng();
          const s = latest.current;
          s.onRingChange?.(s.ring.map((q, j) => (j === i ? { lng: ll.lng, lat: ll.lat } : q)));
        });
      }
    });
    for (const k of markers) {
      const color = k.selected ? '#b45309' : TONES[k.tone ?? 'alert'];
      L.circle([k.lat, k.lng], { radius: Math.max(k.radius, 1), color, weight: 2, dashArray: k.approximate ? '6 6' : undefined, fillColor: color, fillOpacity: k.approximate ? 0.05 : 0.15, interactive: false }).addTo(g);
      const icon = L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11],
        html: `<div style="width:22px;height:22px;border-radius:50%;background:${color};border:3px solid ${k.selected ? '#111' : '#fff'};box-shadow:0 0 0 1px ${color}"></div>` });
      L.marker([k.lat, k.lng], { icon, title: k.label, alt: k.label, keyboard: true })
        .on('click', () => latest.current.onMarkerClick?.(k.id))
        .addTo(g);
    }
    if (me) {
      L.circle([me.lat, me.lng], { radius: Math.max(me.accuracy ?? 5, 1), color: '#e8710a', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(g);
      L.circleMarker([me.lat, me.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#e8710a', fillOpacity: 1, interactive: false }).addTo(g);
    }
    if (!fitted.current) {
      const pts = [...ring, ...others.flat(), ...zones.flatMap((z) => z.ring), ...markers, ...(me ? [me] : [])];
      if (pts.length > 0) {
        const bounds = L.latLngBounds(pts.map((p) => [p.lat, p.lng] as [number, number]));
        // Un seul point (ou points confondus) : fitBounds ne zoome pas, on centre explicitement.
        if (bounds.getNorthEast().equals(bounds.getSouthWest())) m.setView(bounds.getCenter(), 17);
        else m.fitBounds(bounds, { maxZoom: 18, padding: [30, 30] });
        fitted.current = true;
      }
    }
  }, [ring, others, me, editable, markers, showVertices, zones, vertexKind]);

  useEffect(() => {
    if (flyTo && map.current) map.current.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom ?? 16);
  }, [flyTo?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} role="application" aria-label={label} className="z-0 h-80 w-full rounded-xl ring-1 ring-earth-500 sm:h-[26rem]" />;
}
