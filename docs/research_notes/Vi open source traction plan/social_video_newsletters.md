# Zero-budget promotion channels for Vi (newsletters, writing, social, video, chat, subreddits, directories, Lobsters)

Research date: 2026-12-03. The research hit usage limits partway through, so coverage is uneven. Anything not verified from a source is listed under Gaps, not stated as fact.

## Newsletters: submission routes

### Takeaway
Only a few newsletters have a confirmed free editorial route: Changelog News (a public submit form), Console.dev (email), daily.dev (Squads, plus source suggestion for publications only) and This Week In React (reply to the issue email). Cooperpress (JavaScript Weekly, React Native Newsletter, Node Weekly) and TLDR publish no public submission route. For those, the realistic path is to get covered somewhere their curators already read (blog posts, dev.to, Changelog, HN-adjacent sites).

### Cited Findings
- **Changelog News:** submit at https://changelog.com/news/submit (also https://changelog.com/submit). You need a changelog.com account. Submitting your own work is explicitly welcome. Guidance: "explain why something is newsworthy, keep it positive, and keep it hacker". Podcast-episode ideas use a separate form. (The old "Ping" GitHub repo route has been replaced.) — [Changelog submit](https://changelog.com/news/submit)
- **Console.dev:** the route is email to hello@console.dev ("Email hello@console.dev with the details and we'll happily take a look"). Its criteria include "Is this interesting and useful to developers?" and "Is the tool high quality?" The separate "Betas" listing only takes early-access, alpha or beta tools "where developers are the primary user". GA or stable releases can't go in that listing. Console has reviewed open-source tools before (for example Plane and DevToys). — [Console selection criteria](https://console.dev/selection-criteria); [About Console](https://console.dev/about); [Console tools db](https://console.dev/tools)
- **daily.dev:**
  - Suggesting a source needs 250 reputation (Sources → Suggest new source). Only established developer publications qualify; "company and personal blogs aren't eligible; run a Squad instead". Only articles published after approval are picked up. — [daily.dev suggest new source](https://docs.daily.dev/suggest-new-source/)
  - daily.dev has stopped accepting new company sources and is moving them to Squads. — [daily.dev blog](https://daily.dev/blog/why-we-are-discontinuing-company-sources-and-moving-forward-with-squads)
  - Public Squads are added to the Squads Directory automatically. For featured placement, email advocacy@daily.dev. — [Featured squads](https://docs.daily.dev/featured-squads/); [Public squads](https://docs.daily.dev/public-squads/); [How to get featured](https://docs.daily.dev/how-to-get-featured/)
- **This Week In React (Sébastien Lorber):**
  - Issues invite readers to submit links by replying to the newsletter email. I found no public form or posted email address.
  - The curator guidelines describe entries as a link title plus an optional subjective comment.
  - Audience: about 44k on the Substack page and about 27.5k on the DEV profile. The two counts are from different dates. The latest issue in the search results was #284 (June 2026).
  - TWIR has a dedicated React Native section, which fits Vi well.
  - Sources: [TWIR curator page](https://thisweekinreact.com/curator), [TWIR Substack](https://substack.thisweekinreact.com/), [TWIR on DEV](https://dev.to/thisweekinreact)
- **JavaScript Weekly (Cooperpress):**
  - The homepage has no submission route or editor contact. It shows "813 issues and counting (since November 2010)". — [javascriptweekly.com](https://javascriptweekly.com/)
  - Cooperpress says its links are "found by our curators and editors" and run through an in-house link system. — [Cooperpress on Medium](https://medium.com/cooper-press/how-we-collect-and-curate-the-links-for-our-email-newsletters-video-983041bfcce)
- **TLDR:** I found no editorial submission route. The only route found is paid sponsorship (advertise.tldr.tech, tldr.tech/sponsor). Issues carry 10–15 links, each with a 2–3 sentence summary. — [TLDR advertise](https://advertise.tldr.tech/); [daily.dev review of TLDR](https://daily.dev/blog/tldr-newsletter-review-legit-worth-subscribing/)

### Inferences
- **Changelog News and Console.dev:** these are the two highest-value cold submissions, because both have explicit routes and welcome self-submission. For Console, pitch the tool itself, not the Betas listing, unless Vi is labelled beta.
- **This Week In React:** replying to an issue with a one-line pitch is the lowest-friction way in. Frame it as "React Native/Expo: new declarative language + IDE that compiles to Expo".
- **Cooperpress newsletters (JavaScript Weekly, React Native Newsletter, Node Weekly):** Cooperpress curators scan the web. Being covered on Changelog, Lobsters, dev.to or TWIR is the likely indirect path. Replying to a Cooperpress issue may also reach an editor, but this is unverified.
- **daily.dev:** create a public "Vi lang" Squad and post release notes and articles there. Personal blogs cannot become sources.

### Gaps
- **React Native Newsletter, Node Weekly, Bytes.dev (ui.dev), TLDR Web Dev, Hacker Newsletter:** no submission pages were found or checked, because of the tool-call and usage limits. Check each site's footer, or reply to an issue.
- **Cooperpress:** no confirmed address for unsolicited links.

## Writing platforms (dev.to, Hashnode, Medium, canonical cross-posting)

### Takeaway
On dev.to, #showdev is the right tag for "here is what I built". Tutorials get stripped from it, so put those under #tutorial, #reactnative and similar tags. Self-promotion is fine when the post has value beyond the promotion.

### Cited Findings
- **What #showdev is for:** a #showdev moderator says the tag is about "showing what" rather than "showing how". Tutorials are the posts most often removed from the tag. Products are fine ("it says so right in the first line of the guidelines"), but the tone should feel community-driven, not corporate or salesy. — [cicirello, #showdev moderator](https://dev.to/cicirello/about-the-showdev-tag-from-one-of-the-showdev-moderators-3beh)
- **Tag moderation:** tag moderators can remove a tag from a post that doesn't fit its guidelines. DEV advises reading each tag's sidebar at dev.to/t/<tag> before posting. — [DEV best practices](https://dev.to/devteam/best-practices-for-writing-on-dev-topics-1d0j)
- **General self-promotion rule:** content should be "on-topic, of high-quality, and is not designed primarily for the purposes of promotion or creating backlinks". This comes from a moderator comment, not the formal terms. — [DEV comment](https://dev.to/sloan/comment/2apmi)
- **Evidence that writing works:**
  - Preevy wrote "how-to" posts that use the tool as part of a stack and reached 1.5k GitHub stars 12 weeks after launch. — [Livecycle on dev.to](https://www.dev.to/livecycle/the-detailed-creative-playbook-for-more-github-stars-5fo5)
  - Usertour reached 1,200+ stars about three months after its first commit (Feb 2025) and credits build-in-public posts. — [dev.to postmortem](https://dev.to/eason_4d12db696ed0477/how-i-promoted-my-open-source-project-and-got-1k-github-stars-17i9)

### Inferences
- **Two post types:** a #showdev launch post (what Vi is, with a GIF and links) and separate tutorial posts such as "Build a to-do app in 20 lines of Vi" under #reactnative #expo #beginners #tutorial. The tutorials double as SEO and as newsletter fodder.
- **Canonical copy:** keep the canonical version on the Vi site or blog. dev.to and Hashnode both support a canonical URL field, but I did not verify that in this session.

### Gaps
- Hashnode policies, Medium publication status (including Better Programming), and DEV's staff "Top 7" picks were not researched in this session.

## Social (X, Bluesky, LinkedIn, Mastodon)

### Takeaway
I found little hard data. Bluesky is large (40M+ signups) but has retention questions. Build-in-public anecdotes show results that vary widely and a real cold-start problem.

### Cited Findings
- **Bluesky size and ecosystem:** Bluesky reported 40M+ signups and 500+ active apps in its developer ecosystem (March 2026). A third-party tracker put it at about 44.4M registered users by late May 2026 and noted retention and engagement challenges. — [Bluesky blog, Mar 2026](https://bsky.social/about/blog/03-09-2026-coming-off-the-bench-for-bluesky); [WebProNews](https://www.webpronews.com/blueskys-open-source-architect-walks-away-as-platform-hits-44-million-users/)
- **Bluesky leadership:** CEO Jay Graber stepped down in March 2026, with Toni Schneider involved in the transition. — [TechCrunch](https://techcrunch.com/2026/03/09/bluesky-ceo-jay-graber-steps-down/)
- **Build-in-public results vary:**
  - One AI dev-tool founder reports a tweet that hit 250K views before the product existed.
  - Other authors report 1–2 stars after days or weeks of posting.
  - Sources: [dev.to day 11](https://dev.to/lanternproton/day-11-first-star-what-it-feels-like-when-a-stranger-clicks-on-your-open-source-tool-1jap), [Indie Hackers](https://www.indiehackers.com/post/day-4-of-building-in-public-honest-numbers-what-actually-got-traction-and-what-flopped-d2b4d8411b)
- **Targeting specific communities:** Lerd, a PHP dev tool, reached 780+ stars in five months. Its top star markets were Brazil, Indonesia and Bangladesh, from translated, community-targeted posts. — [HackerNoon](https://hackernoon.com/five-months-of-building-an-open-source-php-dev-tool-what-grew-what-failed-and-what-surprised-me)

### Inferences
- **Recommended format:** short (≤30 s) screen recordings showing Vi source next to the running phone app. Post them on X and Bluesky. Tag @expo and React Native people only when the content is genuinely relevant.
- **Translations:** the Lerd case suggests translated READMEs and posts can open non-English developer markets cheaply.

### Gaps
- No verified data was found on fosstodon.org rules, LinkedIn reach for dev tools, best hashtags, or Bluesky-specific dev-tool growth case studies.

## Video (Shorts/TikTok/Reels; pitching coding YouTubers)

### Takeaway
I found no public "suggest a tool" route for any of the named creators. Their YouTube About pages and social DMs are the only routes, and no evidence was found either way on whether they cover tools for free.

### Cited Findings
- **Creator contact routes:**
  - Vadim Savin runs notJust.dev and teaches mobile development; no contact or submission route was found. — [WeAreDevelopers profile](https://www.wearedevelopers.com/@vadim-savin)
  - Simon Grimm (Galaxies.dev) is active on X, TikTok, LinkedIn and YouTube; he appeared as a guest on JS Party #328. — [JS Party #328](https://changelog.com/jsparty/328)
- **Expo's own channel:** Expo publishes community and showcase-style content, and Beto Moedano appears in Expo's videos. — [daily.dev post on Expo video](https://app.daily.dev/posts/how-to-ship-an-ai-mobile-app-fast-with-expo-qb8tzbmaa)

### Inferences
- **Pitching:** send a short, specific note with a 30-second demo clip, by email or DM. Pick creators whose audience fits: React Native/Expo teachers (notJust.dev, Galaxies.dev, Code with Beto) fit better than general channels (Fireship, Theo).
- **Getting on Expo's radar:** being in Expo's ecosystem may lead to coverage by Expo-adjacent creators.

### Gaps
- No verified policy for Fireship, Theo/t3.gg or William Candillon.
- No data on Shorts/TikTok performance for dev tools.

## Discord/Slack communities

### Takeaway
Reactiflux allows showing off a new project in a dedicated channel, but bans commercial promotion elsewhere. Expo Discord and the PL-design Discords were not verified.

### Cited Findings
- **Reactiflux, current official page:** new side projects and libraries go in **#i-built-this** ("New side projects, libraries, or other works you want to show off").
  - No posting frequency is set for #i-built-this. Episodic content (video series, podcasts, livestreams) has a two-week limit.
  - Banned or restricted:
    - commercial promotion outside the channels meant for it
    - "announcing an announcement"
    - soliciting spec work
    - giveaways
    - directly asking people to subscribe
    - promoting outside communities unless most of the server would find them interesting
  - Source: [Reactiflux promotion](https://www.reactiflux.com/promotion)
- **Reactiflux, older mirror:** an older copy of the page named the channel #i-made-this and asked members to share each item once unless there's a significant milestone. — [old mirror](https://master--reactiflux.netlify.app/promotion)

### Inferences
- **Reactiflux:** post once in #i-built-this at launch, then again only at real milestones such as 1.0 or the web IDE launch.

### Gaps
- Expo Discord showcase channel, the r/ProgrammingLanguages Discord and PLTalk rules were not verified.

## Subreddit rules not yet verified

### Takeaway
Reddit pages could not be fetched (old.reddit.com is blocked for the fetch tool). For r/ProgrammingLanguages, a mirror indicates that announcing a new language is on-topic. There is also a monthly "What are you working on?" thread for smaller updates.

### Cited Findings
- **r/ProgrammingLanguages:**
  - A Lemmy mirror whose overview copies the subreddit's lists "Check out this new language I've been working on!" as on-topic. — [programming.dev mirror](https://piefed.social/c/programming_languages@programming.dev)
  - The subreddit runs a monthly "What are you working on?" thread for updates that don't merit a standalone post. — [The Hive Index](https://thehiveindex.com/communities/r-programming-languages/)
- **Lists of subreddit self-promotion days:** a compiled list exists, but its date was not verified. — [Indie Hackers list](https://www.indiehackers.com/post/list-of-subreddits-and-their-self-promotion-days-weeks-72c1129428)

### Inferences
- **r/ProgrammingLanguages:** this crowd values design rationale, such as why Vi is declarative, its type and semantics choices, and its compile-to-React-Native approach. They care less about the IDE. Post a design-focused write-up, not a marketing post.

### Gaps
- Exact rules for r/learnprogramming, r/opensource, r/javascript, r/expo, r/coolgithubprojects, r/reactjs, r/IMadeThis and r/AppIdeas are unverified. Check each sidebar manually in a browser.

## Directories

### Takeaway
DevHunt is the dev-tool-specific launchpad. It is free, you list by GitHub pull request, and voting needs GitHub login. The other directories were not researched.

### Cited Findings
- **DevHunt:**
  - Self-reported: "10K+ upvotes casted" and "1000+ Dev Tools launched". It is open source.
  - Listings are submitted by pull request, and votes and comments need a GitHub login.
  - DevHunt itself launched on Product Hunt on 15 Sep 2023 and won Launch of the Day.
  - Sources: [DevHunt story](https://devhunt.org/the-story), [GitHub MarsX-dev/devhunt](https://github.com/MarsX-dev/devhunt), [DevHunt blog](https://devhunt.org/blog/open-source-dev-meet-your-new-launchpad)

### Inferences
- **DevHunt:** cheap to do. The audience is small but on-target, and it adds a backlink.

### Gaps
- AlternativeTo, LibHunt, OpenSourceAlternative.to, SaaSHub and Uneed were not researched. Their value and rules are unverified.

## Lobste.rs (invite-only; "show" tag)

### Takeaway
You need an invite from an existing member. Self-promotion should be under 25% of your stories and comments over the past year, and new accounts (under 70 days) cannot submit self-promotion or use the "show" tag.

### Cited Findings
- **Invites:** members invite people they believe will contribute positively. The inviter is responsible, and their invite privileges can be removed if invitees spam. The fastest route is to connect with a member you already know from the site. — [Lobsters about](https://lobste.rs/about)
- **Self-promotion rule:** "self-promo should be less than a quarter of one's stories and comments in the last year". Accounts in their first 70 days may not submit self-promotion at all. — [Lobsters about](https://lobste.rs/about)
- **The "show" tag:** it is on the list of tags new users can't use, because those tags are "prone to off-topic stories". — [Lobsters about](https://lobste.rs/about)

### Inferences
- **Timing:** Lobsters is a 2–3 month play. Get an invite now and comment genuinely for at least 70 days. Then submit a technical write-up, for example about the Vi compiler design, tagged "show" plus a language tag such as "plt".

### Gaps
- The full definition of the "show" tag (from lobste.rs/tags) was not fetched.
