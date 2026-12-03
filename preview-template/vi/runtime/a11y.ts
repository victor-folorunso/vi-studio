// Accessibility checks made while the app runs (piece 30). Pure: no React Native.
// The compiler warns about what it can see in the code (an icon you tap with no spoken:, text too close
// to its background); sizes are only known once the screen is laid out, so tap areas are checked here.

import { warnOnce } from './store';
import type { Attrs } from './types';

/** Apple and Google both ask for at least 44 × 44 points for anything tapped. */
export const FINGERTIP = 44;
/** Warn (once per container) when something you tap is smaller than a fingertip. */
export function checkTapArea(a: Attrs, name: string, base: string, w: number, h: number): void {
  const tappable = a.on_click !== undefined || a.on_long_press !== undefined || a.type === 'button';
  if (!tappable || w <= 0 || h <= 0 || a.move !== undefined) return;
  if (w >= FINGERTIP && h >= FINGERTIP) return;
  warnOnce(`tap:${base}`,
    `'${name}' is ${Math.round(w)} × ${Math.round(h)} points, smaller than a fingertip (${FINGERTIP} × ${FINGERTIP}): make it bigger or give it space_inside so it is easy to tap`);
}
