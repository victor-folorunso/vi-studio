// `camera: back | front | scan` (piece 17): a live camera inside the screen.
//
// take_photo(box) freezes it on the photo, which becomes the box's `image`; take_video(box) records
// until stop(box). `camera: scan` reads QR codes and barcodes: each code read becomes the box's `text`
// and on_scan runs (once per new code). Vi asks for the camera permission; it draws no buttons.

import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import React, { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { cameras } from './phone';
import { modify } from './refs';
import { commit } from './store';

interface Props {
  full: string;
  mode: string;
  onScan: () => void;
}

export function CameraBox({ full, mode, onScan }: Props): React.JSX.Element | null {
  const [perm, ask] = useCameraPermissions();
  const [mic, askMic] = useMicrophonePermissions();
  const cam = useRef<CameraView | null>(null);
  const lastCode = useRef<{ code: string; at: number } | null>(null);
  const scan = mode === 'scan';

  useEffect(() => {
    if (perm && !perm.granted && perm.canAskAgain) void ask();
  }, [perm, ask]);

  useEffect(() => {
    const shooter = {
      photo: async () => {
        try {
          const p = await cam.current?.takePictureAsync({ quality: 0.9 });
          return p?.uri ?? null;
        } catch {
          return null;
        }
      },
      video: async () => {
        try {
          if (!mic?.granted) {
            const m = await askMic();
            if (!m.granted) return null;
          }
          const v = await cam.current?.recordAsync();
          return v?.uri ?? null;
        } catch {
          return null;
        }
      },
      stopVideo: () => cam.current?.stopRecording(),
    };
    cameras.set(full, shooter);
    return () => { if (cameras.get(full) === shooter) cameras.delete(full); };
  }, [full, mic, askMic]);

  if (!perm?.granted) return null;
  return (
    <CameraView
      ref={cam}
      style={StyleSheet.absoluteFill}
      facing={mode === 'front' ? 'front' : 'back'}
      mode={scan ? 'picture' : 'picture'}
      barcodeScannerSettings={scan ? { barcodeTypes: ['qr', 'ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'pdf417', 'aztec', 'datamatrix'] } : undefined}
      onBarcodeScanned={scan ? ({ data }) => {
        const now = Date.now();
        // the same code stays in view: count it once (again only after 3 seconds)
        if (lastCode.current && lastCode.current.code === data && now - lastCode.current.at < 3000) return;
        lastCode.current = { code: data, at: now };
        modify(full, { text: data });
        onScan();
        commit();
      } : undefined}
    />
  );
}
