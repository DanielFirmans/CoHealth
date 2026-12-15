export type MapMode = 'white' | 'dark' | 'satellite' | 'hybrid';

export const MAP_MODES: readonly { id: MapMode; label: string }[] = [
  { id: 'white', label: 'White' },
  { id: 'dark', label: 'Dark' },
  { id: 'satellite', label: 'Satellite' },
  { id: 'hybrid', label: 'Hybrid' },
];

export function parseMapMode(raw: string | null | undefined): MapMode {
  return raw === 'white' || raw === 'dark' || raw === 'satellite' || raw === 'hybrid' ? raw : 'dark';
}
