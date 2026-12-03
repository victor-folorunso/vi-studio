# Metrics, Realistic Benchmarks and Promotion Pitfalls for a New Open-Source Dev Tool (Vi / vi-studio)

Research date: 2026-12-03. Context: solo maintainer, no budget, repo victor-folorunso/vi-studio, desktop installer on GitHub Releases, web IDE on GitHub Pages.

## Stars vs real usage: what stars mean, and better signals

### Takeaway
Stars are a weak, gameable signal (millions of suspected fake stars, and a 2026 field experiment found bought stars had no measurable effect on downloads), but they still drive early discovery through HN/Trending. Track adoption signals instead: release asset downloads, web IDE visits and returning visitors, projects created/compiled, and issues/PRs/Discussions from people other than the maintainer.

### Cited Findings
- StarScout (He, Yang et al., CMU/Socket/NC State), arXiv 2412.13459. v1 (Dec 2024) was titled "4.5 Million (Suspected) Fake Stars"; v2 (6 Sep 2025) is "Six Million (Suspected) Fake Stars", covering GitHub event data Jul 2019 to Dec 2024; accepted to ICSE 2026. — [arXiv v2](https://arxiv.org/html/2412.13459v2); [CMU news 2025](https://www.cs.cmu.edu/news/2025/fake-github-stars)
- v2 numbers: ~6.0M suspected fake stars across 26,254 repos before postprocessing; after postprocessing 18,617 repos with fake-star campaigns, 301k accounts, 3.81M fake stars. Fake stars were at most ~1% of all stars in any month, but the share of popular repos with campaigns peaked at 16.66% (3,499 repos) in July 2024. v1 reported a hundredfold rise in 2024. — [arXiv v2](https://arxiv.org/html/2412.13459v2); [heise](https://heise.de/-10223665)
- Most fake stars promote short-lived malware repos disguised as pirated software, game cheats or crypto bots. 90.42% of campaign repos had been deleted by Jan 2025 (vs 5.03% baseline); 57.07% of campaign accounts deleted (vs 3.54%). — [arXiv v2](https://arxiv.org/html/2412.13459v2)
- Effect of fake stars: small short-term bump (~0.07% more real stars next month per 1% fake stars) but from about two months on, accumulated fake stars are associated with fewer real stars (~0.04% decrease per 1%). Authors stress association, not causation. Real stars strongly predict future real stars. — [arXiv v2](https://arxiv.org/html/2412.13459v2)
- Authors' recommendations: don't use star counts alone for high-stakes decisions, don't buy stars; platforms should weight stars by starrer reputation or favor real-adoption signals. — [arXiv v2](https://arxiv.org/html/2412.13459v2)
- "Social Proof is in the Pudding" (Shen & Sood, arXiv 2603.07919, 9 Mar 2026): field experiment buying stars for a random set of new Python packages' repos found no discernible impact on downloads, forks, PRs, or issues; a second experiment inflating downloads also had no detectable effect. — [arXiv 2603.07919](https://arxiv.org/abs/2603.07919)
- Hacker News exposure is associated with significant increases in stars, forks and contributors (1,814 repos tracked after HN posts, 2,195 stories over two years). — [Meakpaiboonwattana et al., arXiv 2506.12643, Jun 2025](https://arxiv.org/abs/2506.12643)
- PostHog credits a good HN launch with getting onto GitHub Trending, which in turn brought more users (stars drive a discovery loop). — [PostHog blog](https://posthog.com/blog/after-the-hn-launch)
- Release downloads: every release asset in the REST API has a `download_count`; there is no release-level total (sum assets yourself); counts are point-in-time snapshots, so history must be recorded yourself. — [GitHub Docs, release assets](https://docs.github.com/en/enterprise-server@3.19/rest/releases/assets); [flaviocopes guide](https://flaviocopes.com/apps/tutorials/github-release-download-count/); [counted npm](https://www.npmjs.com/package/counted)
- GitHub changelog 30 Jun 2026: users with write access can now see per-asset download counts directly in the Releases UI (previously API-only). — [GitHub changelog 2026-06-30](https://github.blog/changelog/2026-06-30-releases-sidebar-navigation-and-per-asset-download-counts)

### Inferences
- Recommended Vi metric stack (my synthesis): (1) North-star = weekly active creators: people who compile/run at least one Vi program (web IDE: count "compile" events via cookieless analytics custom events; desktop: only via opt-in telemetry). (2) Installer downloads per release (sum `download_count` per asset; snapshot daily). (3) Web IDE unique visitors and returning visitors, plus referrers. (4) Outside contributors: count distinct non-maintainer authors of issues, PRs, Discussions per month; time-to-first-response on them. (5) Stars and star velocity as a discovery metric only.
- Download counts overstate users (bots, re-downloads, CI); visits overstate engagement. Ratio checks (downloads vs. compile events) are more honest than any single number.
- Because a fake-star-free small repo is normal, a slow honest star curve is not a failure signal.

### Gaps
- No published study gives a standard "stars-to-active-users" conversion ratio for dev tools.
- The 2026 stars experiment abstract does not give sample sizes or star quantities; not verified from full text.

## GitHub Insights/Traffic: what it shows and how to archive it

### Takeaway
GitHub's Traffic page and API show only the last 14 days (views, unique visitors, clones, top referrers, popular content), visible to people with push access; anything not archived within 14 days is lost, so set up a scheduled GitHub Action on day one.

### Cited Findings
- Traffic page shows full clones, visitors for the past 14 days, referring sites and popular content; only people with push access can view it. Visitor and clone data update hourly; referrers and popular content daily; times are UTC. Referring sites exclude search engines and GitHub itself. — [GitHub Docs: Viewing traffic](https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-traffic-to-a-repository)
- REST traffic endpoints (clones, views, referrers, popular paths) cover the last 14 days. — [GitHub REST: traffic](https://docs.github.com/en/rest/metrics/traffic)
- Archiving tools: github-repo-stats (daily scheduled Action that commits snapshots to a dedicated git branch, built to overcome the 14-day limit; needs a token with traffic read access stored as a secret); groda/github-traffic-archiver (daily clones/views into a storage repo); github-traffic-monitor (PyPI CLI to CSV). — [jinzhu/github-repo-stats](https://github.com/jinzhu/github-repo-stats); [YosemiteCrew/stats](https://github.com/YosemiteCrew/stats); [github-traffic-archiver](https://awesome.ecosyste.ms/projects/github.com%2Fgroda%2Fgithub-traffic-archiver); [github-traffic-monitor](https://pypi.org/project/github-traffic-monitor/)
- Missed days cannot be recovered; fine-grained tokens reportedly need Administration: read permission. — [TechBloat guide](https://www.techbloat.com/how-long-does-github-keep-traffic-data-build-a-14-day-archive.html) (secondary source)

### Inferences
- Simplest zero-cost setup for Vi: one workflow on a daily cron that (a) saves traffic views/clones/referrers JSON and (b) saves release asset download counts, committing both to a `stats` branch. This gives permanent history of the two most important free signals.
- Referrers are the best free attribution data for launches (shows whether HN, Reddit, dev.to etc. actually sent visitors).

### Gaps
- Did not verify current maintenance status of each archiver Action.
- GitHub Pages sites have no built-in traffic stats; separate analytics needed (next section).

## Privacy-respecting, free analytics for the GitHub Pages web IDE

### Takeaway
GoatCounter (free hosted for reasonable non-huge use, no cookies, open source) and Cloudflare Web Analytics (free, cookieless, works on GitHub Pages via JS beacon) are the strongest free options; Umami Cloud has a free Hobby tier (100K events/month, 1 site, 6-month retention). Plausible has no permanent free hosted tier. Cookieless tools generally avoid the need for a cookie banner.

### Cited Findings
- GoatCounter: free hosted for "reasonable public usage" (personal sites, small/medium business; not millions of pageviews/day); self-host recommended for heavy use; donation-supported; no unique identifiers, unique visits counted without cookies or persistent personal data; says it "doesn't need a GDPR notice"; full data export. Open source. — [goatcounter.com](https://www.goatcounter.com/); [GitHub arp242/goatcounter](https://www.github.com/arp242/goatcounter)
- A developer chose GoatCounter for a github.io site because Cloudflare DNS proxying is not possible on github.io subdomains. — [DEV, Why I chose GoatCounter](https://dev.to/iam_pbk/why-i-chose-goatcounter-for-my-github-pages-site-7k8)
- Cloudflare Web Analytics: marketed as free, privacy-first; no client-side state (cookies or localStorage). For non-proxied sites (e.g., GitHub Pages) you paste a JS beacon snippet before `</body>`. Limited to basic metrics (no goals/funnels per a review). Not open source. — [Cloudflare Web Analytics](https://www.cloudflare.com/en-in/web-analytics/); [Cloudflare docs: get started](https://developers.cloudflare.com/web-analytics/get-started/)
- Umami Cloud pricing (fetched 2026-12-03): Hobby $0/month, 100K events/month, 1 website, 6-month retention; Pro $20/month, 1M events, up to 20 sites, 2-year retention. Umami is also self-hostable open source. — [umami.is/pricing](https://umami.is/pricing)
- Plausible: no permanent free hosted tier (30-day trial; paid from ~$9/month); self-hosted Community Edition exists. — [comparetiers Plausible vs Umami](https://comparetiers.com/compare/plausible-vs-umami) (secondary; verify at plausible.io/pricing)
- Counter.dev: open source (AGPL-3), hosted version described as free ("start paying whenever you want"); single secondary source. — [DEV 2026 GA alternatives](https://dev.to/vikasprogrammer/6-best-google-analytics-alternatives-in-2026-i-checked-every-price-2i5m)
- Google Analytics 4 typically requires a cookie consent banner in most jurisdictions. — [awesome-privacy-friendly-web-analytics](https://www.github.com/spekulatius/awesome-privacy-friendly-web-analytics) / search summary (secondary)
- Curated list of privacy-friendly analytics. — [spekulatius/awesome-privacy-friendly-web-analytics](https://www.github.com/spekulatius/awesome-privacy-friendly-web-analytics)

### Inferences
- For Vi: GoatCounter is the best default (free, open source, cookieless, supports custom events so "compile clicked" / "project created" can be counted as events without identifying users). Umami Hobby is a good alternative if richer event dashboards are wanted and volume stays under 100K events/month. Cloudflare is fine for pageviews but weak for product events.
- Publish a short privacy note on the site saying what is counted; this matches the audience's expectations and costs nothing.
- Do not add GA4 to a dev-tool site: banner friction plus reputational cost with a privacy-sensitive audience.

### Gaps
- Simple Analytics free-tier terms not verified.
- Cloudflare Web Analytics site limits and retention not confirmed from the docs page fetched.
- Legal advice on whether cookieless counting needs any notice in specific jurisdictions (e.g., ePrivacy) not researched; vendor self-claims only.

## Opt-in telemetry for the desktop IDE: norms and backlash cases

### Takeaway
Developer audiences strongly reject on-by-default telemetry in toolchains (Go 2023 reversal, Audacity 2021 fork). The accepted pattern is opt-in, minimal, documented, locally inspectable, and easy to turn off.

### Cited Findings
- Go: In Feb 2023 Russ Cox proposed opt-out telemetry for the Go toolchain, arguing opt-in would yield too few participants; hundreds of objecting replies followed. About a month later he proposed opt-in, accepted in spring 2023 (sources differ: Apr 12 vs. May 17, 2023). Cox: opt-in "will not be as complete as the opt-out system, but it should be good enough." — [The Register, 10 Feb 2023](https://www.theregister.com/2023/02/10/googles_go_programming_language_telemetry_debate/); [The Register, 17 May 2023](https://www.theregister.com/2023/05/17/googles_go_data_collection/); [golang/go#58894](https://golang.org/issue/58894); [Cox, telemetry-opt-in](https://research.swtch.com/telemetry-opt-in.pdf)
- Go 1.23 (blog 3 Sep 2024) shipped opt-in telemetry: data stored locally by default, upload requires an explicit `go telemetry on`, and a limited subset is published weekly at telemetry.go.dev. — [Go blog: Telemetry in Go 1.23 and beyond](https://go.googlesource.com/website/+/33b532a2f57ccceaeaf826d86ca10b069ce5cd9e/_content/blog/gotelemetry.md)
- Audacity (2021): after Muse Group acquired Audacity (May 2021), a plan to add telemetry triggered backlash and was dropped; a July 2021 desktop privacy policy (data sharing with "potential buyers", etc.) triggered more backlash and led to forks such as Tenacity; Muse later published a revised policy and an apology. — [LWN](https://lwn.net/Articles/862073); [ghacks, 23 Jul 2021](https://www.ghacks.net/2021/07/23/audacity-publishes-updated-privacy-policy-and-an-apology/); [Hackaday, 13 Jul 2021](https://hackaday.com/2021/07/13/muse-group-continues-tone-deaf-handling-of-audacity); [Slashdot, May 2021](https://yro.slashdot.org/story/21/05/17/191201/amid-public-pressure-audacity-says-it-will-not-collect-telemetry-data-from-users)
- VS Code: `telemetry.telemetryLevel` with levels all / error / crash / off; "Developer: Show Telemetry" shows events as sent and logs to a local telemetry.log; `code --telemetry` dumps all possible events. Extension telemetry is separately controlled. — [VS Code docs: telemetry](https://code.visualstudio.com/docs/configure/telemetry)

### Inferences
- Acceptable pattern for Vi Studio desktop: (1) off by default, single clear first-run prompt with "No" as an equal choice; (2) collect only counts (app version, OS, compile success/fail, crash signatures), never source code, file paths or project names; (3) a "Show what's sent" view/log like VS Code; (4) public doc listing every event; (5) a setting to turn it off any time; (6) prefer publishing aggregated results (Go-style) to build trust. Crash reporting can be offered separately with the same opt-in.
- Without telemetry, proxies are installer download counts, web IDE events, and a voluntary "I built X with Vi" showcase thread.

### Gaps
- No quantitative data found on typical opt-in rates for dev-tool telemetry.
- VS Code's default level (on by default) is not stated on the page fetched.

## Realistic expectations: stars, users, contributors

### Takeaway
Most repos get zero stars and most Show HN posts get ~2 points; a successful HN post (top ~1%) typically produces a few hundred stars, ~92% of them within 48 hours, then the curve goes flat. Plan for a slow, compounding curve driven by repeated releases and content, not a single launch.

### Cited Findings
- Of ~17M GitHub repos (2007–2014), ~80% had no stars and 99% had 13 or fewer; distribution follows a power law. — [On GitHub's Programming Languages, arXiv 1603.00431](https://arxiv.org/pdf/1603.00431)
- A 2026 paper reports only 10.32M of ~125M GitHub repos have ever received a star (implying ~92% never starred). — [Vibe Coding Kills Open Source, arXiv 2601.15494](https://arxiv.org/pdf/2601.15494) (figure as summarized by search; not verified in full text)
- Show HN by the Numbers (Daniel King, 23 Apr 2026; 188,085 Show HN posts 2012–Apr 2026): median score 2, mean 13.5, 90th percentile 24, 99th percentile 263; 50 points = top 6%, 250 = top 1%. ~200 Show HN posts/day now vs ~30 a decade ago; 28,302 in 2025. — [danfking.github.io](https://danfking.github.io/blog/2026/04/23/show-hn-by-the-numbers/)
- Same analysis: ~1.4 GitHub stars per HN upvote within 48h (sublinear: 1.77/pt at 258–350 points, 0.79/pt at 700+). For successful posts (258+ points): median 509 stars on day 1, ~40/day day 2, ~9/day days 3–7, ~0 days 8–30; ~92% of star impact within 48h. Comments barely predict stars (r=0.10). Best slots for reaching 50+ points: Monday 00:00 UTC (10.8%), Sunday 02:00 UTC, Saturday 19:00 UTC; worst Thursday 06:00 UTC (2.6%). Sample of star histories is biased to top posts. — [danfking.github.io](https://danfking.github.io/blog/2026/04/23/show-hn-by-the-numbers/)
- Launch-Day Diffusion (Kraishan, arXiv 2511.04453, Nov 2025; 138 AI-tool repo launches 2024–2025): mean gains 121 stars at 24h, 189 at 48h, 289 at 1 week (medians "much lower", unreported); mean baseline 1,247 stars; Show HN tag had no significant advantage after controls (−119 stars at 48h, p=0.39); 12–17 UTC window best. — [arXiv 2511.04453](https://arxiv.org/html/2511.04453v1)
- Anecdotes: EmbedPDF reported 500+ stars in 24h after topping HN; AFFiNE reported 6,000 stars in first week and 10,000 in 43 days (company with team; self-reported); Encore wrote up reaching 1,500 stars. — [DEV EmbedPDF](https://dev.to/bobsingor/how-i-got-500-stars-in-24-hours-on-my-first-public-github-repo-1afg); [AFFiNE case study](https://dev.to/iris1031/how-to-get-more-github-stars-the-definitive-guide-33k-stars-case-study-2kjo); [Encore](https://encore.dev/blog/how-we-got-1500-stars)
- HN traffic pattern: large 24h spike, gentle decline, long tail. — [Indie Hackers postmortem](https://www.indiehackers.com/post/front-page-of-hn-the-full-postmortem-traffic-lessons-surprises-cbe9e0a7f6)
- Formal mentoring of newcomers is uncommon in OSS because experts are busy; good-first-issue labeling and first-issue characteristics affect newcomer retention. — [Tan et al., arXiv 2302.05058](https://ar5iv.labs.arxiv.org/html/2302.05058); [Hao et al., arXiv 2603.27136](https://arxiv.org/pdf/2603.27136); [Dey et al., arXiv 2407.04159](https://arxiv.org/pdf/2407.04159)

### Inferences
- Rough planning ranges for Vi (inference, not sourced benchmarks): before any launch, 0–50 stars from personal network; a modest Show HN (10–50 points) might yield ~15–70 stars at ~1.4 stars/point; a top-1% Show HN might yield ~300–600 stars in 48h. Expect the median outcome (a few points, few stars), and plan multiple shots (Show HN, r/reactnative/r/expo-adjacent communities that allow it, dev.to tutorials, release notes) spaced months apart.
- A beginner-focused language's audience (learners) stars less and contributes less code than experienced devs; expect issues/questions to outnumber PRs, and first outside code PR likely only after hundreds of stars. Treat outside bug reports and Discussions posts as the early "contributor" metric.
- Launch at a stable moment: the 48-hour window means a broken installer during launch wastes the one big spike.

### Gaps
- No reliable study found on visitor-to-star conversion rates or median time to first outside contributor for new repos; this is a genuine data gap.
- Benchmarks for beginner-oriented languages specifically were not found.

## Mistakes and anti-patterns (with real examples)

### Takeaway
The backfiring moves are: buying stars or joining star-for-star rings (policy violation, associated with worse long-term growth, no proven benefit), spamming communities or cross-posting identical text, astroturfing, launching before install/quick-start works, overpromising, and ignoring issues. Vi also has a real naming-collision problem with the vi editor that needs a deliberate search-term strategy.

### Cited Findings
- GitHub Acceptable Use Policies, "Spam and Inauthentic Activity": prohibit rank abuse (e.g., automated starring or following), activity incentivized by rewards, and coordinated inauthentic activity; GitHub may remove violating content. Star-for-star exchanges fall under reward-incentivized/coordinated inauthentic engagement (my reading). — [GitHub AUP](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies); [Disrupting the experience of other users](https://docs.github.com/en/site-policy/acceptable-use-policies/github-disrupting-the-experience-of-other-users)
- Fake-star campaigns: 90% of campaign repos and 57% of campaign accounts deleted; long-term association with fewer real stars; Socket flags dependencies with fake-star histories. — [arXiv 2412.13459v2](https://arxiv.org/html/2412.13459v2)
- Bought stars produced no detectable downloads or activity in a randomized field experiment. — [arXiv 2603.07919](https://arxiv.org/abs/2603.07919)
- Reddit: widely cited 9:1 / 90-10 guideline (≤10% self-promotional activity); subreddit rules are stricter than sitewide; r/programming described as very low/zero tolerance for self-promo; duplicate content gets flagged as spam; promotion-only account histories get banned. Sources are third-party guides, not Reddit's own wiki. — [gleam.io 90/10](https://gleam.io/faq/marketing-and-growth-strategies/promotion/reddit-90-10-rule-explained); [redship 2026 guide](https://redship.io/blog/reddit-self-promotion-rules-2026); [Indie Hackers: 4 accounts banned](https://www.indiehackers.com/post/i-got-4-reddit-accounts-banned-before-i-figured-this-out-c223ec73d6)
- Hacktoberfest 2020: maintainers flooded with low-quality PRs; by 1 Oct at least 4% of participant PRs were marked invalid/spam; 9,598 PRs labeled spam/invalid in the recap; DigitalOcean made participation opt-in (topic `hacktoberfest`, PRs must be merged/approved/labeled `hacktoberfest-accepted`). — [The Register, 1 Oct 2020](https://www.theregister.com/2020/10/01/digitalocean_hacktoberfest_pull_request_spam/); [DigitalOcean recap 2020](https://www.digitalocean.com/blog/hacktoberfest-recap2020); [InfoQ](https://www.infoq.com/news/2020/10/hacked-off-hacktoberfest); [Drew DeVault "Spamtoberfest"](https://drewdevault.com/blog/Spamtoberfest/)
- Show HN failure mode: no comments often reflects lack of visibility, not lack of interest (so don't over-read one flop; don't repost spammily either). — [Onlook: launching on HN](https://onlook.substack.com/p/launching-on-hacker-news)
- Naming collisions: V lang's creator says the name "is not very searchable (like Go)" and asks users to use "vlang"; Go users rely on "golang"; Self users search "self language" in quotes; Perl was renamed from Pearl due to an existing language; V itself was renamed from Volt to avoid a product clash. — [DEV: How languages got their names](https://dev.to/scottydocs/how-programming-languages-got-their-names-207e); [DEV: hardest coding terms to search](https://dev.to/ben/what-are-the-hardest-coding-terms-to-search-for-2n9n); [Slashdot: one-letter languages](https://developers.slashdot.org/story/14/11/25/0041232/attack-of-the-one-letter-programming-languages)
- Telemetry/privacy missteps cause forks and reputational damage (Audacity -> Tenacity, 2021). — [LWN](https://lwn.net/Articles/862073)

### Inferences
- Vi naming mitigations (inference): pick and use one consistent searchable handle everywhere ("vi-lang"/"vilang" or "Vi Studio"), use it as repo topic, file extension docs, package names, hashtag, page titles and `<title>`/meta description on the GitHub Pages site (e.g., "Vi Studio – beginner language for React Native/Expo"); always pair "Vi" with "React Native"/"Expo" in titles; register the GitHub topic `vi-lang`; avoid bare "vi" in launch titles because HN/Reddit readers will assume the text editor. Consider whether the language file extension or CLI name collides with the `vi` command on Linux/macOS (a CLI named `vi` would shadow the editor; a real install-time hazard).
- Launch readiness checklist implied by the evidence: one-click install that works on a clean Windows machine, web IDE that runs a sample in under a minute, a quick start in the README above the fold, a GIF/screenshot, a clear LICENSE file, a "status: alpha" note rather than a grand roadmap.
- Cross-posting identical text is the most common way solo devs get flagged; write per-community posts and only where self-promo is allowed (e.g., Show HN, dev.to, project-showcase threads).
- Do not tag the repo `hacktoberfest` unless prepared to triage; if used, label curated good-first-issues.

### Gaps
- No specific published postmortem found of a project penalized by GitHub for star-for-star rings (policy coverage only).
- Overpromising-roadmap and "launched with broken install" failures are well known anecdotally but I did not locate a citable, specific postmortem in this pass.
- No data on how much the vi-editor collision would actually depress search traffic; mitigation is based on precedents (Go, V, Self).

## Maintainer sustainability

### Takeaway
About 60% of maintainers are unpaid and roughly 60% have quit or considered quitting; most unpaid hobbyists work 10 hours/week or less. A solo maintainer should cap open-source hours, use templates and labels to limit triage cost, and say no to scope creep explicitly.

### Cited Findings
- Tidelift 2023 report: almost 60% of maintainers have quit or considered quitting; many near burnout; burnout cited among reasons. — [Tidelift blog finding 5](https://blog.tidelift.com/finding-5-more-than-half-of-maintainers-have-quit-or-considered-quitting-and-heres-why); [DEV Tidelift](https://dev.to/tidelift/maintainer-burnout-is-real-almost-60-of-maintainers-have-quit-or-considered-quitting-maintaining-one-of-their-projects-51ma)
- Tidelift 2024 report: 60% of maintainers unpaid; 437 respondents; 78% of unpaid hobbyist maintainers work ≤10 hours/week; 82% of professional maintainers work >20 hours/week; "the more maintainers get paid, the more they work on open source." — [Tidelift blog 2024](https://blog.tidelift.com/the-more-maintainers-get-paid-the-more-they-work-on-open-source); [The Register, 16 Feb 2025](https://www.theregister.com/2025/02/16/open_source_maintainers_state_of_open/)
- Almost half of maintainers feel underappreciated / the work is thankless. — [DEV Tidelift](https://dev.to/tidelift/almost-half-of-maintainers-feel-underappreciated-and-like-the-work-is-thankless-j0i)
- Maintainers spend ~3x more time on security than a few years ago. — [DEV Tidelift](https://dev.to/tidelift/maintainers-are-spending-3x-more-time-on-security-than-they-did-a-few-years-ago-3g89)
- Hacktoberfest-style incentive programs dump triage load onto maintainers. — [The Register 2020](https://www.theregister.com/2020/10/01/digitalocean_hacktoberfest_pull_request_spam/)

### Inferences
- Practical guardrails for Vi: fixed weekly time box (e.g., one triage session); issue/PR templates and a CONTRIBUTING.md that states scope ("Vi targets beginners; features X/Y are out of scope"); saved replies; label `good first issue` only for genuinely mentored tasks; GitHub Discussions for questions so Issues stay actionable; publish a short, honest roadmap with "not planned" items; set expectations on response time in README.
- Measure maintainer health too: median time to first response and open-issue age, tracked monthly, as early warning of overload.

### Gaps
- A precise 2024 or 2025 burnout percentage from Tidelift's report PDF was not confirmed (headline quit/consider-quitting figure is from 2023 coverage); Tidelift was acquired by Sonar and a 2025 edition was not located.
