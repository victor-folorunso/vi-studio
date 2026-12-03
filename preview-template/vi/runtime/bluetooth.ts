// Bluetooth (piece 17): the web preview's version. bluetooth.native.ts is the phone's.

import { setLastError } from './net';

export async function connect(_box: unknown, _name: unknown): Promise<null> {
  setLastError('Bluetooth needs a phone build');
  return null;
}

export async function sendToBox(_box: unknown, _data: unknown): Promise<null> {
  setLastError('Bluetooth needs a phone build');
  return null;
}
