// `map: place` (piece 27) on a phone, with react-native-maps.
//
// The value (a place name or a location) is where the map is centred; changing it moves the map.
// `zoom:` is a word. Children placed with a location are pins (Box wraps them in a Marker).
// Filled in by Vi: map.tapped (where the person tapped, with .address) and map.center (where they
// dragged to).

import * as Location from 'expo-location';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { modify } from './refs';
import { commit } from './store';
import type { Place } from './values';
import { MapCtx, placeText, ZOOM, type MapProps } from './mapShared';

const looked = new Map<string, { latitude: number; longitude: number } | null>();

/** A place name → coordinates (the phone's geocoder, remembered). */
async function where(p: unknown): Promise<{ latitude: number; longitude: number } | null> {
  const v = p as Place | null;
  if (v && typeof v === 'object' && typeof v.latitude === 'number' && typeof v.longitude === 'number') {
    return { latitude: v.latitude, longitude: v.longitude };
  }
  const name = placeText(p);
  if (!name) return null;
  if (looked.has(name)) return looked.get(name)!;
  try {
    const [hit] = await Location.geocodeAsync(name);
    const r = hit ? { latitude: hit.latitude, longitude: hit.longitude } : null;
    looked.set(name, r);
    return r;
  } catch {
    return null;
  }
}

async function address(c: { latitude: number; longitude: number }): Promise<string | null> {
  try {
    const [a] = await Location.reverseGeocodeAsync(c);
    return a ? [a.name, a.street, a.city, a.country].filter(Boolean).join(', ') : null;
  } catch {
    return null;
  }
}

export function MapBox({ full, place, zoom, onTap, children }: MapProps): React.JSX.Element {
  const map = useRef<MapView | null>(null);
  const delta = ZOOM[String(zoom ?? 'city').toLowerCase()]?.delta ?? ZOOM.city!.delta;
  const [region, setRegion] = useState<Region | null>(null);
  const key = placeText(place);
  useEffect(() => {
    let live = true;
    void where(place).then((c) => {
      if (!live || !c) return;
      const r = { ...c, latitudeDelta: delta, longitudeDelta: delta };
      if (region) map.current?.animateToRegion(r, 400);
      else setRegion(r);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, delta]);
  if (!region) return <MapCtx.Provider value>{null}</MapCtx.Provider>;
  return (
    <MapView
      ref={map}
      style={StyleSheet.absoluteFill}
      initialRegion={region}
      onPress={(e) => {
        const c = e.nativeEvent.coordinate;
        const tapped: Place = { latitude: c.latitude, longitude: c.longitude };
        modify(full, { tapped });
        onTap();
        commit();
        void address(c).then((a) => {
          if (a) {
            modify(full, { tapped: { ...tapped, address: a } });
            commit();
          }
        });
      }}
      onRegionChangeComplete={(r) => {
        modify(full, { center: { latitude: r.latitude, longitude: r.longitude } });
        commit();
      }}
    >
      <MapCtx.Provider value>{children}</MapCtx.Provider>
    </MapView>
  );
}

/** A child placed with a location inside a map: a pin showing the child's own look. */
export function Pin({ at, children }: { at: Place; children: React.ReactNode }): React.JSX.Element | null {
  const [c, setC] = useState<{ latitude: number; longitude: number } | null>(
    typeof at.latitude === 'number' && typeof at.longitude === 'number' ? { latitude: at.latitude, longitude: at.longitude } : null,
  );
  useEffect(() => {
    if (!c) void where(at).then(setC);
  }, [at, c]);
  if (!c) return null;
  return <Marker coordinate={c}>{children}</Marker>;
}
