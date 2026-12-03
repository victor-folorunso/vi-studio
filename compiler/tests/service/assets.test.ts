import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';

const ASSETS = ['assets/cat.png', 'assets/bg/sky.jpg', 'assets/jump.mp3', 'assets/intro.mp4', 'assets/notes.txt'];

function complete(src: string, assets: string[] = ASSETS) {
  const i = src.indexOf('|');
  const source = src.slice(0, i) + src.slice(i + 1);
  const lines = source.slice(0, i).split('\n');
  const doc = S.createDocument(source, { listAssets: () => assets });
  return S.getCompletions(doc, { line: lines.length, col: lines[lines.length - 1].length + 1 });
}

describe('asset path completions', () => {
  it('lists images after @, and writes @name', () => {
    const items = complete('main a:\n  image: @c|');
    expect(items.map((i) => i.label)).toEqual(['bg/sky.jpg', 'cat.png']);
    const cat = items.find((i) => i.label === 'cat.png')!;
    expect(cat.insertText).toBe('@cat.png');
    expect(cat.filterText).toBe('@cat.png');
    expect(cat.range).toMatchObject({ line: 2, col: 10 });
    expect(items.find((i) => i.label === 'bg/sky.jpg')!.insertText).toBe('@bg/sky.jpg');
  });

  it('lists sounds for audio and videos for video', () => {
    expect(complete('main a:\n  audio: @|').map((i) => i.label)).toEqual(['jump.mp3']);
    expect(complete('main a:\n  video: |').map((i) => i.label)).toEqual(['intro.mp4']);
  });

  it('lists images right after the colon of a path attribute', () => {
    expect(complete('main a:\n  image: |').map((i) => i.label)).toEqual(['bg/sky.jpg', 'cat.png']);
  });

  it('lists only sounds inside play() and for audio', () => {
    expect(complete('f():\n  play(|').map((i) => i.label)).toEqual(['jump.mp3']);
    expect(complete('f():\n  play(@ju|').map((i) => i.label)).toEqual(['jump.mp3']);
    expect(complete('main a:\n  audio: @|').map((i) => i.label)).toEqual(['jump.mp3']);
  });

  it('lists only videos for video', () => {
    expect(complete('main a:\n  video: @|').map((i) => i.label)).toEqual(['intro.mp4']);
  });

  it('falls back to the usual completions when there are no matching assets', () => {
    const items = complete('main a:\n  image: |', []);
    expect(items.map((i) => i.label)).toContain('@');
    expect(items.find((i) => i.label === '@')!.insertText).toBe('@');
  });
});
