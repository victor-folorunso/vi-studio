/** Pieces 17–32 (docs/REDESIGN.md): devices, saved data, the cloud, games, popups, pages, dates, forms, maps, themes, languages, JavaScript. */
import { describe, expect, it } from 'vitest';
import { compile } from '../src/index';
import { scanJsExports } from '../src/link';
import { appManifest } from '../src/service/appManifest';
import { typecheckApp } from './helpers/typecheck';

function out(src: string, check = true): string {
  const r = compile(src, { fileName: 'main.vi' });
  const errs = r.diagnostics.filter((d) => d.severity === 'error');
  expect(errs).toEqual([]);
  const app = r.files['App.tsx']!;
  if (check) expect(typecheckApp(app)).toEqual([]);
  return app;
}
const codes = (src: string): string[] => compile(src, { fileName: 'main.vi' }).diagnostics.map((d) => d.code ?? '');
const screen = (body: string) => `main home:\n  text: "hi"\n${body}`;

describe('saved, secret and cloud variables', () => {
  it('keeps them where the word says', () => {
    const app = out(`saved best = 0\nsecret token = ""\ncloud tasks = []\ncloud notes from todo_items = []\n${screen('')}`);
    expect(app).toContain(`vi.keep(S, { best: 'saved', token: 'secret', tasks: 'cloud:tasks', notes: 'cloud:todo_items' });`);
  });
  it('reset() puts a variable back', () => {
    const app = out(`score = 0\nstart_over():\n  reset(score)\n${screen('  on_tap: start_over()')}`);
    expect(app).toContain(`vi.reset(S, 'score')`);
    expect(app).toContain('vi.keep(S, {});');
  });
  it('reset() needs a top-level variable', () => {
    expect(codes(`f(x):\n  reset(x)\n${screen('')}`)).toContain('codegen/reset-what');
  });
  it('refuses a service-role key', () => {
    const src = `config:\n  supabase:\n    url: "https://a.supabase.co"\n    key: "sb_secret_abc"\n${screen('')}`;
    expect(codes(src)).toContain('codegen/secret-key');
  });
});

describe('the web and the phone', () => {
  it('load and send are waited for', () => {
    const app = out(`data = empty\nget():\n  data = load("https://x.com/a.json", 10 seconds)\n${screen('  on_tap: get()')}`);
    expect(app).toMatch(/async function get\(\)/);
    expect(app).toContain(`await vi.load('https://x.com/a.json', 10)`);
  });
  it('phone features compile to vi calls', () => {
    const app = out(`pic = empty\nsnap():\n  pic = take_photo()\n  vibrate()\n  copy("hi")\n${screen('  on_tap: snap()')}`);
    expect(app).toContain('S.pic = await vi.takePhoto();');
    expect(app).toContain('vi.vibrate();');
    expect(app).toContain(`vi.copy('hi');`);
  });
  it('call(number) opens the phone app', () => {
    expect(out(screen('  on_tap: call("0800")'))).toContain(`vi.dial('0800')`);
  });
});

describe('games', () => {
  it('movement words, on_key and after', () => {
    const app = out(`main game:\n  on_key:\n    space: jump(player)\n    p: pause()\n  children:\n    player\nplayer:\n  move: arrows\n  gravity: normal\n  speed: 5\n  on_tap: after(2 seconds, shake(screen, 0.3 seconds))\n`);
    expect(app).toContain(`move: 'arrows'`);
    expect(app).toContain(`gravity: 'normal'`);
    expect(app).toContain(`space: () => vi.jump('player')`);
    expect(app).toContain('p: () => vi.pause()');
    expect(app).toContain('vi.after(2, () => vi.shake(');
  });
  it('move: away from x', () => {
    expect(out(screen(`  children:\n    a\n    b\na:\n  text: "A"\nb:\n  move: away from a`))).toContain(`move: ['away', 'from', 'a']`);
  });
});

