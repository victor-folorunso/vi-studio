/**
 * Which .vi file runs. A project runs `main.vi`; every other file is a library that `main.vi`
 * (or another library) imports, so it needs no `main` of its own. Without a `main.vi`, the file
 * you are editing runs. The Learn playground always runs.
 */
export const ENTRY_FILE = 'main.vi';
export const PLAYGROUND = 'playground.vi';

/** True for files that are imported, not run (no "Nothing to run" error for them). */
export function isLibraryFile(fileName: string, projectHas: (path: string) => boolean): boolean {
  if (fileName === PLAYGROUND) return false;
  if (fileName.toLowerCase() === ENTRY_FILE) return false;
  return projectHas(ENTRY_FILE);
}
