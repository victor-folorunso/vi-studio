/**
 * Browsers can have a minimum font size (Chrome: Settings → Appearance → Font size). Text below it is
 * drawn at the minimum while Monaco still spaces the lines for the smaller size, so the lines overlap.
 * The editor's font size is never set below that minimum.
 */
let measured: number | null = null;

/** The smallest font size this browser draws, in pixels (0 when it has none). */
export function browserMinFontSize(): number {
  if (measured !== null) return measured;
  if (typeof document === 'undefined' || !document.body) return 0;
  const probe = (px: number) => {
    const s = document.createElement('span');
    s.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${px}px monospace;`;
    s.textContent = 'MMMMMMMMMM';
    document.body.appendChild(s);
    const w = s.getBoundingClientRect().width;
    s.remove();
    return w;
  };
  const per = probe(100) / 100;
  measured = per > 0 ? Math.round(probe(1) / per) : 0;
  return measured;
}

export function editorFontSize(wanted: number | undefined): number {
  return Math.max(wanted ?? 14, browserMinFontSize());
}
