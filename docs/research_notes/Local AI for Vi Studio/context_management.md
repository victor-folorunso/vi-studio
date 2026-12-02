# Context Management for Coding Agents on Large Codebases, and What Works for Small Local Models (as of Dec 2026)

Scope: inputs for Vi Studio's "context negotiation layer". The local model has a 32k–128k token window and weaker tool calling, and it must decide when it needs more language docs, more user code (projects with 100,000s of lines), or more logs and diagnostics. Research date: 2026-12-02. Every source has its publication date next to it where one was found.

## 1. How state-of-the-art coding agents handle codebase understanding, retrieval, truncation, compaction, memory, sub-agents and caching

### Takeaway
Mainstream agents load a small, fixed set of instructions up front (CLAUDE.md, AGENTS.md, rules) and fetch code just in time with grep, glob and ranged reads. They cap every tool output and compact or clear old history near a threshold. Embeddings split the field. Claude Code and Cline dropped them in favour of agentic grep and read. Cursor measured a consistent gain from adding semantic search on top of grep, mostly on large repos. Aider's ranked repo map gives a cheap, always-present structural overview, which fits small models especially well.

### Cited Findings

**Codebase understanding / repo maps**
- Aider sends a concise "repo map" with each request. It lists files and their key symbols (classes, methods, functions) with call signatures, and shows only the critical lines of each definition. — [Aider docs: Repository map](https://aider.chat/docs/repomap.html) (undated docs page, fetched 2026-12)
- Aider builds a graph with one node per source file and edges for dependencies, ranks it with a "graph ranking algorithm", and sends only the top-ranked parts. The ranking favours identifiers that are referenced most often elsewhere. — [Aider docs](https://aider.chat/docs/repomap.html); [Aider blog "Building a better repository map with tree sitter" (2023-10-22)](https://aider.chat/2023/10/22/repomap.html)
- The default repo-map budget is `--map-tokens` = 1k tokens. Aider "does expand the repo map significantly" when no files have been added to the chat. — [Aider docs](https://aider.chat/docs/repomap.html)
- Aider replaced ctags with tree-sitter (Oct 2023) for richer maps with full signatures, broad language support through bundled parsers, and no separate install. Tree-sitter's AST yields the definitions and references that drive the ranking. — [Aider blog (2023-10-22)](https://aider.chat/2023/10/22/repomap.html)
- Neither Aider page fetched here names PageRank. "PageRank" (personalised toward files in the chat) is widely reported from Aider's source code (`repomap.py`), but I did not verify it in this session (see Gaps).

**Retrieval: embeddings/RAG vs agentic search**
- Claude Code's lead (Boris Cherny) said early Claude Code used RAG with Voyage embeddings. The team later settled on agentic search (glob/grep, as many rounds as needed), citing performance and "no indexing", and judged it on "some internal benchmarks… but mostly vibes". He acknowledged the higher latency and token cost. This is a secondary account of a May 2025 Latent Space podcast, and I did not reach the primary source. — [OfficeChai write-up](https://officechai.com/ai/claude-researcher-explains-how-agentic-search-performed-better-than-rag-for-code-generation/) (2025); [labuladong summary](https://labuladong.online/en/interview/agent/coding-agent-rag/)
- Cline gives three reasons for not indexing: (1) chunking for embeddings "tear[s] apart" code logic, separating a call from its definition; (2) "An index, by definition, is a snapshot frozen in time," so it goes stale and suggests functions that no longer exist; (3) embeddings are a second copy of the code and add security attack surface. Instead Cline explores file by file, following imports and callers. — [Cline blog, Nick Baumann (2025-05-27)](https://cline.bot/blog/why-cline-doesnt-index-your-codebase-and-why-thats-a-good-thing)
- Counterpoint: Cursor reports that semantic search raised Q&A accuracy by 12.5% on average (range 6.5%–23.5% by model), and that the gain held for every model tested, frontier models included. Code retention rose 0.3% overall and 2.6% on codebases with 1,000+ files. Dissatisfied follow-ups rose 2.2% without semantic search. Cursor's embedding model is trained on agent sessions, where an LLM ranked which content would have helped most at each step. Cursor's conclusion is that grep plus semantic search gives the best results. — [Cursor blog "Improving agent with semantic search" (2025-11-06)](https://cursor.com/blog/semsearch)
- Secondary sources say Cursor's pipeline uses tree-sitter-based chunking, Voyage code embeddings, and turbopuffer storage. They also note that agentic grep struggles with conceptual queries because it matches literal strings. — search summary of [ahkarimi blog (2026)](https://ahkarimi.github.io/blog/2026/rag-failed-in-production/) and [dev.to "the representation problem"](https://dev.to/chen115y/the-representation-problem-why-rag-vs-agentic-search-is-the-wrong-debate-4j8f) (secondary; treat with caution)

**Hybrid "upfront + just-in-time" loading (Anthropic)**
- Claude Code uses a hybrid. CLAUDE.md files go into context up front, while glob and grep fetch files just in time. Agents hold lightweight references (file paths, stored queries) and load data through tools when needed, using `head`/`tail` on large data instead of loading it whole. — [Anthropic, "Effective context engineering for AI agents" (2025-09-29)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)

**Tool-output truncation and pagination**
- SWE-agent's file viewer shows at most 100 lines per window, moved with `scroll_up`/`scroll_down`/`goto`. Each view shows the file path, total line count, and how many lines are omitted above and below, with line numbers prepended. — [SWE-agent paper, NeurIPS 2024 (v1 2024-05-06, v3 2024-11-11)](https://arxiv.org/html/2405.15793v3)
- SWE-agent search commands (`find_file`, `search_file`, `search_dir`) return at most 50 results. When a search exceeds 50, the results are **withheld** and the agent is told to write a more specific query. — [SWE-agent paper](https://arxiv.org/html/2405.15793v3)
- Codex CLI truncates each tool output as it is recorded, before any compaction. The fallback policy is 10,000 bytes (`TruncationPolicyConfig::bytes(10_000)`), and byte-based and token-based modes both exist. — [lin-guanguo Codex context research (updated 2026-03-19)](https://lin-guanguo.github.io/llm-memory-research/codex-context.research/)
- Third-party Codex guides describe a `tool_output_token_limit` of about 12,000 tokens that keeps the beginning and end and cuts the middle. v0.152.0 added per-tool output limits. These are secondary sources and conflict on defaults. — [Daniel Vaughan Codex blog (2026-04-16)](https://codex.danielvaughan.com/2026/04/16/codex-cli-context-compaction-tuning-long-sessions/); [v0.152.0 write-up (2026-09-01)](https://codex.danielvaughan.com/2026/09/01/codex-cli-v0152-stable-per-tool-mcp-output-limits-app-server-timeouts-compaction-fixes/)

**Compaction / auto-summarisation**
- Claude Code compaction summarises the conversation near the context limit and starts a new window from that summary. It keeps architectural decisions, unresolved bugs and implementation details, and re-attaches the **five most recently accessed files**. Anthropic advises tuning the compaction prompt for recall first, then precision. — [Anthropic context engineering (2025-09-29)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Anthropic calls "tool result clearing" the lightest form of compaction. It drops raw tool outputs deep in the history, which the agent rarely needs again. — [Anthropic (2025-09-29)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Anthropic's API context editing (`clear_tool_uses_20250919`, beta header `context-management-2025-06-27`) has these defaults: trigger at 100,000 input tokens; keep the last 3 tool use/result pairs; optional `clear_at_least` so that each clearing frees enough tokens to justify breaking the prompt cache; `exclude_tools`; and `clear_tool_inputs` (default false). Cleared results become placeholder text. When paired with the memory tool, the model gets a warning before clearing so it can save important results to memory files. — [Claude API docs: Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing) (fetched 2026-12)
- The deprecated client-side compaction in the Anthropic SDK defaulted to a 100,000-token threshold. Its summary prompt has sections for Task Overview, Current State, Important Discoveries, Next Steps and Context to Preserve, wrapped in `<summary>` tags, and it could use a cheaper model. Server-side `compact_20260112` replaces it. — [Claude API docs: Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- Codex CLI compaction (`compact.rs`) works as follows. After summarising, it re-keeps user messages newest-first up to `COMPACT_USER_MESSAGE_MAX_TOKENS = 20_000`, truncating the message that overflows and dropping images. It appends the summary with a `SUMMARY_PREFIX`, rebuilds the initial context (system/AGENTS.md) and reinserts it. If the window is still exceeded, it removes the oldest item and retries. — [openai/codex `codex-rs/core/src/compact.rs` (main, fetched 2026-12)](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/compact.rs)
- The Codex compaction prompt opens "You are performing a CONTEXT CHECKPOINT COMPACTION. Create a handoff summary…" and covers progress and decisions, constraints and preferences, remaining work, and critical data. One analysis puts the trigger at `effective_context_window_percent` = 95%. — [lin-guanguo (2026-03-19)](https://lin-guanguo.github.io/llm-memory-research/codex-context.research/)
- Sources disagree on Codex's trigger: one says auto-compact is clamped to at most 90% of the window since v0.100.0, and another says about 80%. — [Vaughan (2026-04-16)](https://codex.danielvaughan.com/2026/04/16/codex-cli-context-compaction-tuning-long-sessions/); conflicts with [lin-guanguo (95%)](https://lin-guanguo.github.io/llm-memory-research/codex-context.research/)
- Users report that mid-task compaction loses context, and some ask for compaction only on explicit request. — [openai/codex issue #4106 (v0.40.0 era, 2025)](https://github.com/openai/codex/issues/4106)
- SWE-agent collapses every observation older than the last 5 into a single line. Keeping the full history instead lowered results from 18.0% to 15.0% on SWE-bench Lite with GPT-4 Turbo. — [SWE-agent paper](https://arxiv.org/html/2405.15793v3)

**Memory files**
- Claude Code behaviour:
  - CLAUDE.md files in the directory hierarchy above the working directory load at launch. Files in subdirectories load on demand.
  - The guidance is "target under 200 lines per CLAUDE.md file. Longer files consume more context and reduce adherence."
  - Narrow instructions belong in path-scoped `.claude/rules/` files (with a `paths:` frontmatter), which load only when matching files are touched.
  - `@path` imports expand fully, up to 4 hops, and do *not* save context.
  - Auto memory loads only the first 200 lines or 25KB of MEMORY.md.
  - Claude Code can read AGENTS.md directly (v2.1.277+), and a subdirectory's AGENTS.md loads when a file there is opened.
  - [Claude Code docs: memory](https://code.claude.com/docs/en/memory) (fetched 2026-12)

**Sub-agents**
- A sub-agent may spend "tens of thousands of tokens or more" exploring, but returns a condensed summary of about 1,000–2,000 tokens to the lead agent. — [Anthropic (2025-09-29)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)

**Todo/plan tracking and notes**
- Structured note-taking means persisting notes outside the window (a to-do list, NOTES.md) and reading them back later. In Anthropic's Pokémon example the agent kept progress counts across about 1,234 steps. — [Anthropic (2025-09-29)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Manus rewrites a `todo.md` throughout a task (typically about 50 tool calls). This "recites" the plan at the end of the context, where attention is strongest, and counters lost-in-the-middle goal drift. — [Manus, "Context Engineering for AI Agents" (2025-07-18)](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)

**Prompt / KV caching**
- Manus treats KV-cache hit rate as the key production metric. Its input:output ratio is about 100:1, and cached Sonnet input costs $0.30/MTok against $3/MTok uncached. Its practices:
  - Keep the prefix stable (no per-second timestamp at the top).
  - Keep context append-only.
  - Serialise JSON deterministically.
  - Set explicit cache breakpoints, at least after the system prompt.
  - [Manus (2025-07-18)](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)
- Manus does not add or remove tools mid-task, because that breaks the cache and confuses the model. Instead it **masks token logits** with a state machine (Auto / Required / Specified function-calling modes), helped by consistent tool-name prefixes (`browser_`, `shell_`) for group-level masking. — [Manus (2025-07-18)](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)
- Clearing tool results invalidates cached prefixes, which is why Anthropic added `clear_at_least`. — [Claude API docs](https://platform.claude.com/docs/en/build-with-claude/context-editing)

### Inferences
- The industry has settled on layers rather than one retrieval method:
  1. Tiny always-on context (instructions under about 200 lines, plus a repo map of about 1k tokens).
  2. Just-in-time tools with hard output caps.
  3. Optional semantic index for conceptual queries on large repos.
  4. Clearing, then compaction, as the window fills.
- "Drop embeddings" was a frontier-model decision. Claude-class models are good at iterative grep. A weak local model is worse at choosing queries and wastes more turns, so Cursor's result (semantic search helps every model, more on 1,000+ file repos) arguably weighs more for Vi Studio than Cline's arguments. Cline's staleness objection disappears if the IDE reindexes incrementally on save, which Vi Studio controls.
- The first-hand observation below is not backed by a public URL in this session, so treat it as an observation rather than a cited fact. The Claude Code harness this research ran in shows these caps in its own tool definitions (Dec 2026):
  - Read: 2000 lines by default, with offset/limit.
  - Grep: `head_limit` 250 by default, with offset paging.
  - Shell output: truncated beyond 30,000 characters.
  This is the same "ranged read + capped search + pagination" pattern as SWE-agent.
- Codex keeps all recent *user* messages verbatim (20k-token budget) and summarises everything else. That is a useful pin rule: user intent must survive compaction exactly.

### Gaps
- Not verified this session, from primary sources: GitHub Copilot agent, Continue, Roo Code, OpenHands (its "condenser" strategies), Devin, Zed's agent, and Sourcegraph Cody/Amp context mechanisms. From prior knowledge, which is unverified and should be checked:
  - Copilot and Cody/Amp combine code-search indexes with agentic tools.
  - OpenHands ships several memory condensers (LLM-summarising, observation-masking).
  - Roo Code has condense-context settings with a percentage threshold.
- Whether Aider's ranking is literally personalised PageRank (networkx) was not confirmed from a fetched page.
- Exact current Claude Code auto-compact threshold (% of window) was not found in fetched sources.
- Codex's AGENTS.md size cap (`project_doc_max_bytes`, believed to be 32 KiB) was not confirmed.

## 2. Research on context engineering, context rot and long-context code benchmarks

### Takeaway
More context is not free. Accuracy falls as inputs grow, even on trivial retrieval. Distractors and coherent but irrelevant text hurt most. Code benchmarks show large drops between 32K and 256K tokens. Narrow, well-localised context plus structured interfaces (SWE-agent's ACI) or fixed pipelines (Agentless) beat dumping the repo.

### Cited Findings
- Chroma "Context Rot" tested 18 models (GPT-4.1, Claude 4, Gemini 2.5, Qwen3, among others). Its findings:
  - Performance becomes less reliable as input length grows, even on simple tasks, and declines faster when the needle is less similar to the question.
  - One distractor lowers accuracy and four lower it further.
  - Shuffled haystacks beat coherent ones across all 18 models ("structural coherence consistently hurts").
  - On LongMemEval, focused prompts of about 300 tokens scored much higher than full prompts of about 113k tokens.
  - [Chroma Research (2025-07-14)](https://www.trychroma.com/research/context-rot)
- Anthropic describes context as a finite resource with "diminishing marginal returns", and says recall drops as token count rises. — [Anthropic (2025-09-29)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- LongCodeBench (COLM 2025; 1,043 instances; contexts up to 1M tokens; LongCodeQA plus LongSWE-Bench) finds long context weak for all models. Claude 3.5 Sonnet falls from 29% to 3% and Qwen2.5 from 70.2% to 40% as context grows. Per search summaries, the Claude drop is LongSWE-Bench from 32K to 256K. — [LongCodeBench arXiv 2505.07897 (2025-05)](https://arxiv.org/abs/2505.07897v3)
- A 2026 follow-up extended LongCodeBench QA to COBOL and Java. It found large drops with shuffled answer options, open-ended questions, and irrelevant distractors. — [arXiv 2602.17183 (2026-02)](https://www.arxiv.org/pdf/2602.17183)
- SWE-agent's thesis is that LM agents are "a new category of end users" who need purpose-built interfaces (the ACI). It reached 12.5% pass@1 on SWE-bench at the time. Ablations on SWE-bench Lite with GPT-4 Turbo, from a full score of 18.0%:
  - Full-file view: 12.7%
  - 30-line window: 14.3%
  - Iterative search: 12.0%
  - No search tools: 15.7%
  - Edit without linting: 15.0%
  - Full history instead of collapsed: 15.0%
  - An edit that fails flake8 (syntax error, undefined name) is reverted and the error is shown to the agent.
  - [SWE-agent (2024-05-06 / 2024-11-11)](https://arxiv.org/html/2405.15793v3)
- Agentless uses a fixed three-phase pipeline: localisation, repair, and patch validation. The LLM chooses no actions and uses no complex tools. It solved 32.00% (96) of SWE-bench Lite at about $0.70 per issue, best among open-source agents at the time. Its localisation is hierarchical: files, then classes and functions, then edit locations, using a compressed skeleton format. That detail comes from the paper body, which I did not fetch here. — [Agentless arXiv 2407.01489 (2024-07-01, rev. 2024-10-29)](https://arxiv.org/abs/2407.01489)
- Manus keeps errors and stack traces in context so the model can update its beliefs ("keep the wrong stuff in"). It also varies serialisation to avoid few-shot "ruts": batch reviews of 20 similar items drifted into repetition and hallucination. — [Manus (2025-07-18)](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)
- Manus treats the file system as restorable external memory. A web page's content can be dropped as long as its URL stays, and a document's content as long as its path stays. — [Manus (2025-07-18)](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)

### Inferences
- A 128k window should not be planned to run full. Context rot plus LongCodeBench suggest a small model works best when the "working set" stays well below the maximum. A plausible target is 30–50% of the window for content, with the rest as headroom.
- SWE-agent's ablations translate into concrete ACI defaults: windows of about 100 lines, a hard cap on search results that tells the model to refine, lint-gated edits, and collapsed old observations.
- Agentless shows that a harness-driven localisation pipeline can match agentic loops at low cost. That makes it a natural fallback mode for a weak local model.

### Gaps
- RepoBench and CodeRAG/RepoCoder were not fetched this session, so I have no numbers on retrieval-augmented completion for them.
- I found no 2026 study that directly measures context rot on 7B–32B local coding models at 32k–128k.

## 3. Adaptations for small/local models

### Takeaway
Small models are the weak point in tool selection and multi-step search, not in reading code they are handed. So the harness should do more of the retrieval (pre-fetching, ranked repo maps, deterministic localisation). It should expose few tools with simple schemas, constrain calls with grammars or logit masking, and give the model a cheap "ask for more" vocabulary instead of open-ended search.

### Cited Findings
- Vendor SWE-bench scores often do not reproduce in other harnesses:
  - Devstral Small 2 (24B): 68% in Mistral's harness vs 56.4% in the open-source leaderboard harness.
  - gpt-oss-120b: 62.4% vs 26%.
  - [arXiv 2604.00362 / search summary (2026-04)](https://arxiv.org/pdf/2604.00362) (secondary summary; verify)
- Qwen3-Coder-Next is an 80B mixture-of-experts model with 3B active parameters. It is cited at 70.6% SWE-bench Verified per its model card, but the Qwen report shows different figures (for example 62.3), which depend on the harness. — [Modal overview](https://modal.com/resources/best-open-source-models-swe-bench-coding-agents) (2026, secondary)
- A practitioner report says the XML tool-call fallback lets small models technically "use tools" but not reliably across multi-step workflows. It also says aggressive KV-cache quantisation specifically degrades tool calling. It cites the AgentFloor benchmark (16 open-weight models, 0.27B–32B). — [dev.to "Running AI coding agents locally in 2026"](https://dev.to/dublecc/running-ai-coding-agents-locally-in-2026-what-actually-works-4ogl) (2026, practitioner, unverified)
- Manus constrains actions by masking logits rather than changing the tool list, with Auto, Required and Specified (subset) modes. This is the same mechanism as grammar-constrained decoding in local inference servers. — [Manus (2025-07-18)](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)
- Aider's repo map is a harness-computed, budgeted structural summary (default 1k tokens, expanded when no files are in chat). The model never has to search to see the shape of the repo. — [Aider docs](https://aider.chat/docs/repomap.html)
- Agentless localises without model-chosen tool calls ($0.70 per issue, 32% Lite). — [Agentless](https://arxiv.org/abs/2407.01489)
- Cursor's semantic search improved every model tested. — [Cursor (2025-11-06)](https://cursor.com/blog/semsearch)

### Inferences (design proposals for Vi Studio, derived from the findings above)
- **Fewer, coarser tools.** Use about 5–7 tools with flat, enum-heavy schemas, for example:
  - `need_code{symbol|path|query}`
  - `need_docs{topic}`
  - `need_logs{source, filter}`
  - `read{path, start, count}`
  - `edit{path, old, new}`
  - `run{task}`
  - `done{}`
  Keep all tools defined at all times (cache-stable) and restrict which are allowed per state with GBNF/JSON-schema grammar, as in Manus's masking.
- **"Ask for more" as a structured request, not free search.** The model emits an `<need kind="code|docs|logs" target="..." why="..."/>` request, and the harness resolves it with a deterministic retriever stack:
  1. Symbol index (LSP / tree-sitter) for exact names.
  2. Ripgrep for literal strings.
  3. Embeddings for conceptual queries.
  The harness returns a budgeted, ranked bundle. This moves query formulation, the step small models do worst, into the harness.
- **Pre-fetch before turn 1.** Seed the context with:
  - The active file and cursor region.
  - Current LSP diagnostics.
  - Definitions of symbols under the cursor, one hop.
  - A personalised repo map ranked toward the active file and recently edited files.
  - Matching Vi language-doc snippets for keywords and builtins in view.
- **Hierarchical summaries.** Build them offline or incrementally on save: per-module summaries, then per-file signature skeletons (as in Agentless and Aider), then raw ranges. The model drills down one level at a time instead of reading whole files.
- **Language docs as a first-class retrievable corpus.** Vi is a new language, so the model knows nothing about it from pretraining. Keep a compact always-pinned "Vi cheat sheet" (syntax plus core builtins, about 1–2k tokens) and retrieve full doc sections on demand by exact keyword or symbol lookup. Embeddings are only a fallback here.
- **Validate tool calls in the harness.** Parse leniently, repair JSON, and on failure re-prompt once with the schema error. SWE-agent's lint-gated edit is the model for this: reject a bad edit and show the reason.
- **Keep KV-cache quantisation conservative** if tool-calling quality matters. This rests on the practitioner claim above, so benchmark it before relying on it.

### Gaps
- I did not retrieve AgentFloor results or any 2026 paper on constrained decoding versus native tool calling accuracy for 7B–32B coder models.
- I found no published SWE-bench numbers for sub-14B models under a lightweight, Agentless-style harness from 2026.

## 4. Handling huge logs and diagnostics

### Takeaway
Use deterministic reduction first: strip noise, anchor on error regexes, and take the tail. Bring in an LLM summariser only if budget allows. A grep+tail hybrid is the best single-shot strategy measured, at a fraction of the tokens of raw or grep-only.

### Cited Findings
- LogDx-CI benchmark (35 real GitHub Actions failures; logs from 27 lines to 200k+, median about 5k; 11 reduction methods):
  - Hybrid grep+tail router scored 0.670 at about 19.8k tokens per case, with near-zero confidently wrong diagnoses.
  - Tail-200 scored 0.614 at about 6.1k tokens, the cheapest reasonable option.
  - Grep alone scored 0.639 but needed about 88k tokens, roughly 4.5× more than the hybrid.
  - In an agent loop, a small-LLM summariser (gpt-5-mini) ranked first at 0.749.
  - A standalone log-compressor (rtk-log) was worst at 0.249, with about 13% confidently wrong answers.
  - Template dedupe and head+tail were not tested.
  - The corpus is small and scores may shift by ±0.02–0.05.
  - [LogDx-CI, arXiv 2605.28876 (2026-05)](https://huggingface.co/papers/2605.28876.md)
- LogSieve argues that classic log compression and dedupe are built for storage, not LLM reasoning. It proposes task-aware filtering of low-information lines, with an embedding classifier at about 97% accuracy. — [LogSieve arXiv 2601.20148 (2026-01)](https://arxiv.org/html/2601.20148)
- LogSage pre-extracts critical error lines and removes noise before root-cause analysis. — [LogSage arXiv 2506.03691 (2025-06)](https://arxiv.org/pdf/2506.03691v1)
- Red Hat's pipeline analyser strips progress-bar noise deterministically, then extracts error signals by regex. It claims 95–98% compression with "virtually 0 signal loss" (self-reported), and argues for code to do structural work and the LLM only for causal reasoning. — [Red Hat Developer (2026-09-29)](https://developers.redhat.com/articles/2026/09/29/how-we-cut-ci-failure-triage-from-hours-to-minutes-using-ai)
- Codex keeps head and tail and drops the middle of long tool outputs. Anthropic recommends `head`/`tail` over loading full data. — [Vaughan (2026-04-16)](https://codex.danielvaughan.com/2026/04/16/codex-cli-context-compaction-tuning-long-sessions/); [Anthropic (2025-09-29)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Keep errors and stack traces in context instead of hiding them. — [Manus (2025-07-18)](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)

### Inferences (proposed pipeline for Vi Studio)
1. Store the full log on disk with a handle. This follows Manus's "restorable compression": only the handle stays in context.
2. Run deterministic cleanup: strip ANSI codes, progress bars and timestamps, then collapse repeated lines or templates into "×N" counts. Dedupe is not benchmarked, but it is cheap and lossless when counts are kept.
3. Anchor on errors: regex-match compiler errors, panics and stack traces, which the Vi compiler controls, so it can emit structured diagnostics (JSON) directly. Keep about ±10 lines around each anchor and the first occurrence of each distinct error.
4. Always add the tail (about 100–200 lines) and a short head (about 20 lines, for command and environment).
5. Cap the bundle at a token budget, for example 4–8k at 32k context, and include a `need_logs{handle, grep|range}` affordance for paging.
6. Prefer structured diagnostics (file:line:col, code, message) from Vi's own compiler and LSP over parsing text. That is the highest-signal, lowest-token "log".

### Gaps
- I found no benchmark of template-based dedupe (for example Drain) for LLM diagnosis.

## 5. Concrete designs: token budgets per section, compaction thresholds, what to pin

### Takeaway
Published systems give anchors to adapt rather than a full budget table:
- Repo map about 1k tokens.
- Instructions under about 200 lines.
- Tool outputs capped around 10KB–12k tokens.
- Keep the last 3–5 tool results in full.
- Sub-agent returns of 1–2k tokens.
- Compaction near 80–95% of the window, keeping user messages verbatim plus about 5 recent files.

For a 32k–128k local model, scale these down and trigger earlier.

### Cited Findings (anchors)
- Repo map default 1k tokens, expanded when no files are in chat. — [Aider](https://aider.chat/docs/repomap.html)
- CLAUDE.md under 200 lines; auto-memory capped at 200 lines / 25KB; path-scoped rules load on demand. — [Claude Code memory docs](https://code.claude.com/docs/en/memory)
- Codex per-tool-output fallback truncation is 10,000 bytes, and user messages retained after compaction are capped at 20,000 tokens. — [lin-guanguo](https://lin-guanguo.github.io/llm-memory-research/codex-context.research/); [compact.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/compact.rs)
- Tool-result clearing triggers at 100k by default (30k in Anthropic's advanced example), keeping the last 3 tool pairs and requiring a `clear_at_least` minimum. — [Claude API context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- Compaction keeps decisions, unresolved bugs and implementation details, plus the 5 most recently accessed files. — [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- SWE-agent keeps only the last 5 observations in full, with 100-line windows and 50-result search caps. — [SWE-agent](https://arxiv.org/html/2405.15793v3)
- Sub-agent summaries run 1,000–2,000 tokens. — [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Summary sections are Task Overview, Current State, Important Discoveries, Next Steps and Context to Preserve. — [Claude API context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- Keep the prefix stable and append-only so the KV cache is reused, which matters a lot for local prefill speed. — [Manus](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)

### Inferences (proposed starting budget for Vi Studio, to be tuned empirically)
These are my proposed numbers, not sourced. They are percentages of the model's window W.

| Section | Pinned? | Budget at W=32k | Budget at W=128k | Notes |
|---|---|---|---|---|
| System prompt + tool schemas | Pinned, cache prefix | ~2k | ~3k | Never changes mid-session (cache) |
| Vi language cheat sheet | Pinned | ~1.5k | ~3k | Retrieve full doc sections on demand |
| Project memory (VI.md / AGENTS.md) | Pinned | ≤1k | ≤2k | Under about 200 lines; path-scoped rules on demand |
| Repo map (ranked toward active file) | Semi-pinned, refreshed per turn at the end | ~1k | ~3–4k | Aider-style; expand when nothing is open |
| Task + plan/todo (recited) | Pinned near the end | ~0.5k | ~1k | Rewritten each step (Manus) |
| Retrieved code bundle | Dynamic | ~8k | ~35k | Skeletons first, then ranges of about 100 lines |
| Retrieved docs bundle | Dynamic | ~2k | ~8k | |
| Diagnostics/logs bundle | Dynamic | ~3k | ~10k | grep+tail hybrid, handle to full log |
| Conversation + recent tool results | Rolling | ~8k | ~40k | Last 3–5 tool results in full; older ones reduced to one-line stubs plus a handle |
| Output reserve | Reserved | ~4k | ~8k | |
| Headroom | — | ~1k | ~15k | Avoid running at the edge (context rot) |

- **Thresholds:**
  - At about 60% of W, clear old tool results to stubs. This is cheap and needs no model call.
  - At about 75–80% of W, run LLM compaction into a fixed-schema summary. Re-attach all user messages verbatim (capped), the 5 most recent files as fresh ranged reads, the todo list and pinned sections.
  - Compact earlier than frontier agents do (they use 80–95%), because small models degrade sooner and local prefill of a new context is slow.
- **Never compact away:**
  - User messages.
  - Unresolved errors and diagnostics (Manus: keep the wrong stuff in).
  - File paths and handles to anything dropped, so it can be restored.
  - The plan.
- **Sub-agents on a local model** can be the same model in a fresh context, given a narrow task ("find where X is defined and summarise in ≤1k tokens"). This keeps exploratory reads out of the main window, at the cost of extra local inference time.
- **Fallback mode for weak models:** if tool-call failures exceed a threshold, switch to an Agentless-style fixed pipeline:
  1. The harness localises (repo map, then skeletons, then ranges).
  2. The model proposes an edit.
  3. The harness compiles and lints.
  4. The harness feeds back diagnostics.

### Gaps
- I found no published per-section token budget table from any vendor. The table above is synthesis and must be validated with Vi Studio's own evals.
- Exact compaction trigger percentages for Claude Code, Cursor and Cline were not confirmed from primary sources this session.
