// Edge-to-edge colour: the strips under the status bar / notch and the home indicator take the
// colour of what touches that edge of the screen, so a blue header runs up into the notch.
//
// The screen reports its own colour (level 0). Its first child reports for the top edge and its
// last child for the bottom edge (level 1), when it has a colour and spans the screen's width.
// Higher levels win; a container that disappears takes its colour back.

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type Edge = 'top' | 'bottom';
type Report = (edge: Edge, level: number, key: string, color: string | null) => void;

/** Which screen edges the containers under this provider touch. */
export const EdgeCtx = createContext<{ top: boolean; bottom: boolean }>({ top: false, bottom: false });
const ReportCtx = createContext<Report | null>(null);

export interface Tints { top: string | null; bottom: string | null }

/** Holds the reported colours; `children` render the app, `render(tints)` draws the strips. */
export function useEdgeTints(): [Tints, (p: { children: React.ReactNode }) => React.JSX.Element] {
  const [reports, setReports] = useState<Record<string, { edge: Edge; level: number; color: string | null }>>({});
  const report = useMemo<Report>(() => (edge, level, key, color) => {
    setReports((r) => {
      const id = `${edge}:${key}`;
      const prev = r[id];
      if (color === null) {
        if (!prev) return r;
        const next = { ...r };
        delete next[id];
        return next;
      }
      if (prev && prev.color === color && prev.level === level) return r;
      return { ...r, [id]: { edge, level, color } };
    });
  }, []);
  const pick = (edge: Edge): string | null => {
    let best: { level: number; color: string | null } | null = null;
    for (const v of Object.values(reports)) if (v.edge === edge && (!best || v.level >= best.level)) best = v;
    return best?.color ?? null;
  };
  const tints = { top: pick('top'), bottom: pick('bottom') };
  const Provider = useMemo(() => function EdgeReports({ children }: { children: React.ReactNode }) {
    return <ReportCtx.Provider value={report}>{children}</ReportCtx.Provider>;
  }, [report]);
  return [tints, Provider];
}

/** A container reports its colour for the screen edges it touches. */
export function useReportEdges(key: string, color: string | null | undefined, level: number, edges: { top: boolean; bottom: boolean }): void {
  const report = useContext(ReportCtx);
  const c = color ?? null;
  useEffect(() => {
    if (!report) return;
    if (edges.top) report('top', level, key, c);
    if (edges.bottom) report('bottom', level, key, c);
    return () => {
      if (edges.top) report('top', level, key, null);
      if (edges.bottom) report('bottom', level, key, null);
    };
  }, [report, key, c, level, edges.top, edges.bottom]);
}

/** Wrap a screen's children so the first touches the top edge and the last the bottom edge. */
export function markEdges(kids: React.ReactNode): React.ReactNode {
  const list = React.Children.toArray(kids);
  if (!list.length) return kids;
  return list.map((k, i) => {
    const top = i === 0, bottom = i === list.length - 1;
    if (!top && !bottom) return k;
    return <EdgeCtx.Provider key={(k as { key?: React.Key }).key ?? i} value={{ top, bottom }}>{k}</EdgeCtx.Provider>;
  });
}

/** Light status-bar text on dark colours. */
export function isDark(color: string | null): boolean {
  if (!color) return false;
  const m = /^#?([0-9a-f]{6})/i.exec(color) ?? /^#?([0-9a-f]{3})$/i.exec(color);
  let r = 255, g = 255, b = 255;
  if (m) {
    const h = m[1].length === 3 ? m[1].split('').map((x) => x + x).join('') : m[1];
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
  } else {
    const rgb = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(color);
    if (!rgb) return false;
    [r, g, b] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 150;
}