describe('dates and time', () => {
  it('dates add calendar months', () => {
    const app = out(`d = now() + 3 days\ne = date(2026, 12, 25) + 1 month\n${screen('')}`);
    expect(app).toContain(`vi.timeMath(vi.now(), '+', 259200)`);
    expect(app).toContain(`vi.timeMath(vi.date(2026, 12, 25), '+', vi.months(1))`);
  });
  it('months only work with dates', () => {
    expect(codes(`main x():\n  wait(1 month)`)).toContain('codegen/unsupported');
  });
  it('date words read through vi.get', () => {
    expect(out(`d = now()\n${screen('  on_tap: print(d.weekday)')}`)).toContain(`vi.get(S.d, 'weekday')`);
  });
});

describe('text and number helpers', () => {
  it('helpers with and without brackets', () => {
    const app = out(`t = " a,b "\nn = 3.14159\n${screen('  on_tap: print(t.tidy.split(","), n.round(2), [1, 2].total, ["a"].join("-"))')}`);
    expect(app).toContain(`vi.call(vi.get(S.t, 'tidy'), 'split', ',')`);
    expect(app).toContain(`vi.call(S.n, 'round', 2)`);
    expect(app).toContain(`vi.get([1, 2], 'total')`);
    expect(app).toContain(`'join'`);
  });
});

describe('popups, pages and forms', () => {
  it('pages and go_to(page)', () => {
    const app = out(`main home:\n  children:\n    pages\npages:\n  arrange: pages\n  children:\n    a\n    b\na:\n  text: "A"\n  on_tap: go_to(b, fade)\nb:\n  text: "B"\n  color: blue if (pages.page == a) else gray\n`);
    expect(app).toContain(`vi.goToPage('b', 'fade')`);
    expect(app).toContain(`vi.same(vi.get(vi.ref('pages'), 'page'), vi.ref('a'))`);
  });
  it('popup words and forms', () => {
    const app = out(screen(`  children:\n    box\n    vol\nbox:\n  input: "Email"\n  expects: email\n  limit: 50\n  layer: top\n  appear: slide_up\n  on_back: box.visible = false\nvol:\n  slider: 0 to 100\n  on_change: print(vol.value)`));
    expect(app).toContain(`expects: 'email'`);
    expect(app).toContain(`layer: 'top'`);
    expect(app).toContain(`appear: 'slide_up'`);
    expect(app).toContain('slider: [0, 100]');
  });
});

describe('maps, themes and languages', () => {
  it('map and pins', () => {
    const app = out(screen(`  children:\n    m\nm:\n  map: "Lagos"\n  zoom: city\n  children:\n    pin\npin:\n  place: location(6.6, 3.35)\n  icon: home`));
    expect(app).toContain(`map: 'Lagos'`);
    expect(app).toContain(`zoom: 'city'`);
    expect(app).toContain('place: vi.location(6.6, 3.35)');
  });
  it('themes become vi.themes', () => {
    const app = out(`themes:\n  light:\n    ink: black\n  dark:\n    ink: white\n${screen('  on_tap: use_theme(dark)')}`);
    expect(app).toContain(`vi.themes({ light: { ink: 'black' }, dark: { ink: 'white' } });`);
    expect(app).toContain(`vi.useTheme('dark')`);
  });
  it('a theme colour cannot use a built-in colour name', () => {
    expect(codes(`themes:\n  light:\n    blue: black\n${screen('')}`)).toContain('codegen/reserved-name');
  });
  it('warns about a missing language', () => {
    expect(codes(`config:\n  languages: english, yoruba\nmain home:\n  text: { english: "Hello" }`)).toContain('codegen/missing-language');
  });
});

