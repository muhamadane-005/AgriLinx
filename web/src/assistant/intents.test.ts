import { parseIntent } from './intents';

describe('assistant — reconnaissance des demandes', () => {
  it.each([
    ['Montre-moi mes observations', 'observations'],
    ['Quelles sont mes alertes ?', 'observations'],
    ['mes parcelles', 'parcels'],
    ['Quels champs j\'ai ?', 'parcels'],
    ['Quelles sont mes dernières missions ?', 'missions'],
    ['Où se trouvent mes observations ?', 'map'],
    ['open the map', 'map'],
    ['show my fields', 'parcels'],
    ['Explique-moi cette observation', 'explain'],
    ['explain this', 'explain'],
    ['historique', 'history'],
    ['aide', 'help'],
    ['what can you do', 'help'],
    ['bonjour tout le monde', 'unknown'],
    ['', 'unknown'],
  ])('« %s » → %s', (text, intent) => {
    expect(parseIntent(text)).toBe(intent);
  });
});
