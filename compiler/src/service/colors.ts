/** Colour swatches: `red`, `blue[600]`, `rgb(r, g, b)`. Token-based, so it works on broken code too. */
import { COLOR_NAMES, colorHex } from '../vocab';
import type { ColorInfo, ViDocument } from './index';
import { stateOf, symbolsOf } from './document';
import { occAt } from './symbols';
import { loc } from './util';

const COLOURS = new Set(COLOR_NAMES);

function hexToRgba(hex: string): [number, number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
}

const clamp = (n: number): number => Math.max(0, Math.min(255, Math.round(n)));

export function colors(doc: ViDocument): ColorInfo[] {
  const st = stateOf(doc);
  const t = symbolsOf(doc);
  const toks = st.scan.tokens.filter((x) => x.type !== 'comment');
  const out: ColorInfo[] = [];
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i];
    if (tk.type !== 'ident') continue;
    const prev = toks[i - 1];
    const next = toks[i + 1];
    if (prev && prev.text === '.' && prev.line === tk.line) continue;
    if (tk.text === 'rgb' && next?.text === '(') {
      const a = toks[i + 2], c1 = toks[i + 3], b = toks[i + 4], c2 = toks[i + 5], c = toks[i + 6], close = toks[i + 7];
      if (a?.type === 'number' && c1?.text === ',' && b?.type === 'number' && c2?.text === ',' && c?.type === 'number' && close?.text === ')') {
        const o = occAt(t, tk.line, tk.col);
        if (o?.sym) continue;
        out.push({ range: loc(tk.line, tk.col, close.endLine, close.endCol), rgba: [clamp(+a.text), clamp(+b.text), clamp(+c.text), 1] });
        i += 7;
      }
      continue;
    }
    if (!COLOURS.has(tk.text)) continue;
    if (next && (next.text === ':' || next.text === '(' || next.text === '=') && next.line === tk.line) continue;
    const o = occAt(t, tk.line, tk.col);
    if (o?.sym || o?.role === 'property' || o?.role === 'attribute') continue;
    let shade: number | undefined;
    let end = tk;
    if (next?.text === '[' && next.col === tk.endCol && next.line === tk.line && toks[i + 2]?.type === 'number' && toks[i + 3]?.text === ']') {
      shade = Number(toks[i + 2].text);
      end = toks[i + 3];
    }
    const hex = colorHex(tk.text, shade);
    if (!hex) continue;
    out.push({ range: loc(tk.line, tk.col, end.endLine, end.endCol), rgba: hexToRgba(hex) });
    if (end !== tk) i += 3;
  }
  return out;
}
