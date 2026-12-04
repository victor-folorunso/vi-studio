// Static, search-engine-readable pages for the website, made from the docs at build time:
//   learn/            the course: every lesson by section (docs/learn/index.json)
//   learn/<id>/       one page per lesson (docs/learn/*.md)
//   guide/            the language guide on one page (docs/language/guide.md)
// plus sitemap.xml listing them with the hand-written pages. The docs stay the single source:
// nothing here is committed, finish-site.mjs runs it after `vite build`.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';

const SITE = 'https://victor-folorunso.github.io/vi-studio/';
const REPO = 'https://github.com/victor-folorunso/vi-studio';
const AUTHOR = { '@type': 'Person', name: 'Victor Folorunso', url: 'https://victor-folorunso.github.io/' };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Vi colouring: comments, strings, names before a colon, keywords and numbers.
const VI = /(<#[\s\S]*?#>)|(#(?![0-9a-fA-F]{3,8}\b)[^\n]*)|("(?:[^"\\\n]|\\.)*")|(^[ \t]*(?:main |screen )?[a-z_][a-z0-9_]*(?:, ?[a-z_][a-z0-9_]*)*(?:\([^)\n]*\))?(?=:))|(\b(?:if|else|for|in|and|or|not|return|while|true|false|main|screen|import|from|max|auto)\b)|(\b\d+(?:\.\d+)?\b)/gm;
const CLS = [null, 'c', 'c', 's', 'n', 'k', 'm'];
function highlightVi(code) {
  let out = '', last = 0;
  for (const m of code.matchAll(VI)) {
    out += esc(code.slice(last, m.index));
    const g = m.findIndex((x, i) => i > 0 && x !== undefined);
    out += `<span class="${CLS[g]}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + esc(code.slice(last));
}

function markdown({ toc } = {}) {
  const seen = new Map();
  return new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        let id = slug(html) || 'section';
        const n = seen.get(id) ?? 0;
        seen.set(id, n + 1);
        if (n) id += `-${n}`;
        if (depth === 2 && toc) toc.push({ id, html });
        return depth === 1 ? `<h1>${html}</h1>\n` : `<h${depth} id="${id}"><a class="anchor" href="#${id}">${html}</a></h${depth}>\n`;
      },
      code({ text, lang }) {
        const kind = (lang || '').split(/\s+/)[0];
        if (kind === 'vi-demo') return ''; // an interactive demo, only inside Vi Studio
        const body = kind === 'vi' ? highlightVi(text) : esc(text);
        return `<pre class="code${kind === 'vi' ? ' vi' : ''}"><code>${body}</code></pre>\n`;
      },
    },
  });
}

const LOGO = `<svg viewBox="0 0 120 120" aria-hidden="true"><polygon points="14,20 106,20 60,102" fill="#6D4AFF" stroke="#6D4AFF" stroke-width="10" stroke-linejoin="round"/><rect x="32" y="30" width="56" height="12" rx="6" fill="#FFFFFF"/><rect x="44" y="50" width="32" height="12" rx="6" fill="#DCD2FF"/><rect x="53" y="70" width="14" height="11" rx="5.5" fill="#B9A8FF"/></svg>`;

/** A whole page. `up` is the path back to the site root ("../" or "../../"). */
function page({ url, title, description, up, body, jsonld, type = 'article', md }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${SITE}${url}" />
${md ? `<link rel="alternate" type="text/markdown" href="${SITE}${md}" />\n` : ''}<link rel="icon" type="image/png" href="${up}favicon.png" />
<meta property="og:type" content="${type}" />
<meta property="og:site_name" content="Vi Studio" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:url" content="${SITE}${url}" />
<meta property="og:image" content="${SITE}og.png" />
<meta property="og:image:width" content="1280" />
<meta property="og:image:height" content="640" />
<meta property="og:image:alt" content="Vi Studio: Vi code beside the mobile app it makes" />
<meta name="twitter:card" content="summary_large_image" />
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
<link rel="stylesheet" href="${up}site.css" />
</head>
<body>
<div class="wrap">
  <header class="top">
    <a class="brand" href="${up}" aria-label="Vi Studio">${LOGO} vi studio</a>
    <nav>
      <a href="${up}learn/">Lessons</a>
      <a href="${up}guide/" class="hide-sm">Guide</a>
      <a href="${up}about/" class="hide-sm">About</a>
      <a href="${REPO}">GitHub</a>
    </nav>
  </header>
  <main class="doc">
${body}
  </main>
  <footer>
    <p><a href="${up}">Open Vi Studio</a> · <a href="${up}learn/">Lessons</a> · <a href="${up}guide/">Language guide</a> · <a href="${up}about/">About Vi</a> · <a href="${up}react-native/">Vi for React Native developers</a> · <a href="${REPO}">GitHub</a></p>
    <p>Vi and Vi Studio are made by <a href="https://victor-folorunso.github.io/">Victor Folorunso</a> and contributors, MIT licensed. Found a mistake? <a href="${REPO}/issues/new/choose">Open an issue</a>.</p>
  </footer>
</div>
</body>
</html>
`;
}

function write(site, url, html) {
  const dir = path.join(site, url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'index.html'), html);
}

const TRY = (up) => `<p class="try">Every example here runs in <a href="${up}">Vi Studio</a>: open it in your browser (phones too) and press <b>Start learning</b> on the welcome page. Each code block there has a <b>Try it</b> button that runs it in the phone preview.</p>`;

/** Lessons grouped by section, in course order. */
function sectionsOf(lessons) {
  const sections = [];
  for (const l of lessons) {
    let s = sections.find((x) => x.name === l.section);
    if (!s) sections.push((s = { name: l.section, items: [] }));
    s.items.push(l);
  }
  return sections;
}

/** Search results show about 160 characters of a description: cut at a word, never mid-word. */
const clip = (s, max = 160) => (s.length <= max ? s : s.slice(0, s.lastIndexOf(' ', max - 1)).replace(/[,;:]$/, '') + '…');

// For AI assistants and crawlers (https://llmstxt.org): plain Markdown they can read without
// running the app. llms.txt is the map, llms-full.txt is every lesson and the guide in one file,
// and each lesson and the guide also has a .md copy next to its page.
const ABOUT_VI = `Vi is a free, open-source (MIT) programming language for building real mobile apps, made for
beginners and students. A .vi file describes each screen in plain words (\`arrange: center\`,
\`on_tap: count = count + 1\`), and the Vi compiler turns it into an ordinary React Native (Expo)
app for Android, iOS and the web. Nothing is locked in: the output is plain React Native, any
.tsx file in a project joins the app, and any React Native or npm package can be imported.

Vi Studio is its editor (an IDE). It runs on Windows (Tauri desktop app), in any web browser and
on a phone, with the app running live in a phone preview as you type, Inspect to jump from the
phone to the code, drag-to-move, Expo Go QR codes, store builds through Expo EAS, Git, and 36
built-in lessons. No account is needed to use it in the browser.`;

const FACTS = `- Website and browser IDE: ${SITE}
- Source code: ${REPO} (MIT license)
- Download for Windows: ${REPO}/releases/latest
- Free lessons: ${SITE}learn/
- Language guide: ${SITE}guide/
- Vi for React Native developers: ${SITE}react-native/
- Author: Victor Folorunso, with contributors
- Not to be confused with the vi text editor or the V programming language (vlang).`;

/** A docs Markdown file as plain Markdown for readers outside Studio. */
const plainMd = (md) => md.replace(/\r\n/g, '\n')
  .replace(/```vi-demo\n[\s\S]*?```\n?\n?/g, '') // interactive demos only exist inside Studio
  .trim() + '\n';

function buildLlmsFiles(site, docs, lessons) {
  const guide = plainMd(readFileSync(path.join(docs, 'language', 'guide.md'), 'utf8'));
  writeFileSync(path.join(site, 'guide.md'), guide);
  const lessonMd = lessons.map((l) => {
    const md = plainMd(readFileSync(path.join(docs, 'learn', l.file), 'utf8'));
    writeFileSync(path.join(site, 'learn', `${l.id}.md`), md);
    return { ...l, md };
  });
  const sections = sectionsOf(lessonMd);

  writeFileSync(path.join(site, 'llms.txt'), `# Vi and Vi Studio

> Vi is a beginner-friendly, open-source programming language that compiles to React Native (Expo),
> so one Vi project runs on Android, iOS and the web. Vi Studio is its free IDE for Windows, the web
> browser and phones, with a live app preview and built-in lessons.

${ABOUT_VI}

${FACTS}

## Language

- [Language guide](${SITE}guide.md): everything Vi can do, with examples
${lessonMd.filter((l) => /cheat|reference/i.test(l.id)).map((l) => `- [${l.title}](${SITE}learn/${l.id}.md): ${l.summary}`).join('\n')}

${sections.map((s) => `## Lessons: ${s.name}

${s.items.map((l) => `- [${l.title}](${SITE}learn/${l.id}.md): ${l.summary}`).join('\n')}`).join('\n\n')}

## Optional

- [Everything above in one file](${SITE}llms-full.txt)
- [About Vi (web page)](${SITE}about/)
- [Vi beside the React Native it generates](${SITE}react-native/)
- [Contributing guide](${REPO}/blob/main/CONTRIBUTING.md)
`);

  writeFileSync(path.join(site, 'llms-full.txt'), `# Vi and Vi Studio: the complete documentation

${ABOUT_VI}

${FACTS}

The rest of this file is the Vi language guide followed by all ${lessons.length} lessons, in course order.

${guide.replace(/^# /, '# Language guide: ')}
${lessonMd.map((l, i) => `\n---\n\nLesson ${i + 1} of ${lessons.length} (${l.section}). Web page: ${SITE}learn/${l.id}/\n\n${l.md}`).join('')}`);
}

export function buildDocsPages(site, docs) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = ['', 'about/', 'react-native/'];
  // The live demos only run inside Studio, so the web pages don't promise them.
  const lessons = JSON.parse(readFileSync(path.join(docs, 'learn', 'index.json'), 'utf8')).lessons.map((l) => ({ ...l, summary: l.summary.replace(/ With a live demo\.?/, '') }));
  const course = { '@type': 'Course', name: 'Learn Vi: build real mobile apps', description: `${lessons.length} free lessons on the Vi language and Vi Studio, from your first screen to store builds.`, url: `${SITE}learn/`, provider: AUTHOR, isAccessibleForFree: true, inLanguage: 'en' };

  // learn/<id>/
  lessons.forEach((l, i) => {
    const md = readFileSync(path.join(docs, 'learn', l.file), 'utf8').replace(/\r\n/g, '\n');
    // The lesson's summary goes right under its title, as the page's lead.
    const content = markdown().parse(md).replace(/<\/h1>\n/, `</h1>\n<p class="lead">${esc(l.summary)}</p>\n`);
    const prev = lessons[i - 1], next = lessons[i + 1];
    const pager = `<nav class="pager">${prev ? `<a href="../${prev.id}/">← ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="../${next.id}/">${esc(next.title)} →</a>` : ''}</nav>`;
    const section = sectionsOf(lessons).find((s) => s.name === l.section);
    const others = section.items.filter((x) => x !== l);
    const more = others.length ? `    <h2 id="more-in-this-section">More in ${esc(l.section)}</h2>
    <ul class="lessons">
${others.map((x) => `      <li><a href="../${x.id}/">${esc(x.title)}</a><span>${esc(x.summary)}</span></li>`).join('\n')}
    </ul>` : '';
    const body = `    <p class="crumbs"><a href="../">Lessons</a> · ${esc(l.section)} · ${i + 1} of ${lessons.length}</p>
    ${content}
    ${TRY('../../')}
    ${pager}
${more}
    <p class="about-vi"><b>About Vi.</b> Vi is a free, open-source programming language for building real mobile apps. You describe each screen in plain words, and Vi compiles it to React Native (Expo) for Android, iOS and the web. Its editor, Vi Studio, runs on Windows, in any browser and on your phone, with the app running live as you type. <a href="../../about/">Read more about Vi</a>.</p>`;
    const long = `${l.title} | Learn to build mobile apps with Vi`;
    write(site, `learn/${l.id}`, page({
      url: `learn/${l.id}/`, up: '../../', md: `learn/${l.id}.md`,
      title: long.length <= 62 ? long : `${l.title} | Learn Vi`,
      description: clip(`${l.summary} Lesson ${i + 1} of a free course on building mobile apps with Vi and React Native.`),
      body,
      jsonld: { '@context': 'https://schema.org', '@graph': [
        { '@type': 'TechArticle', headline: l.title, description: l.summary, url: `${SITE}learn/${l.id}/`, image: `${SITE}og.png`, author: AUTHOR, isPartOf: course, inLanguage: 'en', isAccessibleForFree: true },
        { '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Vi Studio', item: SITE },
          { '@type': 'ListItem', position: 2, name: 'Lessons', item: `${SITE}learn/` },
          { '@type': 'ListItem', position: 3, name: l.title, item: `${SITE}learn/${l.id}/` },
        ] },
      ] },
    }));
    urls.push(`learn/${l.id}/`);
  });

  // learn/
  const sections = sectionsOf(lessons);
  let n = 0;
  const list = sections.map((s) => `    <h2 id="${slug(s.name)}">${esc(s.name)}</h2>
    <ol class="lessons" start="${n + 1}">
${s.items.map((l) => (n++, `      <li><a href="${l.id}/">${esc(l.title)}</a><span>${esc(l.summary)}</span></li>`)).join('\n')}
    </ol>`).join('\n');
  write(site, 'learn', page({
    url: 'learn/', up: '../', type: 'website',
    title: 'Learn Vi: free lessons on building real mobile apps',
    description: `${lessons.length} free, short lessons on building real mobile apps for Android, iOS and the web with Vi and React Native. No experience needed.`,
    body: `    <h1>Learn Vi: build real mobile apps</h1>
    <p class="lead">${lessons.length} short lessons, from your first screen to timers, sound, several screens and store builds. No experience needed: Vi reads almost like a description of the screen, and turns it into a real React Native app.</p>
    ${TRY('../')}
${list}`,
    jsonld: { '@context': 'https://schema.org', ...course },
  }));
  urls.push('learn/');

  // guide/
  const toc = [];
  const guide = markdown({ toc }).parse(readFileSync(path.join(docs, 'language', 'guide.md'), 'utf8').replace(/\r\n/g, '\n'));
  write(site, 'guide', page({
    url: 'guide/', up: '../', md: 'guide.md',
    title: 'The Vi language guide: everything Vi can do',
    description: 'The complete guide to Vi, the beginner-friendly language for React Native apps: layout, text, data, functions, screens, lists, sound, storage, maps and more.',
    body: `    <p class="crumbs">Language guide · for the course, see <a href="../learn/">the lessons</a></p>
    <details class="toc"><summary>Contents</summary><ol>${toc.map((t) => `<li><a href="#${t.id}">${t.html}</a></li>`).join('')}</ol></details>
    ${guide}
    ${TRY('../')}`,
    jsonld: { '@context': 'https://schema.org', '@type': 'TechArticle', headline: 'The Vi language guide', url: `${SITE}guide/`, author: AUTHOR, inLanguage: 'en' },
  }));
  urls.push('guide/');

  buildLlmsFiles(site, docs, lessons);

  writeFileSync(path.join(site, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
  return urls.length;
}