describe('the JavaScript escape hatch', () => {
  const files: Record<string, string> = {
    'src/js/party.ts': 'export async function celebrate(times: number) { return times; }\nexport const rate = 3;\n',
    'src/js/chart.tsx': 'export function sales_chart({ data, title }: { data: number[]; title: string }) {\n  return <Text>{title}</Text>;\n}\n',
  };
  const build = (src: string) => compile(src, { fileName: 'src/main.vi', files, listFiles: () => ['src/main.vi', ...Object.keys(files)] });

  it('reads exports from the text', () => {
    const x = scanJsExports(files['src/js/chart.tsx']!, 'src/js/chart.tsx');
    expect(x.map((e) => [e.name, e.kind, e.props])).toEqual([['sales_chart', 'component', ['data', 'title']]]);
    const y = scanJsExports(files['src/js/party.ts']!, 'src/js/party.ts');
    expect(y.map((e) => [e.name, e.kind, e.async])).toEqual([['celebrate', 'function', true], ['rate', 'value', false]]);
  });
  it('functions are called and waited for; components go in children', () => {
    const r = build(`sales = [1, 2]\nwin():\n  celebrate(rate)\nmain home:\n  on_tap: win()\n  children:\n    sales_chart(sales, "Sales")\n`);
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const app = r.files['App.tsx']!;
    expect(app).toContain(`import * as J_chart from './src/js/chart';`);
    expect(app).toContain(`import * as J_party from './src/js/party';`);
    expect(app).toContain('await J_party.celebrate(J_party.rate)');
    expect(app).toContain(`<J_chart.sales_chart data={S.sales} title={'Sales'} />`);
    expect(r.files['src/js/party.ts']).toBe(files['src/js/party.ts']);
  });
  it('a name in both a .vi and a .js file is a duplicate', () => {
    const r = build(`celebrate():\n  print(1)\nmain home:\n  text: "x"\n`);
    expect(r.diagnostics.map((d) => d.code)).toContain('link/duplicate-name');
  });
  it('config packages are listed for the preview', () => {
    const r = build(`config:\n  packages: "react-native-confetti-cannon"\nmain home:\n  text: "x"\n`);
    expect(JSON.parse(r.files['vi-packages.json']!)).toEqual({ packages: ['react-native-confetti-cannon'] });
    expect(build(`config:\n  packages: "bad name; rm"\nmain home:\n  text: "x"\n`).diagnostics.map((d) => d.code)).toContain('codegen/bad-package');
  });
});

describe('the store build reads the new config keys', () => {
  it('link, ads and maps_key', () => {
    const m = appManifest(`config:\n  name: "Shop"\n  link: "myshop"\n  ads: "ca-app-pub-123~456"\n  maps_key: "K"\nmain home:\n  text: "x"\n`, 'shop');
    expect(m.problems).toEqual([]);
    expect(m.scheme).toBe('myshop');
    expect(m.ads).toEqual({ android: 'ca-app-pub-123~456', ios: 'ca-app-pub-123~456' });
    expect(m.mapsKey).toBe('K');
  });
  it('link: with a website', () => {
    const m = appManifest(`config:\n  link: "myshop", "https://MyShop.com/"\nmain home:\n  text: "x"\n`, 'shop');
    expect(m.problems).toEqual([]);
    expect(m.scheme).toBe('myshop');
    expect(m.website).toBe('myshop.com');
    expect(appManifest(`config:\n  link: "myshop", "not a.site!"\nmain home:\n  text: "x"\n`, 'shop').problems.join(' ')).toContain('website');
  });
  it('an ad unit id is not an app id', () => {
    const m = appManifest(`config:\n  ads: "ca-app-pub-123/456"\nmain home:\n  text: "x"\n`, 'shop');
    expect(m.problems.join(' ')).toContain('AdMob app id');
  });
});

describe('accessibility warnings', () => {
  it('an icon you tap needs spoken:', () => {
    expect(codes(screen('  children:\n    del\ndel:\n  icon: close\n  on_tap: print(1)'))).toContain('codegen/spoken-missing');
    expect(codes(screen('  children:\n    del\ndel:\n  icon: close\n  spoken: "Delete"\n  on_tap: print(1)'))).not.toContain('codegen/spoken-missing');
  });
  it('text too close to its background', () => {
    expect(codes('main home:\n  color: yellow[200]\n  text: "hi"\n  text_style: white')).toContain('codegen/low-contrast');
    expect(codes('main home:\n  color: blue[900]\n  text: "hi"\n  text_style: white')).not.toContain('codegen/low-contrast');
  });
});

