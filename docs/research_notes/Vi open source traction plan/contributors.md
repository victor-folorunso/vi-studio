# Contributor acquisition and retention for Vi (research notes, 3 Dec 2026)

Scope: how a new solo-maintained open-source project (Vi, github.com/victor-folorunso/vi-studio, maintainer in Nigeria, no budget) turns visitors into returning contributors, and which programs and platforms help in 2026-2027.

Legend: "[verified]" = read or confirmed by search in this session (Dec 2026). "[not re-verified]" = well-known source given from prior knowledge; the URL is the right place to check, but the detail was not re-read in this session. Treat "[not re-verified]" items as leads, not facts.

## Good-first-issue aggregators: how does a repo get listed?

### Takeaway
None of the main aggregators sets a star minimum that was found. goodfirstissue.dev has the strictest bar: 10+ contributors, which Vi probably does not meet yet. Up-for-grabs (a PR to a data file) and GitHub's own label surfacing are the realistic early channels. OpenSauced is gone: it joined the Linux Foundation in Nov 2024 and the service was shut down, with insights moved to LFX.

### Cited Findings
- goodfirstissue.dev (run by DeepSource). Listing is by a Google Form linked in the README, and approved repos are added after review. Requirements: at least 3 open issues labelled "good first issue", "beginner", "easy", "help wanted" or similar; **at least 10 contributors**; a README with setup instructions; a CONTRIBUTING.md with guidelines for newcomers; active maintenance (recent commits); a valid open-source licence. No minimum star count is stated. [verified] — [deepsourcecorp/good-first-issue README](https://github.com/deepsourcecorp/good-first-issue)
- An older version of the same guide used a PR adding the repo to `data/repositories.toml` and did not list the 10-contributor rule, so the process has changed over time. [verified] — [jsDelivr mirror of older README](https://cdn.jsdelivr.net/gh/deepsourcecorp/good-first-issue@master/README.md)
- GitHub ranks and shows good first issues for a repo at `github.com/<owner>/<repo>/contribute`. Its classifier draws on the "good first issue" label and similar labels. [not re-verified] — [GitHub blog: How we built the good first issues feature (Jan 2020)](https://github.blog/2020-01-22-how-we-built-good-first-issues/); [GitHub Docs: Encouraging helpful contributions with labels](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/encouraging-helpful-contributions-to-your-project-with-labels)
- GitHub's "For Good First Issue" (forgoodfirstissue.github.com) lists social-impact or Digital Public Good projects, added by PR to the github/forgoodfirstissue repo. Vi is unlikely to qualify unless it is framed as a public good. [not re-verified] — [github/forgoodfirstissue](https://www.github.com/github/forgoodfirstissue); [GitHub Docs: Adding an open source project](https://docs.github.com/en/nonprofit/contributing-to-open-source-for-good/adding-an-open-source-project)
- Up-for-grabs.net: a project is listed by a PR adding a YAML file under `_data/projects/` with the project name, description, site, tags and the label to track (for example "good first issue"). No star minimum is known. [not re-verified] — [up-for-grabs/up-for-grabs.net](https://github.com/up-for-grabs/up-for-grabs.net)
- CodeTriage: any public GitHub repo can be added through codetriage.com while signed in with GitHub. It emails subscribers one open issue a day, so it suits triage-type help more than code PRs. [not re-verified] — [codetriage.com](https://www.codetriage.com/)
- First Contributions (firstcontributions.github.io) is a tutorial repo that teaches the first PR. Projects do not "list" there as such; it links to beginner-friendly projects on a separate page. [not re-verified] — [firstcontributions/first-contributions](https://github.com/firstcontributions/first-contributions)
- OpenSauced: leadership announced it would join the Linux Foundation on 1 Nov 2024. The team said it was "unable to keep the service online", and insights moved to the LFX dashboard. Its GitHub Student Developer Pack resources are no longer available. [verified] — [John McBride, "goodbye opensauced" (Dec 2024)](https://johncodes.com/archive/2024/12-04-goodbye-opensauced/); [OpenSauced blog: joining the Linux Foundation](https://opensauced.pizza/blog/opensauced-is-joining-the-linux-foundation); [GitHub Community discussion #114413](https://github.com/orgs/community/discussions/114413)
- IssueHunt: a bounty platform for GitHub issues, funded by backers. Its 2026 status and payouts to Nigeria were not checked in this session. — see Gaps

### Inferences
- The best order for Vi: (1) make sure the 18 labelled issues show on `/contribute` with the exact "good first issue" label; (2) send a PR to up-for-grabs now; (3) add the repo to CodeTriage; (4) apply to goodfirstissue.dev once there are 10 contributors (it counts them, so the first ~10 contributors have to come from elsewhere).
- Drop OpenSauced from any plan. LFX Insights is aimed at foundation projects, not a solo repo.

### Gaps
- Up-for-grabs and CodeTriage criteria were not re-fetched in this session (time limit).
- IssueHunt's 2026 status and whether it pays out to Nigeria are unconfirmed.

## Hacktoberfest: 2026 rules, opt-in, spam, and a plan for 2027

### Takeaway
Hacktoberfest changed in 2026. MLH and DEV run it, with DigitalOcean as presenting partner, and **pull requests no longer count toward rewards**. It now centres on open-source AI, in-person "Fests", livestreams and DEV challenges. The old maintainer opt-in (the `hacktoberfest` topic plus a `hacktoberfest-accepted` label) belongs to the 2014-2025 PR era, and an influx of PRs from it can no longer be assumed for 2027.

### Cited Findings
- Hacktoberfest 2026 ran in October 2026 and "wrapped up on October 31st". It is "Powered by MLH x DEV. Presenting partner: DigitalOcean", with in-person and online Fests, reaching 70+ countries and territories. The focus is "building with open-weight models and open source AI", and the mission text notes that "maintainers face unprecedented volume and noise". [verified] — [hacktoberfest.com/llms-full.txt](https://hacktoberfest.com/llms-full.txt)
- A community explainer dated 1 Oct 2026 says the event has 300+ one-day Fests, an online program with weekly DEV challenges and a Global Hack Week, and virtual stickers. "Pull requests no longer count toward Hacktoberfest rewards." The PR incentive was dropped because low-quality PRs had become a heavy load on maintainers. This is a secondary source; the official FAQ page could not be read in this session. [verified secondary] — [DEV: "Hacktoberfest 2026 Is Not What You Remember" (1 Oct 2026)](https://dev.to/0shuvo0/hacktoberfest-2026-what-changed-1g3g)
- Participants must be 13 or older, subject to country eligibility. DEV challenges follow DEV's official challenge rules, including country eligibility. [verified via search snippet] — [hacktoberfest.com/questions](https://hacktoberfest.com/questions/); [DEV Week 1 contest rules (5-11 Oct 2026)](https://dev.to/page/hacktoberfest-week1-2026-10-05-contest-rules)
- Historical (2020-2025) maintainer mechanics: opt in by adding the `hacktoberfest` repo topic. A PR counted once accepted, meaning merged, approved in review, or labelled `hacktoberfest-accepted`. Spam PRs were labelled "spam" and other invalid PRs labelled "invalid" or closed. Users with 2+ spam PRs were disqualified. [verified via search snippets] — [DigitalOcean: Hacktoberfest 2022](https://www.digitalocean.com/blog/hacktoberfest-2022-your-mission-for-open-source); [Developer Relations case study: Overcoming Hacktoberfest spam](https://developerrelations.com/case-studies/overcoming-hacktoberfest-spam)
- Spam history: in 2020 a flood of low-quality PRs led to the opt-in rule. Several projects opted out in later years (for example 30-seconds-of-code in 2023). [verified via search snippets] — [The Register, 1 Oct 2020](https://www.theregister.com/2020/10/01/digitalocean_hacktoberfest_pull_request_spam/); [DEV: An update on Hacktoberfest (2020)](https://dev.to/devteam/an-update-on-hacktoberfest-37a); [30-seconds-of-code discussion #2033](https://www.github.com/Chalarangelo/30-seconds-of-code/discussions/2033)

### Inferences
- For October 2027, do not expect PR traffic from Hacktoberfest. The useful angle is visibility: run or join a local "Fest" (Lagos/Nigeria chapters or student clubs), give a livestream or demo, or enter a DEV challenge if the 2027 theme fits.
- Adding the `hacktoberfest` topic is harmless, but only worth doing if the 2027 rules bring PR counting back. Check hacktoberfest.com around August-September 2027.
- If PR counting returns, set up beforehand: `spam`/`invalid` labels, a pinned "how to contribute in Hacktoberfest" issue, and a first-interaction bot.

### Gaps
- The official 2026 FAQ and participation pages could not be read in full (one 404, one empty render), so whether 2026 had any maintainer opt-in at all is not confirmed from a primary source.
- Hacktoberfest 2027 rules are not published as of Dec 2026.
- Nigeria-specific country eligibility for 2026 rewards was not found.

## Mentorship programs: GSoC, Outreachy, LFX, MLH Fellowship, Season of KDE, African programs

### Takeaway
GSoC is the most realistic paid program for Vi, but a brand-new solo project is a weak candidate on its own. Joining an umbrella org is hard for a language and IDE that fit no existing umbrella. Outreachy requires the community to fund each intern, so it is out of reach without money. LFX is for Linux Foundation and CNCF projects. Vi's realistic plan for 2027 is to prepare a GSoC application with 2+ mentors and an ideas list, ready for the late-January 2027 window, and to treat Outreachy/LFX as "not yet".

### Cited Findings
- GSoC 2026 dates (no 2027 timeline published yet): mentor-org applications ran 19 Jan to 3 Feb 2026 (18:00 UTC); accepted orgs were announced 19 Feb 2026; contributor applications ran 16-31 Mar 2026; accepted projects were announced 30 Apr 2026; community bonding ran 1-24 May 2026. Google warns that timing shifts slightly each year. [verified] — [Google Open Source Blog, Jan 2026](https://opensource.googleblog.com/2026/01/mentor-org-applications-for-google-summer-of-code-2026-open-through-feb-3.html?m=0); [GSoC timeline](https://developers.google.com/open-source/gsoc/timeline)
- A third-party guide dated Nov 2026 confirms that Google's timeline still showed the 2026 cycle. [verified via search snippet] — [Masai School GSoC 2027 guide](https://www.masaischool.com/resources/google-summer-of-code-2027-guide)
- GSoC org requirements: an OSI-approved licence; a project that produces open-source code; at least 2 org admins and enough mentors; a solid ideas list; an established project rather than one just started. Google says small orgs can join an umbrella org instead. Org admins and mentors from some sanctioned countries are excluded; Nigeria is not on that list, as far as is known. [not re-verified: the mentor-org FAQ URL returned 404 and google.github.io would not load in this session] — [GSoC FAQ](https://developers.google.com/open-source/gsoc/faq); [GSoC Mentor Guide](https://google.github.io/gsocguides/mentor/)
- Outreachy: the Dec 2026 to Mar 2027 cohort timeline ran with community sign-up from 17 Aug 2026, a deadline for communities and mentor projects on 25 Sep 2026 (one search snippet says 11 Sep 2026; the sources conflict), the contribution period from 12 Oct to 9 Nov 2026, and the internship from 7 Dec 2026 to 8 Mar 2027. The CFP page says it is closed to new communities for now; mentors should join the announce list to hear of the next round (likely May 2027). [verified] — [Outreachy community CFP timeline](https://www.outreachy.org/communities/cfp/); [Outreachy announce list](https://lists.outreachy.org/cgi-bin/mailman/listinfo/announce)
- Outreachy funding: communities normally pay a sponsorship per intern (historically about US$6,500-$7,000), though Outreachy's general fund sometimes covers some communities. [not re-verified] — [Outreachy community docs](https://www.outreachy.org/docs/community/)
- LFX Mentorship: 2026 Term 1 project proposals ran 7-20 Jan 2026 for CNCF. No 2027 dates were found. LFX Mentorship is open to projects hosted by the Linux Foundation and its foundations. [verified for CNCF dates] — [CNCF LFX 2026 Term 1 announcement](https://contribute.cncf.io/blog/2026/01/07/cncf-lfx-2026-term-1-announcement)
- MLH Fellowship: MLH places fellows on existing open-source projects, mostly from partner companies. No route for small projects to apply as hosts was found in this session. — see Gaps
- African community: Open Source Community Africa (OSCA) runs 50+ chapters, the annual Open Source Festival (Lagos), "Open Source Programs Mentorship and Support" and "Support for featured African-made open source projects". [verified] — [OSCA GitHub Sponsors page](https://github.com/sponsors/oscafrica); [OSCA Open Collective](https://opencollective.com/osca)
- OpenUK published an "Open Source Africa Report" in 2026, a possible source for African ecosystem contacts. [verified exists, not read] — [OpenUK Open Source Africa Report (2026)](https://openuk.uk/wp-content/uploads/2026/05/Open-Source-Africa-Report.pdf)
- Code for Africa's current fellowships (for example AAOSI) are journalism and OSINT programs, not software-maintainer programs, so they are not relevant to Vi. [verified] — [Code for Africa opportunities](https://opportunities.codeforafrica.org/category/call-for-applications/)

### Inferences
- GSoC 2027 plan (assuming the usual pattern): by mid-January 2027, have 2+ committed mentors (recruit them from early contributors), a public ideas page with 5-10 scoped projects (175 or 350 hours), a contributor guide, and evidence of activity. Applications will likely open in late January 2027, with about a two-week window. Expect rejection the first year; Google often turns down first-time orgs, and reapplying is normal.
- An umbrella is unlikely, but possible candidates are worth asking: education-focused umbrellas, or a Nigeria/Africa umbrella if one appears.
- Season of KDE-style programs exist only inside large communities (KDE, GNOME, Open Mainframe). For Vi, the equivalent is a self-run "Vi Season" cohort: 4-6 weeks, a few mentees, certificates and public credit.
- OSCA is the highest-leverage African channel: apply to be a featured project, speak at the Open Source Festival, and connect with Nigerian chapters.

### Gaps
- GSoC 2027 dates and the full current org-eligibility text could not be read (404 and DNS failure).
- MLH Fellowship host-project rules for 2026-2027 were not found.
- Whether OSCA runs an open application for featured projects or mentorship in 2027 was not found.

## Funding and recognition: GitHub Sponsors, Open Collective, thanks.dev, all-contributors

### Takeaway
GitHub Sponsors supports Nigeria for payouts, and sponsorships from personal accounts carry no fee, so it is the first thing to turn on. Open Collective works through a fiscal host; OC Nigeria has acted as a Nigerian host. Payout routes for thanks.dev were not confirmed. all-contributors is a free way to credit non-code work.

### Cited Findings
- GitHub Sponsors: "Nigeria" is in the official list of supported regions; you must live in a supported region to receive funds. Sponsorships from personal accounts are free of fees; organization accounts pay up to 6% (they can save 3% by using invoiced billing). [verified] — [GitHub Docs: About GitHub Sponsors](https://docs.github.com/en/sponsors/getting-started-with-github-sponsors/about-github-sponsors)
- Nigeria was missing from the list in about 2022 and was added in a later expansion (the Oct 2023 "35 new regions" expansion is likely, but the exact date was not confirmed). [verified via search snippets] — [GitHub changelog, 3 Oct 2023](https://github.blog/changelog/2023-10-03-github-sponsors-is-now-available-in-35-new-regions); [IT News Africa](https://www.itnewsafrica.com/africa-by-region/east-africa/kenyan-south-african-developers-can-now-get-paid-via-github/)
- Open Collective: payments go through a fiscal host that holds funds. Open Source Collective (a US 501(c)(6)) hosts open-source projects and has started verifying identity for payout requests. Payouts work where Stripe and PayPal operate. [verified via search snippets] — [Open Source Collective](https://www.opencollective.com/opensource); [Open Collective docs](https://docs.opencollective.com/help/~gitbook/pdf)
- OC Nigeria is a fiscal host for Nigeria and has paid naira to a maintainer (₦152,000 "OSS contribution", 2020). Whether it is still active in 2026 is unknown. [verified] — [OC Nigeria](https://opencollective.com/nigeria); [OC Nigeria invoice #28997](https://opencollective.com/nigeria/expenses/28997)
- thanks.dev passes funds from companies to the dependencies they use. Payouts are made through GitHub Sponsors or Open Collective, so a GitHub Sponsors profile is enough. [not re-verified] — [thanks.dev](https://thanks.dev/)
- all-contributors: a spec and bot. A comment such as `@all-contributors please add @user for code, doc` makes the bot open a PR that adds the person to the README table, covering 30+ contribution types (design, ideas, translation and more). [not re-verified] — [allcontributors.org](https://allcontributors.org/docs/en/bot/overview)

### Inferences
- Turn on GitHub Sponsors now with a modest goal (for example "fund a Nigerian contributor stipend" or "pay for Apple developer and hosting"). Money for contributor stipends or a self-run cohort is a stronger story for sponsors than paying the maintainer.
- Install the all-contributors bot, which costs nothing and rewards triagers, translators and doc writers.

### Gaps
- thanks.dev's payout details and current terms for Nigeria were not checked.
- Whether Open Source Collective accepts new collectives from Nigeria in 2026 (identity verification, payout methods) was not confirmed.

## Community spaces: GitHub Discussions vs Discord vs Matrix/Zulip; office hours; roadmaps

### Takeaway
For a solo maintainer, GitHub Discussions should be the default home, because it is searchable, async, sits next to the code, and lets answers be marked. Add one real-time space (Discord is where most young African developers already are) only if you can staff it, because an empty or slow chat is worse than none. No research source specific to this choice was gathered in this session; the points below come from GitHub's docs and general maintainer practice.

### Cited Findings
- GitHub Discussions is turned on under repo Settings > Features > Discussions. It supports categories (Q&A with marked answers, Ideas, Announcements, Show and tell), pinned discussions, polls, and converting issues to discussions. [not re-verified] — [GitHub Docs: Enabling Discussions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/enabling-or-disabling-github-discussions-for-a-repository)
- GitHub Projects (v2) can hold a public roadmap board with custom fields (status, size, milestone) linked to issues. [not re-verified] — [GitHub Docs: About Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects)
- opensource.guide advises writing things down, keeping discussion public, and setting expectations about response time. [not re-verified] — [Open Source Guides: Building Welcoming Communities](https://opensource.guide/building-community/); [Best Practices for Maintainers](https://opensource.guide/best-practices/)

### Inferences
- Setup: Discussions (Q&A, Ideas, Show and tell, Announcements) plus a public Projects roadmap board. Add a Discord with only 3-4 channels (#help, #contributors, #showcase, #announcements) and a bot that posts GitHub activity. Matrix or Zulip suit audiences already used to FOSS tools; Vi's beginner audience is not, so skip them.
- Office hours: a monthly 1-hour public call (Discord stage, Google Meet, or X/Twitter Spaces), announced in Discussions with a recording or notes. Pick a time that works for both West Africa and Europe/US (for example 17:00 WAT).

### Gaps
- No empirical comparison of Discussions vs Discord for retention in small projects was found in this session.

## Research on what keeps newcomers

### Takeaway
Newcomers face many barriers, both social and technical. The strongest levers a maintainer controls are a fast, kind first response, clear and well-scoped first tasks, and mentoring. Quasi-contributors, whose PRs are never accepted, are numerous and often discouraged for good, so avoiding duplicate or unwanted PRs (through claiming and clear scope) matters.

### Cited Findings
- Steinmacher et al. built a model of **58 barriers** newcomers face, 13 of them social. They include delays in reviewing a change and a lack of response or mentoring, any of which can make newcomers "lose motivation and even give up". [verified via abstracts] — [Steinmacher et al., systematic review (IST)](https://www.ime.usp.br/~gerosa/papers/IST_SysReview_PrePrint.pdf); [Steinmacher et al., CSCW 2015](https://www.ime.usp.br/~gerosa/papers/CSCW_2015.pdf); [JCSCW paper](https://www.ime.usp.br/~gerosa/papers/JCSCW_Steinmacher.pdf)
- "Almost There" (Steinmacher, Pinto, Wiese, Gerosa, ICSE 2018) studied 21 popular projects and found **10,099 quasi-contributors**, about 70% as many as actual contributors, who sent 12,367 PRs that were never accepted. The top reasons were duplicate or superseded PRs and a clash with the project's vision. About a third disagreed with the rejection, and some said it discouraged them from contributing again. [verified via abstract and summaries] — [ICSE 2018 paper PDF](https://www.ime.usp.br/~gerosa/papers/icse2018-Pinto.pdf); [Gustavo Pinto blog](https://gustavopinto.github.io/blog/what-are-quasi-contributors/)
- Mentoring is a common strategy for helping newcomers past these barriers. Mentors face their own barriers, such as time and finding matching tasks. [verified via abstract] — [Balali, Steinmacher et al., "Newcomers' barriers... is that all? An analysis of mentors' and newcomers' barriers"](https://web.engr.oregonstate.edu/~sarmaa/wp-content/uploads/2018/06/cscwj-mentors-face.pdf)
- A study of 2,765,917 first-contribution PRs (642,841 with a first response) found that most first responses were positive but slow, and asked whether the first response affects return. [verified via abstract] — [Does the First Response Matter for Future Contributions? (arXiv 2104.02933)](https://arxiv.org/pdf/2104.02933)
- Choosing the right first task is itself a barrier. Tools and labels that help newcomers pick tasks improve onboarding. [verified exists] — [Understanding and Supporting the Choice of an Appropriate Task (Santos, Steinmacher et al.)](https://www.ime.usp.br/~gerosa/papers/Understanding_and_Supporting_the_Choice_of_an_Appropriate_Task_to_Start_with_in_Open_Source_Software_Communities.pdf); [From First Patch to Long-Term Contributor (arXiv 2407.04159)](https://arxiv.org/html/2407.04159v2)
- A 2026 arXiv paper links the features of first issues to long-term newcomer retention. A related claim, reported second-hand, is that expert involvement in good first issues helped the first contribution succeed but was negatively associated with retention. [verified exists; detail not verified] — [arXiv 2603.27136](https://arxiv.org/html/2603.27136v1); [AWS Builder Center post](https://builder.aws.com/content/3Lj0Ohvr4Jfamy925AtdXqTkzpo/stop-counting-stars-treat-first-human-response-time-as-the-real-onboarding-bottleneck)
- Time to first response is a standard metric. Studies define it as the first PR or review comment not made by the author, from a human or a bot. [verified] — [Understanding the Time to First Response in GitHub PRs (arXiv 2304.08426)](https://ar5iv.labs.arxiv.org/html/2304.08426); [Predicting the First Response Latency (arXiv 2311.07786)](https://arxiv.org/html/2311.07786v2)
- CHAOSS defines community-health metrics such as "Time to First Response", "Newcomer Experience" and "Contributor Absence Factor" (bus factor). [not re-verified] — [CHAOSS metrics](https://chaoss.community/kb-metrics-and-metrics-models/)
- Nadia Eghbal's *Working in Public* (Stripe Press, 2020) describes most modern projects as "stadiums": a few maintainers and many casual users or contributors, where most contributors appear once. The argument is that maintainer attention is the scarce resource. [not re-verified] — [Stripe Press](https://press.stripe.com/working-in-public)
- The GitHub Open Source Survey (2017) found documentation problems are common and "incomplete or confusing documentation" is the top problem people meet, and that negative interactions drive people away. [not re-verified] — [opensourcesurvey.org/2017](https://opensourcesurvey.org/2017/)

### Inferences
- Concrete targets for Vi: first human response to a newcomer's PR or issue within 48 hours (a bot can greet sooner); review within 1 week; never leave a first PR silent. Track "time to first response" monthly (CHAOSS definition).
- Prevent quasi-contributors: require "comment to claim" before work on non-trivial issues, state the intended approach in the issue, and close superseded issues fast.
- Mentoring at scale: pair each returning contributor with a "next issue" suggestion when merging their first PR. Asking for a second contribution directly is the cheapest retention move.

### Gaps
- The precise effect size of first-response latency on newcomer retention was not extracted (abstracts only).
- The CHAOSS metric definitions and the 2017 survey figures were not re-read in this session.

## Contributor ladders, triage roles, writing pickable issues, claiming, labels, templates

### Takeaway
Publish a simple ladder (Contributor, then Triager, then Reviewer or Committer, then Maintainer) with clear criteria, and write issues that each carry context, scope, the files to touch, acceptance criteria and a mentor. GitHub has built-in triage permissions, so the triage role costs nothing to grant.

### Cited Findings
- GitHub repo roles include **Triage**: someone who can manage issues and PRs (labels, assign, close) without write access to code. [not re-verified] — [GitHub Docs: Repository roles](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization)
- Contributor ladder templates (Community Member, Contributor, Organizer, Reviewer, Maintainer) with responsibilities and requirements are published by CNCF. [not re-verified] — [cncf/project-template contributor-ladder](https://github.com/cncf/project-template/blob/main/CONTRIBUTOR_LADDER.md)
- GitHub surfaces "good first issue" and "help wanted" labels to newcomers. Issue forms (YAML templates) and a CONTRIBUTING file are part of the community health files. [not re-verified] — [GitHub Docs: labels for helpful contributions](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/encouraging-helpful-contributions-to-your-project-with-labels)

### Inferences
- A good-first-issue template for Vi: Why (user-facing context); What (exact expected change); Where (file paths and functions); How to test (command plus expected output); Done when (checklist); Mentor (@victor or a returning contributor); Size (S/M). Keep 5-10 truly small ones open at all times and refill weekly.
- Claim rule in CONTRIBUTING.md: comment "I'd like to work on this"; the maintainer assigns; if there is no PR or update in 7 days the issue is unassigned. One open claimed GFI per newcomer.
- Labels: `good first issue`, `help wanted`, `mentor available`, `size: S/M/L`, `area: compiler / studio / docs / website`, `needs triage`, `blocked`, `claimed`.
- A first triager can be promoted after about 5 merged PRs or a month of useful triage. Announce promotions publicly.

### Gaps
- No empirical study comparing claim policies was found.

## Response-time norms and bots (welcome bots, stale bots)

### Takeaway
Use GitHub Actions for free automation. `actions/first-interaction` welcomes first-time issue or PR authors. Be careful with stale bots, which many maintainers and newcomers see as hostile; if one is used, apply it only to stale *claims*, or with long timeouts and exempt labels.

### Cited Findings
- `actions/first-interaction` is GitHub's official action. It posts a custom message on a user's first issue and first PR in the repo. [not re-verified] — [actions/first-interaction](https://github.com/actions/first-interaction)
- `actions/stale` marks and closes inactive issues and PRs, with settings for days-before-stale, days-before-close, exempt labels and assignees. [not re-verified] — [actions/stale](https://github.com/actions/stale)
- Low attention to newcomers' submissions lowers the chance they become long-term contributors. [verified via search snippet citing prior work] — [arXiv 2603.27136](https://arxiv.org/html/2603.27136v1)

### Inferences
- Bots for Vi: first-interaction (with links to Discussions and the claim rule), all-contributors, a labeler (by path), and a stale action only for claimed-but-idle GFIs (for example 14 days to a warning, 7 more to unassign), with `pinned`/`roadmap` exempt. Never auto-close newcomers' PRs.
- Publish the norm in CONTRIBUTING.md ("expect a first reply within 2 days, a review within a week"), then meet it. A promise that is kept builds trust; one that is missed hurts it.

### Gaps
- No 2026 survey of maintainer response-time norms was found; the targets above are inferences.
