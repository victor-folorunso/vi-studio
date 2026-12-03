// Shared by MapBox.tsx (web) and MapBox.native.tsx (phone).

import { createContext, type ReactNode } from 'react';
import type { Place } from './values';

export interface MapProps { full: string; place: unknown; zoom: unknown; onTap: () => void; children?: ReactNode }

/** Inside a map, children placed with a location are pins. */
export const MapCtx = createContext<boolean>(false);

/** zoom: words → how much of the map shows (degrees) and the web map's zoom level. */
export const ZOOM: Record<string, { delta: number; level: number }> = {
  country: { delta: 12, level: 5 },
  city: { delta: 0.25, level: 11 },
  street: { delta: 0.012, level: 15 },
  building: { delta: 0.003, level: 18 },
};

export function placeText(p: unknown): string {
  const v = p as Place | null;
  if (v && typeof v === 'object') {
    if (typeof v.latitude === 'number' && typeof v.longitude === 'number') return `${v.latitude},${v.longitude}`;
    if (v.address) return String(v.address);
  }
  return String(p ?? '');
}
