import type { FileLike } from './files';

/** Un dossier de mission prêt à être vérifié : chemins relatifs à la racine de la mission → fichiers. */
export interface MissionPackage {
  label: string;
  /** `simulated` : fichiers de démonstration générés par l'application, jamais issus d'un drone. */
  origin: 'manual' | 'simulated';
  files: Map<string, FileLike>;
}

/** Cherche un fichier par chemin exact, puis (sélection « à plat » sans dossiers) par nom de fichier s'il est unique. */
export function resolveFile(pkg: MissionPackage, path: string): FileLike | undefined {
  const exact = pkg.files.get(path);
  if (exact) return exact;
  const base = path.split('/').pop()!;
  const hits = [...pkg.files.entries()].filter(([k]) => k.split('/').pop() === base);
  return hits.length === 1 ? hits[0]![1] : undefined;
}

type PickedFile = FileLike & { webkitRelativePath?: string };

/**
 * Import manuel (carte mémoire, clé USB, dossier local) : regroupe les fichiers choisis par dossier de mission,
 * c'est-à-dire par dossier contenant un `manifest.json`. Sans manifeste, un seul paquet est renvoyé (la vérification
 * dira que le manifeste manque).
 */
export function packagesFromPicked(picked: PickedFile[]): MissionPackage[] {
  const rel = (f: PickedFile) => (f.webkitRelativePath || f.name).replace(/\\/g, '/');
  const manifests = picked.filter((f) => rel(f).split('/').pop() === 'manifest.json');
  if (manifests.length === 0) {
    return [{ label: rel(picked[0]!).split('/')[0] ?? 'import', origin: 'manual', files: new Map(picked.map((f) => [rel(f).split('/').slice(picked.some((p) => rel(p).includes('/')) ? 1 : 0).join('/') || f.name, f])) }];
  }
  return manifests.map((m) => {
    const parts = rel(m).split('/'); parts.pop();
    const root = parts.length ? `${parts.join('/')}/` : '';
    const files = new Map<string, FileLike>();
    for (const f of picked) { const r = rel(f); if (r.startsWith(root)) files.set(r.slice(root.length), f); }
    return { label: parts[parts.length - 1] ?? 'import', origin: 'manual' as const, files };
  });
}
