import { describe, expect, it } from 'vitest';
import { compile, service } from '../../src';

const SRC = `config:
  app_name: "My Shop"
  id: com.acme.shop
  version: "1.2.0"
  icon: \\assets\\icon.png
  splash:
    color: white
    logo: \\assets\\splash.png
    duration: 1

main app:
  text_content: "Hi"
`;

describe('appManifest', () => {
  it('reads name, id, version, icon and splash', () => {
    const m = service.appManifest(SRC, 'folder');
    expect(m).toMatchObject({ name: 'My Shop', id: 'com.acme.shop', idGiven: true, version: '1.2.0', slug: 'my-shop', icon: 'assets/icon.png', splash: { color: '#FFFFFF', image: 'assets/splash.png' }, problems: [] });
  });

  it('id and version keys compile without warnings about unknown keys', () => {
    const d = compile(SRC).diagnostics.filter((x) => x.severity !== 'info');
    expect(d.filter((x) => x.severity === 'error')).toEqual([]);
    expect(d.map((x) => x.message).join('\n')).not.toMatch(/\bid\b.*unknown|unknown.*\bversion\b/i);
  });

  it('makes up an id and version when missing', () => {
    const m = service.appManifest('config:\n  app_name: "Tip Calc 2"\n\nmain app:\n  width: 1\n', 'x', 'Jane Doe');
    expect(m.id).toBe('com.janedoe.tipcalc2');
    expect(m.idGiven).toBe(false);
    expect(m.version).toBe('1.0.0');
    expect(service.appManifest('main app:\n  width: 1\n', 'cool-app').name).toBe('cool-app');
  });

  it('reports bad ids and versions', () => {
    const m = service.appManifest('config:\n  id: "shop"\n  version: "one"\n', 'x');
    expect(m.problems.length).toBe(2);
  });
});

it('config id compiles to a plain string', () => {
  const t = compile(SRC).files['App.tsx'];
  expect(t).toContain("id: 'com.acme.shop'");
});

describe('appManifest with config in its own file', () => {
  it('reads the config from an imported config.vi', () => {
    const files = { 'config.vi': 'config:\n  app_name: "Split App"\n  id: com.me.split\n  version: "3.1.0"\n' };
    const m = service.appManifest('import config.vi\n\nmain app:\n  width: 1\n', 'folder', undefined, files);
    expect(m).toMatchObject({ name: 'Split App', id: 'com.me.split', version: '3.1.0', problems: [] });
    expect(service.appManifest('import config.vi\n\nmain app:\n  width: 1\n', 'folder').name).toBe('folder');
  });
});
