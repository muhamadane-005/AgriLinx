import { useState } from 'react';
import type { MapViewProps } from '../map/MapView';

/** Carte factice pour les tests : expose les propriétés reçues et permet de « cliquer » sur la carte. */
export function MapViewStub(props: MapViewProps) {
  const [json, setJson] = useState('');
  return (
    <div data-testid="map" data-vertices={props.ring.length} data-drawing={String(!!props.drawing)} data-others={props.others?.length ?? 0} data-markers={props.markers?.length ?? 0} data-zones={props.zones?.length ?? 0} data-me={String(!!props.me)} data-vertex-kind={props.vertexKind ?? 'gps'}>
      {props.zones?.map((z) => (
        <button key={z.id} type="button" data-zone={z.id} data-selected={String(!!z.selected)} onClick={() => props.onZoneClick?.(z.id)}>{`zone ${z.id}`}</button>
      ))}
      {props.markers?.map((k) => (
        <button key={k.id} type="button" data-marker={k.id} data-approximate={String(k.approximate)} data-radius={k.radius} data-tone={k.tone ?? 'alert'} onClick={() => props.onMarkerClick?.(k.id)}>{`marqueur ${k.id}`}</button>
      ))}
      <textarea aria-label="stub-ring" value={json} onChange={(e) => setJson(e.target.value)} />
      <button type="button" onClick={() => props.onRingChange?.(JSON.parse(json))}>stub-set-ring</button>
    </div>
  );
}
