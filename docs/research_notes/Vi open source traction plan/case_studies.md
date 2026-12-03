# Case studies: how languages, DSLs, dev tools and beginner coding tools got their first users and contributors

Research date: 2026-12-03. Scope: transferable lessons for Vi / Vi Studio (solo maintainer, Nigeria, no budget). Every fact below has an inline source. Items marked "background knowledge, unverified" in Inferences/Gaps were NOT confirmed in this research pass and should be checked before being quoted.

## Q1. Solo-creator and small-team languages and tools: what made each take off?

### Takeaway
The best-documented breakouts combine four things: a demo you can see in seconds, a single clear "why", a creator who already had a network or got amplified by one, and very fast, generous handling of the first contributors. Excalidraw is the clearest zero-budget playbook (1.5k stars and 26 contributors in two weeks). Bun and Svelte took off on a single crisp claim: speed for Bun, "reactivity moved into the compiler" for Svelte. Godot shows that a well-timed outside event can double a user base in a month, but only if the project is already usable and open.

### Cited Findings

**Excalidraw (Christopher "Vjeux" Chedeau, Jan 2020): the most transferable zero-budget playbook**
- Started 1 Jan 2020. He tweeted about it the same day, showing progress built "in a few hours" with CodeSandbox, Rough and React hooks. He built in public from hour one. — [Vjeux, "Reflections on Excalidraw"](https://blog.vjeux.com/2020/uncategorized/reflections-on-excalidraw.html)
- After 2 weeks: about 12k unique active users, 1.5k GitHub stars and 26 contributors who shipped real code. The star chart followed an S-curve. — [Vjeux blog](https://blog.vjeux.com/2020/uncategorized/reflections-on-excalidraw.html)
- Traction drivers he named:
  - an existing Twitter following, amplified by Dan Abramov and Jordan Walke;
  - roughly 10 years of using a similar tool (Zwibbler), so he knew the demand was real;
  - quick help from the owners of the libraries he depended on.

  — [Vjeux blog](https://blog.vjeux.com/2020/uncategorized/reflections-on-excalidraw.html)
- How he onboarded contributors:
  - opened many small, well-described issues that people could skim and pick up;
  - aimed to reply to PRs in under 10 minutes;
  - gave commit access after a single merged PR;
  - merged imperfect PRs, then polished them himself;
  - publicly amplified contributors' work;
  - turned down ideas gently, not with a flat "no";
  - kept the core experience (shapes first) and refused features like login.

  — [Vjeux blog](https://blog.vjeux.com/2020/uncategorized/reflections-on-excalidraw.html)
- Lesson he stated directly: the buzz fades within days, so act fast and be decisive with contributors. — [Vjeux blog](https://blog.vjeux.com/2020/uncategorized/reflections-on-excalidraw.html)
- Later: reported to have more than 123k GitHub stars by May 2026. Excalidraw s.r.o. was incorporated and the paid Excalidraw+ launched in May 2021 to fund development, after the team found no good way to fund work in a volunteer-only model. — [Wikipedia: Excalidraw](https://en.wikipedia.org/wiki/Excalidraw); [Introducing Excalidraw+](https://plus.excalidraw.com/blog/introducing-excalidraw-plus)

**Bun (Jarred Sumner): benchmarks plus a single person's visible speed**
- Started as Sumner's side project to fix slow Next.js hot reload. He first tweeted about Bun around May 2021. — [JS Party #295 / Changelog](https://changelog.com/jsparty/295); [InfoWorld interview](https://www.infoworld.com/article/3700870/interview-with-jarred-sumner-buns-creator-talks-tech-funding-and-startups.html)
- v0.1.0 (2022) reportedly hit 20k GitHub stars in its first week. Treat this with caution: the figure comes from investor Kleiner Perkins' promotional post. — [Kleiner Perkins, "Celebrating Bun"](https://www.kleinerperkins.com/perspectives/celebrating-bun/)
- Nearly 40k stars by mid-2023, before 1.0. — [InfoWorld](https://www.infoworld.com/article/3700870/interview-with-jarred-sumner-buns-creator-talks-tech-funding-and-startups.html)
- Bun 1.0 shipped on 8 Sep 2023 with a launch video claiming roughly 10x speedups. Vercel, Replit, Rails and Laravel Sail quickly added support. — [bun.sh/1.0](https://bun.sh/1.0); [Pragmatic Engineer, 22 Sep 2023](https://blog.pragmaticengineer.com/bun-lessons-from-disrupting/)
- Bun added 29.3k stars in 2023, ranking #2 overall in JavaScript Rising Stars. It was the 2022 #1. — [risingstars.js.org 2023](https://risingstars.js.org/2023/en)
- Caveat on transferability: Sumner had a $100k Thiel Fellowship, and his company Oven raised more than $7M, which paid for full-time contributors. Commentators flagged the key-person risk. — [Pragmatic Engineer](https://blog.pragmaticengineer.com/bun-lessons-from-disrupting/)
- Skeptics at 1.0 questioned Node compatibility. — [InfoQ, Sep 2023](https://www.infoq.com/news/2023/09/bun-ga-nodejs-alternative)
- More than 5M monthly downloads about two years after 1.0. — [The Register, Oct 2025](https://www.theregister.com/2025/10/13/bun_13_full_of_features)

**Svelte 3 (Rich Harris): one talk that crystallised the "why"**
- "Rethinking Reactivity" was given at You Gotta Love Frontend in Israel in April 2019, alongside the Svelte 3 release. Its argument: runtime reactivity tracking costs bundle size and performance, so move reactivity into the compiler. — [Svelte blog: Svelte 3 Rethinking reactivity](https://svelte.dev/blog/svelte-3-rethinking-reactivity); [InfoQ interview, May 2019](https://www.infoq.com/news/2019/05/svelte-3-interview-rich-harris)
- Reviewers still recommended the talk years later as "a great standalone talk", even for non-Svelte users. The talk keeps acting as an on-ramp. — [Sebastian De Deyne](https://sebastiandedeyne.com/rethinking-reactivity/); [freek.dev](https://freek.dev/1327-rethinking-reactivity)

**Elm (Evan Czaplicki): friendly errors as the signature feature**
- "Compilers as Assistants" (19 Nov 2015, Elm 0.16) announced dramatically better error messages and no cascading errors. It framed the compiler as an assistant, not an adversary. — [elm-lang.org](https://elm-lang.org/blog/compilers-as-assistants); see also [Compiler Errors for Humans](https://elm-lang.org/news/compiler-errors-for-humans)
- The idea spread: GCC's internal UX guidelines quote "Compilers should be assistants, not adversaries", borrowed from Elm. — [GCC internals: User Experience Guidelines](https://gcc.gnu.org/onlinedocs/gccint/User-Experience-Guidelines.html)
- Elm 0.19.1 added syntax-error messages that "feel more like a teacher", guided by a community-collected catalogue of confusing errors. — [The Syntax Cliff](https://elm-lang.org/news/the-syntax-cliff); [InfoQ, Jan 2020](https://www.infoq.com/news/2020/01/elm-learn-syntax-error-message)
- HN discussion of the error-message work: [HN 9805978](https://news.ycombinator.com/item?id=9805978)

**Gleam (Louis Pilfold): slow build, community funding, v1 as a milestone**
- v1.0.0 was announced on 4 Mar 2024. Pilfold works on Gleam full time thanks to GitHub Sponsors, with Fly.io providing roughly half the funding at that point. — [Gleam v1 post](https://gleam.run/news/gleam-version-1/)
- All funding comes from sponsors, both corporate (e.g. Lambda) and individuals giving a few dollars a month. The GitHub Sponsors page showed about 381 current sponsors when checked. — [gleam.run news](https://gleam.run/news/convenient-code-actions/); [github.com/sponsors/lpil](https://github.com/sponsors/lpil)
- FOSDEM 2024 v1 goals: no breaking changes, no language bloat, keep improving developer experience. — [FOSDEM 2024 slides](https://archive.fosdem.org/2024/events/attachments/fosdem-2024-2039-gleam-past-present-future-/slides/22095/gleam_past_present_future_slides_rPz3g1U.pdf)
- Changelog interview on the scale of sponsor support: [Changelog #588](https://changelog.com/podcast/588)
- Added to the Thoughtworks Technology Radar ("Assess") in April 2025. — [Wikipedia: Gleam](https://www.wikiwand.com/en/articles/Gleam_(programming_language))

**htmx (Carson Gross): persona, humour and a contrarian "why"**
- Podcasts describe htmx's "viral rise on social media" and Gross's deliberate Twitter trolling and meme persona. — [Syntax #734, Feb 2024](https://syntax.fm/show/734/htmx-web-apps-with-carson-gross/transcript); [PodRocket](https://podrocket.logrocket.com/htmx-carson-gross)
- Core message: "complexity bad". — [InfoWorld interview](https://www.infoworld.com/article/3713164/complexity-bad-an-interview-with-carson-gross.html)
- #2 front-end framework in JS Rising Stars 2023 and #1 in 2024. — [risingstars.js.org 2024](https://risingstars.js.org/2024/en)
- htmx was a decade-plus continuation of intercooler.js, so it was "overnight" only after many years. — [answer.ai interview, Aug 2024](https://www.answer.ai/posts/2024-08-04-carson.html)

**Godot (Juan Linietsky and Ariel Manzur): open-sourcing a mature in-house tool, then a timing windfall**
- Developed in-house for years, then open-sourced under MIT in Feb 2014 (first public release dated 14 Jan 2014). Joined the Software Freedom Conservancy in Nov 2015. — [Wikipedia: Godot](https://www.wikiwand.com/en/articles/Godot_(game_engine)); [SFC interview with Linietsky](https://sfconservancy.org/blog/2020/dec/28/Juan-Linietsky-interview/)
- Unity announced its Runtime Fee on 12 Sep 2023. Godot's monthly funding reportedly doubled and its membership tripled. — [Game*Spark, 25 Sep 2023](https://www.gamespark.jp/article/2023/09/25/134465.html)
- Godot's user base reportedly doubled within a month, growth that normally took about a year. This comes from press, not audited figures. — [Game World Observer, Mar 2024](https://gameworldobserver.com/2024/03/27/godot-doubled-user-base-after-unity-controversy)
- Godot then launched a Development Fund, and Re-Logic donated $100k. — [Game World Observer](https://gameworldobserver.com/2024/03/27/godot-doubled-user-base-after-unity-controversy)
- History of the project: [Godot retrospective](https://godotengine.org/article/retrospective-and-future/); [A trip down Godot memory lane](https://godotengine.org/article/godot-history-images/)

### Inferences
- **A visual, instantly graspable output beats a feature list.** Excalidraw (a hand-drawn diagram), Bun (a benchmark bar chart) and Elm (a screenshot of a friendly error) all spread through a single image or GIF. For Vi, the equivalent is a side-by-side: a short Vi file next to the running phone app, ideally with Vi Studio on the phone itself.
- **A single "why" sentence matters more than breadth.** Examples: "compilers as assistants", "reactivity in the compiler", "complexity bad". Vi needs its own, for example "write an app in plain words, see it on your phone in seconds".
- **Contributor velocity comes from maintainer behaviour, and that costs nothing.** Vjeux's practices are free: small labelled issues, replies within minutes in the launch window, commit access after one PR, merging then polishing.
- **Funding came after traction, not before**, in the zero-budget cases (Excalidraw+, Gleam sponsors, Godot fund). Bun is the counter-case of VC money buying full-time staff, and is not transferable.
- **Timing windfalls (Godot/Unity) reward projects that are already usable and open.** Vi could watch for analogous moments: price changes or shutdowns at no-code and low-code mobile builders, or Expo/RN ecosystem shifts.

### Gaps
- **Not researched in this pass (search budget):** Zig, Odin, Vale, Hugo, Zed, Tauri, Expo, Flutter, Astro and Deno.
  - Background knowledge, unverified: Deno launched through Ryan Dahl's JSConf EU 2018 talk "10 Things I Regret About Node.js". Tauri grew on "smaller and lighter than Electron" bundle-size comparisons. Zig grew through Andrew Kelley's live-streams, talks and Zig Software Foundation donations. Odin grew through Handmade-community and game-dev channels (JangaFX's EmberGen). Hugo grew on "fastest static site generator" claims. All need primary sources before use.
- No HN launch-post comment counts were collected for any case.
- No star-history.com curves were retrieved, apart from Excalidraw's two-week figure and Bun's yearly totals.
- No primary data on htmx follower growth or its 2023 star count. The Rising Stars 2023 snippet was garbled.
- No primary figure for Svelte adoption immediately after the talk (npm downloads or stars).

## Q2. Beginner and education tools: how did they reach students and teachers?

### Takeaway
Education tools spread through institutions and teachers, not launch posts. Scratch and App Inventor both had MIT and NSF/Google backing, curriculum ties and teacher-facing resources. Their communities grew on "share your project, remix others'" loops. The commercial App Inventor forks (Thunkable, Kodular) grew by taking over an existing user community and its forum. p5.js and Processing grew through a teaching ecosystem: university courses, a foundation, an explicit community statement, and Dan Shiffman's Coding Train videos.

### Cited Findings

**Scratch (MIT Media Lab, Lifelong Kindergarten)**
- Went public in May 2007, with funding from NSF and the Intel Foundation and developed with UCLA education researchers. — [MIT News, 2007](https://news.mit.edu/2007/resnick-scratch)
- More than 600,000 downloads by Feb 2009. Young people share projects with each other online. — [NSF ScratchEd proposal (2009)](https://web.media.mit.edu/~mres/scratch/NSF-ScratchEd-proposal.pdf)
- More than 500,000 registered members and more than 1M shared projects, per an early community paper (date not visible in the snippet). — [Resnick et al. paper](https://web.media.mit.edu/~mres/papers/NDYD-final.pdf)
- By 2013: more than 1.5M registered users and more than 3M shared projects. — [MIT News, 2013](https://news.mit.edu/2013/scratch-two-released-0514.html)
- Design lineage: Etoys already let children share projects online and "look inside" each other's work, and Scratch made that its core loop. — [MIT Open Learning, "10 Sparks that Lit the Flame of Scratch"](https://openlearning.mit.edu/news/10-sparks-lit-flame-scratch)
- The NSF proposal funded ScratchEd, a dedicated teacher community. Schools were reached by investing separately in educators. — [NSF ScratchEd proposal](https://web.media.mit.edu/~mres/scratch/NSF-ScratchEd-proposal.pdf); [Scratch CACM paper](https://web.media.mit.edu/~mres/papers/Scratch-CACM-final.pdf)

**MIT App Inventor**
- Started at Google (2009) and moved to MIT around 2010 because "no one wanted to cut teachers off" from a tool they were thriving with. — [MIT News, May 2024](https://news.mit.edu/index%2Ephp/2024/power-of-app-inventor-democratizing-possibilities-mobile-applications-0510)
- MIT App Inventor 1 launched in March 2012. By Dec 2013: 1.3M users and 3.2M apps. — [MIT Technology Review, 30 Dec 2013](https://www.technologyreview.com/2013/12/30/174779/since-its-2009-creation-more-than-a-million-people-have-registered-to-use-app/amp/)
- More than 70,000 teachers using it with hundreds of thousands of students (undated figure). In 2019–2022, over a million users a month, about half from schools. — [MIT News, 2024](https://news.mit.edu/index%2Ephp/2024/power-of-app-inventor-democratizing-possibilities-mobile-applications-0510); [App Inventor Impact blog, Feb 2023](https://appinventor.mit.edu/blogs/hal/2023/02/27/Impact)
- Current claim: 25M learners and 120M apps built. Teacher training is offered through partnerships. — [MIT RAISE](https://raise.mit.edu/research-projects/mit-app-inventor)

**Thunkable and Kodular (App Inventor forks)**
- Thunkable's co-founders had worked on App Inventor since 2011. They forked it commercially (closed source), arguing it had outgrown academic resources. — [MIT News, Jan 2019](https://news.mit.edu/index%2Ephp/2019/thunkable-app-inventor-0116); [TechCrunch](https://techcrunch.com/?p=1286600)
- Thunkable claimed a community of more than 4M users in its early days. This is founder-reported. — [TechCrunch](https://techcrunch.com/?p=1286600)
- Kodular is a closed-source App Inventor derivative that grew out of the Thunkable community. Its team says it contributed features and fixes back to App Inventor (47 by their count, self-reported). — [Kodular community: "What is the Kodular story?"](https://community.kodular.io/t/what-is-the-kodular-story/16955); [App Inventor + Kodular Planned Collaboration](https://community.appinventor.mit.edu/t/app-inventor-kodular-planned-collaboration/77114/100)
- Later forum threads ask whether Kodular is still alive and discuss migrating to or merging with App Inventor. Its status is unconfirmed. — [Kodular forum, "Is Kodular alive?"](https://community.kodular.io/t/is-kodular-alive/264461/2)

**Processing / p5.js / The Coding Train**
- p5.js was created by Lauren Lee McCarthy in 2013 (co-initiated with Evelyn Eastmond) as Processing for the web. The aim came from conversations about the lack of diversity in open-source coding. — [p5js.org/about](https://p5js.org/about/); [AIGA oral history of Processing](https://eyeondesign.aiga.org/an-oral-history-of-processing-part-two/)
- The p5.js community statement and contributor conferences were deliberate community-building tools. The project describes itself as built by "an inclusive, nurturing community". — [Making p5.js (Processing Foundation)](https://medium.com/processing-foundation/making-p5-js-fd293ba91a32); [p5js.org/people](https://www.p5js.org/people)
- Dan Shiffman (NYU ITP professor, Processing Foundation board) started The Coding Train in 2015, teaching Processing and p5.js on video. — [The Coding Train about](https://thecodingtrain.com/about); [createCanvas interview](https://medium.com/processing-foundation/createcanvas-interview-with-dan-shiffman-eb22043882e6)

### Inferences
- **For a solo maintainer without MIT backing, the reachable levers are:**
  1. a share-and-remix gallery built into Vi Studio, Scratch-style;
  2. ready-made lesson plans and a teacher landing page;
  3. one charismatic, recurring video teaching series, Coding Train-style, in which Victor teaches Vi.
- **App Inventor's teacher base is reachable.** Thunkable and Kodular grew by serving people who outgrew App Inventor. Vi's pitch to that audience is "the next step after blocks: real text code, real React Native apps".
- **Phone-first creation (Vi Studio on phones) fits App Inventor's mobile audience and many Nigerian learners.** This is an inference, not sourced data.

### Gaps
- **Not researched:** Code.org (Hour of Code), Replit's early community, Swift Playgrounds, and Godot as an education tool.
  - Background knowledge, unverified: Code.org's growth came from the Hour of Code campaign (Dec 2013) with celebrity videos. Replit's early growth came from teachers (Repl.it Classroom) and its own community and jam events.
- No data found on App Inventor teacher workshops in 2010–2012.
- No current user counts for Thunkable or Kodular.

## Q3. Recurring patterns (demo, talk, viral post, benchmarks, docs, browser playground, community spaces, friendly maintainers, a clear "why")

### Takeaway
Across the cases, the repeat drivers are: a seeable demo on day one, one memorable framing, a maintainer who responds very fast in the launch window, small beginner-sized issues, and public credit for contributors. Benchmarks work for performance tools. Friendly errors and "share your project" loops work for beginner tools.

### Cited Findings
- **Demo and building in public from day one:** Excalidraw's first tweet came on day one, showing progress made within hours. — [Vjeux](https://blog.vjeux.com/2020/uncategorized/reflections-on-excalidraw.html)
- **Benchmarks and a launch video:** Bun's 1.0 video claimed roughly 10x gains. — [Pragmatic Engineer](https://blog.pragmaticengineer.com/bun-lessons-from-disrupting/)
- **A talk as a lasting on-ramp:** Svelte's "Rethinking Reactivity" talk. — [Svelte blog](https://svelte.dev/blog/svelte-3-rethinking-reactivity)
- **Friendly errors as a brand:** Elm. — [Compilers as Assistants](https://elm-lang.org/blog/compilers-as-assistants)
- **Persona and memes:** htmx. — [Syntax #734](https://syntax.fm/show/734/htmx-web-apps-with-carson-gross/transcript)
- **Share and remix community:** Scratch. — [NSF ScratchEd proposal](https://web.media.mit.edu/~mres/scratch/NSF-ScratchEd-proposal.pdf)
- **An explicit community statement and inclusion focus:** p5.js. — [Making p5.js](https://medium.com/processing-foundation/making-p5-js-fd293ba91a32)
- **Fast reviews, early commit rights, amplifying contributors:** Excalidraw. — [Vjeux](https://blog.vjeux.com/2020/uncategorized/reflections-on-excalidraw.html)
- **Stability promise at v1 (no breaking changes, no bloat):** Gleam. — [FOSDEM 2024 slides](https://archive.fosdem.org/2024/events/attachments/fosdem-2024-2039-gleam-past-present-future-/slides/22095/gleam_past_present_future_slides_rPz3g1U.pdf)

### Inferences
**Zero-budget checklist for Vi, derived from the cases above:**
1. Make a 30–60 second screen recording: type Vi on a phone in Vi Studio, and the app runs.
2. Write one-line "why" plus one launch post on HN, Reddit and X, timed for the day you can respond to everything within minutes.
3. Make friendly error messages a headline feature, with an Elm-style catalogue of confusing errors gathered from users.
4. Seed the repo with 20–30 small issues labelled "good first issue". Merge fast, credit loudly, and give commit access early.
5. Build a remix and share gallery inside Vi Studio.
6. Run a recurring video series, plus teacher lesson packs aimed at App Inventor and Scratch graduates.
7. Make a public v1 stability promise when ready.

### Gaps
- No quantitative cross-project study was found that ranks these drivers. The patterns come from case narratives.
- The role of in-browser playgrounds was not sourced in this pass. Svelte REPL, Elm's online editor and the Gleam/Go playgrounds are plausible examples, but are unverified here.

## Q4. Counter-examples: hype without retention

### Takeaway
The clearest documented failure mode is promising more than the shipped code delivers (V lang, 2019). It burns trust with exactly the early-adopter crowd (HN, Reddit) whose contributors you need, and the controversy then follows the project for years. Defensive moderation of critics makes it worse.

### Cited Findings
- **V's early claims went ahead of its code:** V was announced in early 2019 with ambitious claims, such as DOOM translated from C to V and very fast compiles, while still closed source. Outsiders could not verify them until it was open-sourced in mid-2019. — [Hackaday, 23 Jul 2019](https://hackaday.com/2019/07/23/the-v-programming-language-vain-or-virtuous); [Packt Hub, "is it too good to be true"](https://hub.packtpub.com/the-v-programming-language-is-now-open-sourced-is-it-too-good-to-be-true)
- **Delays undermined trust:** a GitHub issue complained of "impossible promises" with "coming in X months" delays. — [vlang-io/V issue #35](https://github.com/vlang-io/V/issues/35)
- **Deleting criticism drew accusations of suppression:** the creator deleted critical posts. — [vlang-io/V issue #35](https://github.com/vlang-io/V/issues/35); [HN 20230351](https://news.ycombinator.com/item?id=20230351)
- **Documentation criticism persisted into 2023:** a review said the docs often fail to describe the most important parts of the language. This is one reviewer's opinion. — [V Language Review 2023](https://n-skvortsov-1997.github.io/reviews)
- **Excalidraw's opposite lesson:** buzz fades within days, so a launch without a contributor-ready repo wastes its peak. — [Vjeux](https://blog.vjeux.com/2020/uncategorized/reflections-on-excalidraw.html)
- **Godot's project manager cautioned new users against rushing over** during the 2023 surge. This set expectations rather than over-promising. — [Game World Observer](https://gameworldobserver.com/2024/03/27/godot-doubled-user-base-after-unity-controversy)

### Inferences
- **For Vi:** only demo what works today. Label roadmap items as roadmap (pieces 17–32 are locked, not built). Answer critics in public, without deleting them.
- **Elm is often cited as a project whose growth stalled** over slow, closed-feeling governance and few releases after 0.19 (2018–19). Background knowledge, unverified in this pass. Treat it as a hypothesis for a lesson about communicating release cadence and contributor paths.

### Gaps
- No sourced post-mortems were collected for Elm's slowdown, or for other hype-then-fade tools (e.g. Rome tools to Biome, which is arguably a recovery story; Fresh; Mint).

## Q5. How long from first public post to meaningful adoption?

### Takeaway
The range is extreme. It took days for creators with an existing audience and an instantly visual product (Excalidraw: 1.5k stars in 2 weeks; Bun reportedly 20k stars in the week of v0.1). It took years for languages that grew community-first (Gleam: about 8 years to v1; htmx: a decade via intercooler.js; Godot: years in-house, then a step change in 2023). A solo maintainer without an audience should plan for the multi-year path, while engineering several "launch moments" on the way.

### Cited Findings
- **Excalidraw:** 0 to 1.5k stars and 26 contributors in 14 days (Jan 2020). — [Vjeux](https://blog.vjeux.com/2020/uncategorized/reflections-on-excalidraw.html)
- **Bun:** first tweet around May 2021. v0.1 (2022) reportedly reached 20k stars in week one. About 40k stars by mid-2023, 1.0 in Sep 2023, and +29.3k stars in 2023. — [JS Party #295](https://changelog.com/jsparty/295); [Kleiner Perkins](https://www.kleinerperkins.com/perspectives/celebrating-bun/); [InfoWorld](https://www.infoworld.com/article/3700870/interview-with-jarred-sumner-buns-creator-talks-tech-funding-and-startups.html); [Rising Stars 2023](https://risingstars.js.org/2023/en)
- **Scratch:** public in May 2007, more than 600k downloads by Feb 2009 (about 21 months), and 1.5M registered users by 2013. — [NSF proposal](https://web.media.mit.edu/~mres/scratch/NSF-ScratchEd-proposal.pdf); [MIT News 2013](https://news.mit.edu/2013/scratch-two-released-0514.html)
- **App Inventor:** MIT launch in Mar 2012, 1.3M users by Dec 2013 (about 21 months), with Google-era users carried over. — [MIT Technology Review](https://www.technologyreview.com/2013/12/30/174779/since-its-2009-creation-more-than-a-million-people-have-registered-to-use-app/amp/)
- **Godot:** open-sourced in 2014. Its user base doubled in a month in Sep 2023, growth that normally took about a year. — [Game World Observer](https://gameworldobserver.com/2024/03/27/godot-doubled-user-base-after-unity-controversy)
- **Gleam:** v1 on 4 Mar 2024. Full-time work became possible only through accumulated sponsors. — [Gleam v1](https://gleam.run/news/gleam-version-1/)

### Inferences
- **Realistic Vi milestones:**
  - first outside contributor within weeks of a well-prepared launch, if good-first-issues exist;
  - 1k stars in months to a year without an existing audience;
  - teacher and classroom adoption over 1–3 years.
- **Borrowed audiences are the zero-budget shortcut to the fast curve:** Expo/RN community channels, App Inventor and Kodular forums, Nigerian dev communities, and podcasts.

### Gaps
- Gleam's first commit date (around 2016) and Elm's 2012 thesis release are background knowledge, unverified here.
- No star-history.com time-to-1k data was retrieved for any of the languages (Gleam, Zig, Odin, Vale, Elm). Fetching star-history.com charts for those repos is the recommended next step.
- No source was found on time-to-first-outside-contributor, apart from Excalidraw.
