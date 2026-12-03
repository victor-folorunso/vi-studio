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
  // The first layouts can be passing ones (an icon font still loading, a page sliding in): judge the
  // size it settles at, a moment later.
  const known = settling.get(base);
  settling.set(base, { name, w, h });
  if (known) return;
  setTimeout(() => {
    const last = settling.get(base)!;
    settling.delete(base);
    if (last.w >= FINGERTIP && last.h >= FINGERTIP) return;
    warnOnce(`tap:${base}`,
      `'${last.name}' is ${Math.round(last.w)} × ${Math.round(last.h)} points, smaller than a fingertip (${FINGERTIP} × ${FINGERTIP}): make it bigger or give it space_inside so it is easy to tap`);
  }, SETTLE_MS);
}

/** How long a size has to settle before it is judged. */
export const SETTLE_MS = 1500;
const settling = new Map<string, { name: string; w: number; h: number }>();
