/**
 * Which .vi file runs. A project runs `src/main.vi` (new projects) or `main.vi` (older ones);
 * every other file is part of the app and needs no `main` of its own. Without either, the file
 * you are editing runs. The Learn playground always runs.
 */
export const ENTRY_FILES = ['src/main.vi', 'main.vi'];
/** The entry of new projects. */
export const ENTRY_FILE = 'src/main.vi';
export const PLAYGROUND = 'playground.vi';

/** The project's entry file, or null when it has none. */
export function entryOf(projectHas: (path: string) => boolean): string | null {
  return ENTRY_FILES.find((p) => projectHas(p)) ?? null;
}

/** True for files that are part of the app but don't run on their own (no "Nothing to run" error for them). */
export function isLibraryFile(fileName: string, projectHas: (path: string) => boolean): boolean {
  if (fileName === PLAYGROUND) return false;
  const entry = entryOf(projectHas);
  return entry !== null && fileName.toLowerCase() !== entry;
}
