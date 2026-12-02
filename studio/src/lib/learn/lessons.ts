/** Learn lessons, bundled at build time from docs/learn (no network at runtime). */
import index from '../../../../docs/learn/index.json';

export interface Lesson {
  id: string;
  file: string;
  title: string;
  section: string;
  summary: string;
  markdown: string;
}

const raw = import.meta.glob('../../../../docs/learn/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const byFile = new Map(Object.entries(raw).map(([p, md]) => [p.slice(p.lastIndexOf('/') + 1), md]));

export const LESSONS: Lesson[] = (index as { lessons: Omit<Lesson, 'markdown'>[] }).lessons.map((l) => ({
  ...l,
  markdown: byFile.get(l.file) ?? `# ${l.title}\n\n_Lesson file ${l.file} is missing._`,
}));

export const SECTIONS: Array<{ name: string; lessons: Lesson[] }> = [];
for (const l of LESSONS) {
  const s = SECTIONS.find((x) => x.name === l.section);
  if (s) s.lessons.push(l);
  else SECTIONS.push({ name: l.section, lessons: [l] });
}

export function lessonById(id: string) {
  return LESSONS.find((l) => l.id === id);
}
