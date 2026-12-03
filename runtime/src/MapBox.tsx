// `map: place` (piece 27) in the web preview: Google's embedded map of the place (no key needed).
// Pins and taps need the phone (MapBox.native.tsx); the web shows where the map is centred.

import React from 'react';
import { StyleSheet } from 'react-native';
import { placeText, ZOOM, type MapProps } from './mapShared';
import type { Place } from './values';

export function MapBox({ place, zoom }: MapProps): React.JSX.Element {
  const z = ZOOM[String(zoom ?? 'city').toLowerCase()]?.level ?? 11;
  const src = `https://maps.google.com/maps?q=${encodeURIComponent(placeText(place))}&z=${z}&output=embed`;
  return React.createElement('iframe', {
    src, title: 'map', loading: 'lazy',
    style: { position: 'absolute', left: 0, top: 0, border: 0, width: '100%', height: '100%' },
  });
}

/** Pins show on the phone only. */
export function Pin(_props: { at: Place; children: React.ReactNode }): React.JSX.Element | null {
  return null;
}
