# Launch and promotion channels for Vi / Vi Studio (research as of 3 Dec 2026)

Scope: zero-budget launch channels for a beginner-friendly declarative language that compiles to React Native/Expo, plus its IDE (Vi Studio), from a solo maintainer. Research was capped at about 20 tool calls. Reddit's own rule pages could not be fetched (reddit.com blocks the fetch tool), and several newsletter submission pages returned 404. Those items are listed under Gaps with the URLs to check by hand.

## 1. Hacker News Show HN: rules, timing, title, first comment, ranking, results

### Takeaway
Show HN suits Vi if people can try it without signing up (the web Studio is ideal). The median Show HN gets 2 points. A front-page run gives about 1.4 GitHub stars per upvote, almost all of it within 48 hours. Post on the weekend, Sunday evening US Eastern time (about Monday 00:00 UTC). Use a plain title with no hype, add an author first comment with the backstory and technical detail, and answer every comment quickly.

### Cited Findings
**Official rules** ([news.ycombinator.com/showhn.html](https://news.ycombinator.com/showhn.html), fetched Dec 2026):
- A Show HN must be something people can run or hold. It must be non-trivial, made by you, ready to try (early work is fine), and you must be around to discuss it.
- Not allowed: blog posts, sign-up pages, newsletters, lists, landing pages, fundraisers, quickly generated one-off projects, work not yet ready for users, and routine feature releases or version updates. A major overhaul may qualify.
- The title must begin with "Show HN". Submit it as a normal story. It appears on /shownew first and moves to /show after it passes a small points threshold.
- Make it easy to try, ideally with no sign-up or email. Do not ask friends to upvote or comment.

**Volume and odds** ([Daniel King, "Show HN by the Numbers", 23 Apr 2026, 188,085 posts](https://danfking.github.io/blog/2026/04/23/show-hn-by-the-numbers/)):
- Median score is 2 and the mean is 13.5. The 90th percentile is 24 and the 99th is 263. A score of 50 puts a post in the top 6%; 250+ puts it in the top 1%.
- Show HN volume was about 10k posts a year in 2012–2019, 15k in 2020 and 28,302 in 2025. That is roughly 200 a day now, against about 30 a decade ago.
- Best 4-hour window (2021 onward) is **Monday 00:00 UTC** (Sunday 7pm US Eastern; about 01:00 Monday in Lagos, WAT): a 10.8% chance of reaching 50+ points. Other strong hours are Sunday 02:00 UTC (9.8%) and Saturday 19:00 UTC (9.2%). The worst is Thursday 06:00 UTC (2.6%). The highest mean scores come Friday 12–15 UTC (18.0) and Sunday 16–19 UTC (17.3).
- About 1.4 stars per HN upvote within 48 hours (r = 0.29 between score and stars). That falls to 0.79 stars per point above 700 points.
- A typical successful project went from 0.4 stars/day before posting to 509 on day 1, about 40 on day 2 and about 9/day on days 3–7. The half-life is about 24 hours, and 92% of the effect is over after 48 hours.
- A second dataset ([Myriade, 157k Show HN posts, via HN reader mirror](https://hn.jakechampion.name/reader/https://www.myriade.ai/blogs/when-is-it-the-best-time-to-post-on-show-hn)) gives Sunday the best breakout rate (11.75%) and 12:00 UTC as the peak hour (12.2%). Both studies favour weekends. They disagree on the exact hour.
- An [arXiv study, Nov 2025 (138 HN-to-repo pairs)](https://arxiv.org/abs/2511.04453) found an average of +121 stars at 24 hours, +189 at 48 hours and +289 at one week after HN exposure. The "Show HN" label gave no measurable edge, which the authors attribute to selection bias. They also name posting time as an underrated factor.

**Title and first comment** ([Markepear, "How to launch a dev tool on Hacker News"](https://www.markepear.dev/blog/dev-tool-hacker-news-launch), undated, about 2024):
- Make the title "crystal clear and explicit". Use "open-source alternative to X" where it fits, because HN favours open-source products. Avoid superlatives; titles that fared badly included "world's most comprehensive…" and a vague "Revolution in CSS…".
- Order for the first comment: introduce yourself → one sentence on what it does → the problem and why it is hard → backstory → solution with technical detail → what's different, with technical detail → invite feedback. Write in your own voice, don't sell, link the repo, and offer a no-sign-up demo or video.
- On comments: reply fast and in depth, find something to agree with, and treat critics as a favour, since you are persuading the readers more than the critic. No booster comments from friends.
- A 2026 guide reports that titles mentioning "open source" did better than average and "free" slightly worse, and that moderators edit ad-like titles ([summary via search of useneedle.net guide](https://useneedle.net/guides/hacker-news-playbook-founders); not fetched directly).

**Examples for languages and dev tools** ([HN /showlang list, fetched Dec 2026](https://news.ycombinator.com/showlang)):
- Flyde, "an open-source visual programming language" (Mar 2024): 298 points and 126 comments. It is the closest analogue to Vi, being visual, beginner-friendly and open source.
- Zyme (Nov 2024): 161 points. Blots (Sep 2025): 55. Aria (Jul 2025): 48. HyTags, "HTML as a Programming Language" (about Feb 2026): 69. Tsonic (about Feb 2026): 62. Xoscript: 59. Many others scored 1–13 (Ü, Kedr, U, Taka, Gojju).
- The Tsonic author said their Show HN barely surfaced, possibly because another post landed minutes earlier, and noted that the "show" tab gets a small share of clicks ([HN thread mirror](https://hn.nuxt.dev/item/46610557)).
- Encore (dev framework, Mar 2022): 182 points and 69 comments, credited to fast replies; the team reports about 1,500 stars from its launches ([encore.dev](https://encore.dev/blog/how-we-got-1500-stars)).
- Wasp, a declarative config language for React and Node and the closest analogue to Vi's pitch (post dated 29 Sep 2022): first HN post 20 points; alpha relaunch 34 points and 3 comments; YC Launch HN 222 points and 79 comments, which brought about 200 stars immediately. ([wasp.sh](https://wasp.sh/blog/2022/09/29/journey-to-1000-gh-stars))
- A 2026 dev.to postmortem of a quiet launch: the Show HN was blocked because the account was flagged, and the launch produced 4 stars ([dev.to/flowskill](https://dev.to/flowskill/what-a-quiet-launch-actually-measured-4abe), from search snippet).
- A 2026 GitHub analysis claims that the median repo age at Show HN fell from 274 days (2024) to 7 days (2026), a sign of many very fresh, often AI-built launches ([showhn-repo-age repo](https://github.com/m0nk111-qwen-agent/showhn-repo-age), from search snippet, not verified).

### Inferences
- A realistic Vi outcome: most likely under 10 points. If it reaches the front page (about 100–300 points), expect roughly 150–400 stars within 48 hours, based on the 1.4 stars-per-point median.
- Suggested title style: "Show HN: Vi – a beginner-friendly language that compiles to React Native apps", optionally adding "(open source, runs in the browser)". Link straight to the web Studio, or to the repo with a demo GIF at the top of the README.
- The HN guidance warns against "quickly generated one-off projects", and the rules exclude landing pages. Link to something usable, not the marketing site alone.
- Use an account with some comment history. A brand-new or flagged account risks the post being killed.
- If the first attempt fails, a later "major overhaul" can qualify again under the rules. Do not repost the same thing.

### Gaps
- HN's ranking formula, flag thresholds and "second-chance pool" (moderators re-surfacing posts) are not officially documented in anything fetched. The [HN FAQ](https://news.ycombinator.com/newsfaq.html) and [guidelines](https://news.ycombinator.com/newsguidelines.html) were not fetched and should be read.
- No verified star counts for the language Show HNs listed above.

## 2. Reddit: rules by subreddit

### Takeaway
Reddit can drive a bigger star gain than HN for a declarative React-adjacent language. Wasp's breakthrough was 263 upvotes on r/javascript and 365 on r/reactjs. Rules vary a lot: r/programming bans "I made this" posts outright, and r/webdev confines them to Showoff Saturday. r/SideProject is built for launches. Exact sidebar rules could not be fetched and must be checked by hand.

### Cited Findings
- **r/programming** forbids project and product promotion ("No Product Promotion/'I Made This' Project Demo Posts"). A technical write-up on what makes a project technically interesting or educational is allowed; a bare GitHub link or feature list is not. Enforcement is strict, and new accounts posting their own content get buried ([willitstay.com/r/programming, 2026](https://willitstay.com/r/programming); [threadotter](https://www.threadotter.com/subreddit-rules/programming)). These are third-party summaries.
- **r/SideProject** exists for promotion: 1 launch post plus 1 per major milestone, links allowed, and you should disclose that you're the maker in the title or first line ([mediafa.st, updated Aug 2026](https://www.mediafa.st/what-subreddits-allow-self-promotion)).
- **r/webdev** allows one "show your work" post per project. It needs technical substance rather than marketing copy, and projects belong in **Showoff Saturday** ([mediafa.st, Aug 2026](https://www.mediafa.st/what-subreddits-allow-self-promotion); [redship.io](https://redship.io/best-subreddits/developers)). Posts read as ads get removed, especially when they carry prominent links ([yomotherboard](https://yomotherboard.com/question/why-was-my-free-front-end-website-removed-from-showoff-saturday/)).
- **r/reactnative** runs a pinned, admin-posted "Show Your Work" thread for sharing projects ([redlib mirror](https://redlib.hackliberty.org/r/reactnative/comments/1lg4hsy/show_your_work_thread/myve1pg/?context=3)). Standalone self-promotion rules could not be confirmed.
- **Wasp's Reddit history** (2020–21): the first post was removed as self-promotion. The big break came from r/javascript (263 upvotes) and r/reactjs (365), which took stars from about 300 to 570. What changed was the messaging: "a simple config language that works alongside React & Node.js", "declarative", "less boilerplate", in place of "a new programming language". Having docs made critics far less harsh ([wasp.sh, Sep 2022](https://wasp.sh/blog/2022/09/29/journey-to-1000-gh-stars)).
- A 2026 GitHub Trending playbook suggests having about 80+ karma before posting in target subs, and leading the 48-hour launch push with Reddit ([dev.to/iris1031](https://dev.to/iris1031/how-to-get-on-github-trending-the-algorithm-the-tactics-and-the-real-data-o5b)).
- General advice: post where your actual users are, not to a general audience, and drop the marketing copy ([search summary of saascity/monkcreatives guides, 2026](https://monkcreatives.com/developer-tools-reddit-hacker-news-community-growth/)).

### Inferences
- Priority for Vi: r/reactnative ("Show Your Work" thread plus a standalone post if allowed), r/expo, r/reactjs and r/javascript (frame it as "declarative layer that compiles to RN/Expo"), r/SideProject, r/webdev (Saturday only), and r/ProgrammingLanguages (a design-focused write-up). On r/programming, post only a technical article such as "How Vi compiles to React Native", not the repo link.
- Space posts over several days, write each one natively for its sub, and disclose authorship.

### Gaps
- Could not fetch the official rules for r/ProgrammingLanguages, r/learnprogramming, r/opensource, r/javascript, r/expo, r/coolgithubprojects, r/Nigeria or r/naija (reddit.com is blocked for the fetch tool). Check each sidebar by hand at reddit.com/r/<sub>/about/rules.
- Unverified details to check: r/ProgrammingLanguages is believed to welcome language-design posts from authors; r/learnprogramming is believed to restrict promotion; r/coolgithubprojects is believed to be link-only for GitHub repos; Reddit's old "9:1" guideline is cited by aggregators but is no longer in Reddit's official policy wording. None of these are confirmed here.

## 3. Product Hunt in 2026

### Takeaway
Product Hunt works for open-source dev tools mainly when you already have an audience. Developer Tools is a large and growing category, but a cold launch by an unknown solo maker usually produces little. Wasp found the same-day HN launch sent more than three times as much traffic as PH.

### Cited Findings
- [btrgrowth, updated 9 Oct 2026](https://btrgrowth.com/blog/what-a-product-hunt-launch-is-worth-in-2026):
  - PH features launches that are new, usable and clearly explained; closed betas, blog posts and lists fit poorly.
  - A launch page can be promoted for two weeks. Relaunching within six months triggers a "major update" check.
  - Ranking uses upvotes, comments, time since submission and factors PH doesn't publish.
  - Founder results: Dub.co (open source) reached #1 Day, Week and Month with 1,085 upvotes and 663 signups, but it already had 25k email subscribers and 15k stars. Wasp Open SaaS placed #7 with about 400 upvotes, and the same-day HN launch sent more than three times as many visitors to the repo. A niche app placed #16 and got 20 downloads.
- PH's Q2 2026 report says the Developer Tools category grew 136% year on year, with 633 launches that quarter ([Product Hunt forum](https://www.producthunt.com/p/general/product-hunt-s-state-of-tech-discovery-q2-2026), from search snippet).
- Open-source tools still win days in 2026; for example beacon.sh was #1 on 2 Nov 2026 ([PH leaderboard](https://www.producthunt.com/leaderboard/daily/2026/11/2)). [fmerian/awesome-product-hunt](https://github.com/fmerian/awesome-product-hunt) lists dev tools launched on PH, which helps when studying copy.
- Wasp's 2020 PH launch was #1 Product of the Day after about a week of preparation, and also earned a spot in PH's daily newsletter ([wasp.sh, 2022](https://wasp.sh/blog/2022/09/29/journey-to-1000-gh-stars)).

### Inferences
- For Vi, Product Hunt is secondary. Do it after an initial base exists (a few hundred stars, a Discord, an email list). Reuse the demo video and first comment. The beginner, mobile-app angle may suit PH's broader audience better than pure dev tools do.

### Gaps
- Current launch-time mechanics (12:01am PT day start, scheduling, and whether featuring is curated or algorithmic in late 2026) were not confirmed from a primary PH page.

## 4. GitHub Trending

### Takeaway
GitHub has never published the Trending algorithm. The best-supported reading is that it ranks recent, time-weighted activity (mainly stars) relative to a repo's own baseline, with per-language filters that are easier to enter. Concentrate all launch channels into one 24–48 hour window so stars arrive together.

### Cited Findings
- The official 2013 launch post describes Trending as built from stars, forks, commits, follows and page views, weighted by recency ([GitHub blog, 13 Aug 2013](https://github.blog/2013-08-13-explore-what-is-trending-on-github); [TechCrunch](https://techcrunch.com/2013/08/13/github-adds-trending-page-to-filter-by-project-programming-languages-and-developers)).
- Estimated thresholds (the author's own estimates, 2026): 80–150 stars/day for daily All Languages; 30–60/day for a language filter; JavaScript 60–120/day; TypeScript 40–80/day. Daily Trending resets at midnight UTC and weekly on Mondays. Each Trending appearance raised AFFiNE's baseline by about 10–20 stars/day ([dev.to/iris1031, 2026](https://dev.to/iris1031/how-to-get-on-github-trending-the-algorithm-the-tactics-and-the-real-data-o5b)). That post recommends launching Tuesday–Thursday, 9am–12pm Pacific. This conflicts with the HN data, which favours weekends.
- Inferred formula: stars in the last 24 hours compared with the prior 7-day baseline ([search summary of dev.to sources](https://dev.to/yvonnickfrin/i-wonder-how-github-s-trending-algorithm-works-any-clue-3ebf)), labelled as inference.
- AFFiNE reached Trending 28 times through repeated coordinated pushes ([gingiris, 1 May 2026](https://gingiris.github.io/growth-tools/blog/2026/05/01/affine-github-trending-playbook/)). The same post's claims about star-buying penalties have no official source.

### Inferences
- Vi's repo language is the deciding factor. If GitHub labels it TypeScript or JavaScript, about 40–80 stars in a day may chart under that filter. Check `.gitattributes` and linguist settings so the repo shows as the intended language.
- An HN front page (about 500 stars on day 1) would very likely put Vi on daily All Languages Trending, which brings extra visibility.

### Gaps
- No official GitHub documentation of the algorithm since 2013. All thresholds are estimates.

## 5. Newsletters, awesome lists, directories

### Takeaway
Newsletters and awesome lists are slow but lasting channels. awesome-react-native has explicit inclusion criteria: active, works with current RN, real adoption or exceptional novelty, and one entry per pull request. Newsletter submission pages could not be verified in this pass.

### Cited Findings
- **awesome-react-native** ([CONTRIBUTING.md](https://raw.githubusercontent.com/jondot/awesome-react-native/master/CONTRIBUTING.md), fetched Dec 2026): no minimum star count. The project must be actively maintained (a release or meaningful commit within about 12 months) and work with current React Native (New Architecture support is a plus). It needs "real adoption or must be exceptionally novel". Format is `[NAME](LINK) - Description.` with one suggestion per PR.
- **This Week In React** (Sébastien Lorber, on Substack, covers React and React Native) had about 44k subscribers ([substack.thisweekinreact.com](https://substack.thisweekinreact.com/)). The submission method was not found.
- **JavaScript Weekly** goes out every Friday ([jscrambler, 2025](https://jscrambler.com/blog/12-useful-javascript-newsletters/)).
- One 2026 launch guide suggests pitching Console.dev a few days before launch, and checking each list's rules, since some require a minimum project age or open-source-only status ([search summary](https://saascity.io/where-to-promote-open-source-projects); page returned 403).
- The AFFiNE-style playbook says to pitch newsletters after a Trending placement, to lengthen the tail of attention ([dev.to/iris1031](https://dev.to/iris1031/how-to-get-on-github-trending-the-algorithm-the-tactics-and-the-real-data-o5b)).

### Inferences
- "Exceptionally novel" is Vi's route into awesome-react-native, since it has little adoption yet. Submit after launch traction, ideally under a Tooling or Development section.

### Gaps (verify by hand)
- Submission pages to check: This Week In React (thisweekinreact.com; believed to accept tips by email or a form), React Native Newsletter, JavaScript Weekly and React Status (Cooperpress; cooperpress.com/faq returned 404, so try the "submit a link" links on javascriptweekly.com), Console.dev (console.dev/faq returned 404; Console is believed to review dev tools and exclude beta or closed products), TLDR, Changelog News (changelog.com/news, which takes submissions), Hacker Newsletter (curated from HN, so no submissions), and daily.dev (users can submit links or squads).
- awesome-expo and awesome-programming-languages criteria were not fetched.
- AlternativeTo, LibHunt, OpenSourceAlternative.to and similar directories: no 2026 data gathered.

## 6. dev.to, Hashnode, Medium, daily.dev; X, Bluesky, LinkedIn, Mastodon; YouTube, Shorts, TikTok; Discord and Slack; Nigerian communities

### Takeaway
This pass found no high-quality, sourced 2025–2026 data on these channels. Only general guidance surfaced: coordinate a 48-hour cross-post across HN, Reddit, dev.to, X and LinkedIn, and use short demo clips.

### Cited Findings
- A 2026 dev.to guide recommends building the core and the README, setting up community channels, then running a coordinated launch across HN, Reddit, dev.to, X and LinkedIn within about 48 hours ([dev.to/alexcloudstar, 2026](https://dev.to/alexcloudstar/open-source-as-a-growth-engine-how-developers-are-using-github-to-build-profitable-businesses-in-2k82)).
- The Vyxal language author argues that community building must start before launch, not after ([gist](https://gist.github.com/lyxal/64b2ed82a273e530379d979d2e6ed3bd)).
- The DEV Community has an active #reactnative tag ([dev.to/t/reactnative](https://dev.to/t/reactnative)).
- Wasp's experience: product messaging and docs mattered more than channel choice; it interviewed 25 developers before building ([wasp.sh, 2022](https://wasp.sh/blog/2022/09/29/journey-to-1000-gh-stars)).

### Inferences
- For Vi, the strongest short-form hook is visual: "write 10 lines → real app on your phone in 30 seconds". Record it vertically (a phone screen next to the code) and reuse the same clip on X, Bluesky, LinkedIn, Shorts, TikTok and Reels, and in the README GIF and the HN and PH demo.
- Expo and React Native creators (notJust.dev, Simon Grimm/Galaxies.dev) and the Expo Discord are natural targets for outreach once Vi exports a clean Expo project. No source verified their submission or contact policies.

### Gaps
- Not researched with sources: dev.to and Hashnode tag reach, Medium's 2026 distribution, daily.dev submission (squads), X/Bluesky/Mastodon/LinkedIn engagement data for dev demos, YouTube/TikTok short-demo benchmarks, how to pitch coding YouTubers, Reactiflux and Expo Discord self-promo channel rules, and Nigerian tech communities (r/Nigeria, r/naija, Nigerian dev Twitter, DevCareer, She Code Africa, GDG/Google Developer Groups Nigeria). A follow-up pass is needed for these.

## Cross-channel launch sequence (inferred from the findings above)
- **Before launch** (weeks): docs, a README with a hero GIF, a no-sign-up web Studio link, karma and history on Reddit and HN, a small Discord. Reframe the pitch around "declarative, compiles to React Native/Expo, real phone apps" rather than "a new programming language" (Wasp lesson).
- **Launch window** (48 hours): Show HN on Sunday evening US Eastern (about 01:00 Monday Lagos time). Reddit posts in the RN, Expo and JS subs and r/SideProject in the same window. On social, post the demo clip. Aim for stars bunched within one UTC day so the repo enters the language-filtered Trending list.
- **After launch** (weeks 1–4): newsletters and awesome-list PRs, citing traction, then Product Hunt once there is an audience, then a technical deep-dive article for r/programming, r/ProgrammingLanguages and dev.to.
- **Expected results**, by the median data: most single posts get little. One front-page HN run gives about 150–500 stars over 48 hours and then decays within days. Sustained growth comes from repeated launches of "major updates" (Wasp relaunched about every three months).
