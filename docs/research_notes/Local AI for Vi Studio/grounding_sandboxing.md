# Grounding a Small Local LLM in Vi, and Sandboxing the Vi Studio Agent (as of 2 December 2026)

Evidence legend: **[Strong]** = peer-reviewed or reproducible benchmark results; **[Moderate]** = preprint or vendor engineering write-up with a described method; **[Anecdote]** = blog, community post or vendor claim with no published evaluation. Items marked "(from prior knowledge, not re-fetched this session)" cite well-known papers whose arXiv IDs are stable, but their numbers were not re-checked on 2026-12-02; the report writer should treat those numbers as approximate.

---

## A1. In-context docs vs retrieval vs few-shot for a language the model has never seen

### Takeaway
For small models (about 1B to 14B), in-context help (few-shot examples, docs) always helps a little, but fine-tuning or continued pretraining helps more. Large models get more out of in-context help. For a brand-new language, a few compact, correct examples that cover the syntax beat long prose docs. Retrieval over docs plus code examples, and a tool that runs the code to check it, is the pattern recent papers use for new languages.

### Cited Findings
- **[Strong]** "No Silver Bullet" (Giagnorio, Martin-Lopez, Bavota; arXiv 31 Jan 2025; ICPC 2025) compared fine-tuning, three in-context learning variants (e.g. few-shot examples showing language features), and a translation pre-training objective on R and Racket across six LLMs. Fine-tuning is usually best for smaller LLMs. In-context learning becomes more effective as models grow and is a "safe and cheap bet" that always helps. Very large models can do worse after fine-tuning on small data. — [arXiv 2501.19085](https://arxiv.org/abs/2501.19085)
- **[Moderate]** "No Resource, No Benchmarks, No Problem?" (same authors; arXiv 15 June 2026; accepted at IEEE TSE) studies two recent languages with almost no training data. Further pretraining gives the largest gains. Applying it directly to instruction-tuned models harms instruction following. Their fix: continue pretraining the *base* model, then transfer instruction-following via a weight-diff from the instruct model. — [arXiv 2606.16827](https://arxiv.org/abs/2606.16827). A search-result summary (not verified in the full text) says the languages include MoonBit. It also says the best in-context result (o3-mini) was slightly better than fine-tuned Qwen3-32B-Instruct, that fine-tuning beats in-context learning for the same model, and that only about 0.5M fine-tuning tokens and 13.7M pretraining tokens of MoonBit existed. — [HF paper page](https://huggingface.co/papers/2606.16827.md)
- **[Moderate]** Cangjie (Huawei's new language) work uses retrieval over the official docs, plus an agent that explores the docs and checks its code by running it. The benchmark covers generation, translation and repair. — [arXiv 2602.06976](https://arxiv.org/pdf/2602.06976); CangjieBench's retrieval setting feeds official docs and code snippets in as few-shot guidance — [arXiv 2603.14501](https://arxiv.org/html/2603.14501v1)
- **[Moderate]** Bridge-Coder builds a "bridge" dataset from high-resource-language code so the model can use in-context learning to answer in low-resource languages. — [arXiv 2410.18957](https://arxiv.org/html/2410.18957v1)
- **[Strong]** A survey of LLM code generation for low-resource languages and DSLs (accepted at ACM TOSEM) is the reference literature review. — [arXiv 2410.03981](https://arxiv.org/html/2410.03981v3)
- **[Strong]** DocPrompting (Zhou et al., ICLR 2023) retrieves relevant doc pages and conditions code generation on them. It improved results for unseen functions and libraries on CoNaLa and a shell-command (tldr) benchmark. Retrieving docs helps most when the APIs were never seen in training. — [arXiv 2207.05987](https://arxiv.org/abs/2207.05987) (from prior knowledge, not re-fetched this session)
- **[Strong]** MTOB, "Machine Translation from One Book" (Tanzer et al., ICLR 2024), tests learning a language (Kalamang) only from a grammar book, a word list and example sentences. Retrieval-augmented baselines fell well short of a human learner. — [arXiv 2309.16575](https://arxiv.org/abs/2309.16575) (from prior knowledge). Gemini 1.5 (Feb–Mar 2024) put the whole book (about 250k tokens) in context and reported Kalamang translation close to a human learner using the same materials. — [arXiv 2403.05530](https://arxiv.org/abs/2403.05530) (from prior knowledge). This relies on a frontier model with a 1M-token context. Small local models do not get this benefit.
- **[Moderate]** MoonBit (a language designed with LLMs in mind) argues for a "flattened" syntax that can be generated top to bottom without going back to edit nested code, and for a sampler that checks each token for syntax and obvious type errors. — [LLM4Code 2024 paper](https://llm4code.github.io/assets/pdf/papers/7.pdf); [MoonBit AI blog](https://www.moonbitlang.com/blog/moonbit-ai)

### Inferences
- For Vi Studio on a small local model: put a compact Vi "cheat sheet" (grammar summary plus about 5–15 canonical, compiler-checked examples covering each construct) in every prompt. Retrieve further examples and doc sections using the user's request and the compiler's error codes. Do not rely on long prose docs; the long-context results come from frontier models.
- Vi compiles to React Native. A "bridge" in the Bridge-Coder style is natural for Vi: show Vi side by side with the equivalent TSX, so the model can carry over what it already knows about React Native.
- Because Vi is designed by the team, the MoonBit lesson applies: syntax that can be written top to bottom, with few ways to say the same thing, makes both generation and constraints easier.

### Gaps
- No published study (as of December 2026) measures a declarative UI DSL with significant indentation on small local models specifically.
- Exact numbers for the 2026 no-resource paper (which models, by how much) were not in the abstract; check the full PDF.

---

## A2. Compiler-in-the-loop self-repair

### Takeaway
Feeding real compiler or test feedback back to the model helps, but the gains are modest once the extra compute is counted. The quality of the feedback is the bottleneck. Most of the gain comes in the first 1–3 rounds. Exact, specific diagnostics (from the compiler, not the model's own critique) are what make repair work, especially for small models.

### Cited Findings
- **[Strong]** "Is Self-Repair a Silver Bullet for Code Generation?" (Olausson et al., ICLR 2024) tested Code Llama, GPT-3.5 and GPT-4 on HumanEval and APPS. Counting the cost of repair, gains are "often modest, vary significantly between subsets of the data, and are sometimes not present at all." Self-repair is limited by how well the model critiques its own code. A stronger model's feedback, or human feedback, greatly increased repair success (up to +57% repair success with human feedback in a small study). — [arXiv 2306.09896](https://arxiv.org/abs/2306.09896); [ICLR 2024 proceedings](https://proceedings.iclr.cc/paper_files/paper/2024/hash/9ddc141bdbf9d1db510cefff56c586ad-Abstract-Conference.html)
- **[Moderate]** A 2026 systematic review and controlled re-run of code-quality techniques repeats that the comparison should be budget-matched against simply sampling more answers, and that feedback quality is the bottleneck. — [arXiv 2610.38977](https://arxiv.org/pdf/2610.38977)
- **[Strong]** Self-Debugging (Chen et al., ICLR 2024) has the model explain its code and react to execution results. It improved results on Spider, TransCoder and MBPP, with the largest gains when unit-test or execution feedback was available. — [arXiv 2304.05128](https://arxiv.org/abs/2304.05128) (from prior knowledge; the reported gains are roughly up to about 12 points on some tasks)
- **[Strong]** LDB (Zhong et al., ACL Findings 2024) splits programs into basic blocks and feeds intermediate variable values from a debugger into the repair prompt, beating earlier debugging baselines. — [arXiv 2402.16906](https://arxiv.org/abs/2402.16906) (from prior knowledge)
- **[Strong]** Reflexion (Shinn et al., NeurIPS 2023) stores written reflections on failures between attempts. — [arXiv 2303.11366](https://arxiv.org/abs/2303.11366) (from prior knowledge)
- **[Moderate]** Cangjie agent: an agent that checks its code by compiling and running it is the central design for a language with very little training data. — [arXiv 2602.06976](https://arxiv.org/pdf/2602.06976)

### Inferences
- Vi Studio already has the key ingredient: a deterministic TypeScript compiler with diagnostics. This is the "external, high-quality feedback" that Olausson finds necessary. Do not ask the small model to critique itself; give it the compiler's output.
- Diagnostic formatting best practices (no single paper gives these; they follow from the findings above): one diagnostic per line with a stable code (e.g. `VI1023`), line:column, the offending source line with a caret, the expected-versus-found tokens or types, and a short fix hint with a link to a doc snippet. Retrieve the matching doc section or example by error code. Send only the first few errors (later errors are often caused by the first).
- Cap the loop at about 3 rounds, then fall back: sample a fresh answer, show the user the remaining error, or escalate. This matches the finding that more repair rounds give less benefit than spending the same compute on new samples.
- Cheap pass/fail checks (compile, then render a headless preview or run a snapshot test) also let you generate N candidates and keep the first that compiles.

### Gaps
- No solid published curve of "success rate by repair round" for small models on a DSL; the 3-round cap is a judgment call, not a measured result.

---

## A3. Grammar-constrained decoding for Vi syntax

### Takeaway
Constraints that guarantee valid syntax and types cut compile errors sharply. Type constraints matter more than syntax constraints, because most compile errors in generated typed code are type errors. Pitfalls: constraints can lower answer quality (the "format tax"), the way text is split into tokens matters, and plain context-free grammar engines such as GBNF cannot express significant indentation without a custom lexer.

### Cited Findings
- **[Strong]** Type-Constrained Code Generation (Mündler et al., PLDI 2025) constrains decoding to well-typed TypeScript using prefix automata. Compile errors dropped by more than half on HumanEval (v1). A later abstract reports a 70.9% average reduction across synthesis, translation and repair, and +16.2% functional correctness, for models from about 2B to 34B. On average, 94% of compile errors were type-check failures and only about 6% were syntax errors. The code is public (eth-sri/type-constrained-code-generation). — [arXiv 2504.09246](https://arxiv.org/abs/2504.09246); [PLDI 2025](https://pldi25.sigplan.org/details/pldi-2025-papers/25/Type-Aware-Constraining-for-LLM-Code-Generation)
- **[Strong]** Monitor-Guided Decoding (Agrawal et al., NeurIPS 2023) queries a language server through a "monitor" during decoding and masks tokens that are not valid identifiers or members at that point. Small models (e.g. SantaCoder-1.1B) with MGD reached higher compile rates than much larger models without it. — [arXiv 2306.10763](https://arxiv.org/abs/2306.10763) (from prior knowledge)
- **[Strong]** SynCode (Ugare et al., 2024) does grammar-constrained decoding with a DFA mask store over the LR(1)/LALR grammar. It handles Python's indentation with a custom lexer and indentation tracking, and reports large drops in syntax errors for Python and Go. — [arXiv 2403.01632](https://arxiv.org/abs/2403.01632) (from prior knowledge)
- **[Strong]** XGrammar (Dong et al., 2024; MLSys 2025) is a fast engine for context-free grammars that precomputes which tokens are valid regardless of context. It is the default structured-output backend in vLLM/SGLang and was ported to other runtimes. — [arXiv 2411.15100](https://arxiv.org/abs/2411.15100) (from prior knowledge)
- **[Strong]** Grammar-Aligned Decoding (Park et al., NeurIPS 2024) shows that simple token masking distorts the model's output distribution (it changes which outputs are likely, not just which are allowed), and offers a correction. — [arXiv 2405.21047](https://arxiv.org/abs/2405.21047) (from prior knowledge)
- **[Moderate]** "The Hidden Cost of Structure" (Schall & de Melo, RANLP 2025): constrained decoding pushes models toward lower-confidence outputs, and instruction tuning may weaken structured-output ability. — [ACL Anthology 2025.ranlp-1.124](https://aclanthology.org/2025.ranlp-1.124)
- **[Moderate]** "Lost in Space" (Hamilton & Mimno, 2025): grammar-based token sampling can unpredictably lower downstream performance, and the choice of whitespace and token set changes results. Fixes mostly help smaller models. — [arXiv 2502.14969](https://arxiv.org/html/2502.14969v2). This is directly relevant to indentation: how whitespace tokens are allowed under a grammar matters.
- **[Moderate]** JSONSchemaBench (2025) evaluates constrained-decoding engines on efficiency, coverage and quality. A NeurIPS 2025 study found popular implementations covering as little as 50% of real-world JSON schemas. — [arXiv 2501.10868](https://arxiv.org/html/2501.10868v3); [NeurIPS 2025](https://neurips.cc/virtual/2025/loc/san-diego/131662)
- **[Moderate]** "Format Tax" (2026 preprint) measures the accuracy gap between free-form and format-constrained output, and notes that grammar masking is short-sighted: it only blocks tokens that would *immediately* break the grammar. — [arXiv 2604.03616](https://arxiv.org/pdf/2604.03616)
- **[Strong]** "Let Me Speak Freely?" (Tam et al., EMNLP 2024 industry track): strict format restrictions lowered reasoning performance. — [arXiv 2408.02442](https://arxiv.org/abs/2408.02442) (from prior knowledge)
- **[Anecdote]** MoonBit's per-token syntax and type sampler reportedly improved compile rate at about 3% performance cost (secondary Chinese-language report). — [MoonBit AI blog](https://www.moonbitlang.com/blog/moonbit-ai); [LLM4Code paper](https://llm4code.github.io/assets/pdf/papers/7.pdf)

### Inferences
- Indentation: llama.cpp's GBNF is context-free and has no INDENT/DEDENT tokens, so it cannot strictly enforce matching indentation levels. Options: (1) a GBNF grammar that checks only line-level structure (keywords, props, values) and allows any indentation, with the Vi compiler catching indentation errors; (2) a custom sampler using llama.cpp's sampler API that tracks an indentation stack like SynCode; (3) restrict indentation to a fixed unit (e.g. multiples of 2 spaces) and nest a bounded depth in the grammar.
- Least risky design for quality: generate freely (or with a light grammar), then compile, then repair. Turn on hard constraints only for short, high-risk parts (component names, prop names, enum values) using the language service's completion lists, Monitor-Guided-Decoding style. This gets most of the "94% are type errors" benefit while limiting the format tax.
- Allow "thinking" or a plan in free text before the constrained Vi block, since constraints during reasoning lower quality.

### Gaps
- No published benchmark of grammar constraints for indentation-based DSLs in llama.cpp specifically.

---

## A4. Fine-tuning / LoRA a small model on Vi

### Takeaway
For small models, fine-tuning on even a modest amount of correct Vi gives larger gains than prompting alone. The best 2026 evidence favors continued pretraining of a base model plus a transfer of instruction-following. Training data can be generated: a teacher model writes Vi, and the Vi compiler filters it. Shipping a LoRA adapter as a separate GGUF next to a base model is supported in llama.cpp. Merging the adapter into a single quantized model is the simpler shipping option.

### Cited Findings
- **[Strong]** Fine-tuning is usually the best choice for smaller LLMs on low-resource languages; very large models can get worse with too little data. — [arXiv 2501.19085](https://arxiv.org/abs/2501.19085)
- **[Moderate]** For languages with almost no training data, further pretraining gives the largest gains. Do it on the base model and transfer instruction-following via a weight-diff, since applying it directly to an instruct model harms instruction following. — [arXiv 2606.16827](https://arxiv.org/abs/2606.16827)
- **[Moderate]** MoonBit data scale cited in that work: about 13.7M pretraining tokens and about 0.5M fine-tuning tokens. A fine-tuned 32B model was roughly on par with o3-mini prompted in context (from the search summary, not verified in the full text). — [HF paper page](https://huggingface.co/papers/2606.16827.md)
- **[Moderate]** llama.cpp: any Hugging Face PEFT LoRA adapter can be converted to GGUF with `convert_lora_to_gguf.py` and loaded alongside a GGUF base model. In `llama-server`, `--lora` can be repeated, `--lora-init-without-apply` loads adapters without applying them, and a `POST /lora-adapters` endpoint changes adapter scales at runtime. — [HF blog "GGUF-my-LoRA" (ngxson)](https://huggingface.co/blog/ngxson/gguf-my-lora); [llama.cpp discussion #10123](https://github.com/ggml-org/llama.cpp/discussions/10123)
- **[Anecdote]** Per-request switching between adapters on a server handling several requests at once has had problems. — [llama.cpp issue #10374](https://github.com/ggml-org/llama.cpp/issues/10374). The `export-lora` tool can merge an adapter into the base model. — [export-lora.cpp source](https://sources.debian.org/src/llama.cpp/6641%2Bdfsg-1/tools/export-lora/export-lora.cpp)
- Domain examples: VerilogEval / RTLCoder for Verilog, DeepSeek-Prover for Lean, and the MoonBit / Cangjie work show the pattern of synthetic data plus compiler or prover filtering. The specific numbers for Verilog, Lean, Ballerina and Julia were **not verified this session** (see Gaps).

### Inferences
- Data recipe for Vi: (1) write a Vi grammar and component catalog; (2) have a strong teacher model (cloud, during development only) translate many React Native screens (TSX) into Vi, and generate instruction-and-answer pairs; (3) keep only samples that compile with the Vi compiler, and optionally render without errors; (4) train a LoRA on a 1.5B–8B code model. Based on the MoonBit scale above, a first adapter can likely be trained on about 1–10M tokens of compiler-checked Vi. This is an estimate, not a measured requirement.
- Cost: a LoRA on a 7B model at this data size runs in hours on a single consumer or rented GPU (rough industry knowledge, not sourced here).
- Shipping: a separate GGUF adapter (typically tens to a few hundred MB) lets Vi Studio update the "Vi knowledge" without re-downloading the base model. Merging gives one file and avoids runtime-adapter edge cases. Either works with one local user and one adapter.
- Fine-tuning complements, not replaces, the compiler loop and the in-context cheat sheet. The language changes over time, and the cheat sheet plus retrieval cover new features until the next adapter is trained.

### Gaps
- Verified numbers for Verilog (RTLCoder, VerilogEval), Lean (DeepSeek-Prover), Ballerina and Julia fine-tunes were not fetched in this session.
- No source gives a validated minimum dataset size for a *declarative UI* DSL.

---

## A5. Language-server-guided generation

### Takeaway
Using the language service's completions and types to restrict which tokens are allowed is well supported by research (Monitor-Guided Decoding; type-constrained decoding). The cheaper option is to put language-service facts into the prompt, which needs no changes to the model runtime.

### Cited Findings
- **[Strong]** Monitor-Guided Decoding: a language-server "monitor" restricts tokens at identifier and member positions, raising compile rates; small models with MGD beat larger ones without it. — [arXiv 2306.10763](https://arxiv.org/abs/2306.10763) (from prior knowledge)
- **[Strong]** Type-constrained decoding for TypeScript: 70.9% fewer compile errors on average, +16.2% functional correctness. — [arXiv 2504.09246](https://arxiv.org/abs/2504.09246)
- **[Moderate]** MoonBit runs a type-aware sampler inside its AI assistant. — [MoonBit AI blog](https://www.moonbitlang.com/blog/moonbit-ai)

### Inferences
- Two levels for Vi Studio: (1) **Prompt-level (do first):** before generating, query the language service for the components, props and types in scope at the cursor, and put them in the prompt. (2) **Decode-level (later):** at component-name, prop-name and enum-value positions, build a llama.cpp grammar on the fly (or a custom sampler) from the completion list. This is a small, high-value grammar that avoids the indentation problem.

### Gaps
- No off-the-shelf MGD integration for llama.cpp was found; it would need custom sampler code.

---

## B. Sandboxing a local coding agent to one project folder

### Takeaway
Use defense in depth: (1) a tool layer that only lets the agent touch paths inside the project root, after resolving the real path, and with handle-based checks against symlinks and junctions; (2) an OS-level sandbox for any process the agent starts; (3) a small allowlist of commands and no network by default; (4) user approval for anything outside these limits. Treat every file, log and doc the agent reads as possibly hostile, because prompt injection is unsolved.

### Cited Findings

**Tool-layer path checks and pitfalls**
- **[Strong]** CVE-2025-54794: Claude Code (before 0.2.111) had a path-restriction bypass (CWE-22). Validation used **prefix matching instead of canonical path comparison**, so a sibling folder such as `/project-evil` matched `/project`. The issue was reportedly exploitable through prompt injection. — [NVD](https://nvd.nist.gov/vuln/detail/CVE-2025-54794); [GitLab advisory](https://advisories.gitlab.com/pkg/npm/@anthropic-ai/claude-code/CVE-2025-54794/); [Cymulate write-up (with CVE-2025-54795 command injection)](https://www.cymulate.com/blog/cve-2025-547954-54795-claude-inverseprompt/)
- **[Strong]** CWE-1386 covers opening a path that resolves through a Windows junction or mount point to a location outside the intended area. Checks must happen at the same moment as the file operation, or a time-of-check/time-of-use bug (CWE-367) results. — [CWE-1386](https://cwe.mitre.org/data/definitions/1386.html)
- **[Moderate]** A standard Windows user can create a junction on any directory they own, and oplocks can be used to win the race between check and use. — [Calif.io RedSun research](https://calif.io/research/redsun). Microsoft's RedirectionGuard (June 2025) mitigates unsafe junction traversal only in some cases. — [MSRC blog](https://www.microsoft.com/en-us/msrc/blog/2025/06/redirectionguard-mitigating-unsafe-junction-traversal-in-windows)
- **[Strong]** Historic Windows sandbox escapes through reparse points: e.g. CVE-2019-1170. — [NVD CVE-2019-1170](https://nvd.nist.gov/vuln/detail/CVE-2019-1170)

**OS sandboxes**
- **[Moderate]** Claude Code's sandbox (documentation checked December 2026): macOS uses Seatbelt; Linux and WSL2 use bubblewrap plus a network namespace and a `socat` proxy, with an optional seccomp filter. **Native Windows is not supported (commands run unsandboxed; use WSL2)**. `failIfUnavailable` can make it refuse to start without a sandbox. By default, writes are limited to the working directory, temp and added directories, with protected paths such as `.claude/settings*`, `.bashrc` and `.git/hooks`. Reads cover most of the machine, including `~/.ssh`, unless `denyRead` is set. Network traffic goes through a proxy with an allowlist that starts empty. It is off by default. A `dangerouslyDisableSandbox` retry exists and can be disabled with `allowUnsandboxedCommands: false`. — [Claude Code sandboxing docs](https://code.claude.com/docs/en/sandboxing)
- **[Moderate]** Codex Windows sandbox (OpenAI engineering post, 13 May 2026): Windows lacks a built-in equivalent of Seatbelt or bubblewrap. The first, unelevated version used write-restricted tokens with a synthetic `sandbox-write` SID that is granted write access to the workspace and explicitly denied write access to `.git`, `.codex` and `.agents`. Its network blocking was only advisory (dead proxy, stub scripts) and could be bypassed. The current elevated version creates two local users (`CodexSandboxOffline` with outbound traffic blocked by the firewall, and `CodexSandboxOnline`), uses restricted tokens, stores credentials with DPAPI, grants best-effort read ACLs, and uses a separate helper `.exe` for setup and for launching commands. It needs admin rights once during setup. **AppContainer was rejected** (built for apps with narrow, known needs, not shells, git and build tools). Windows Sandbox was rejected (too heavy, not on Windows Home), and so were integrity labels (too broad a trust change). Job objects are not mentioned. — [OpenAI: Building the Codex Windows sandbox](https://openai.com/index/building-codex-windows-sandbox/); [Codex Windows docs](https://developers.openai.com/codex/windows); [Codex sandboxing concepts](https://developers.openai.com/codex/concepts/sandboxing.md)
- **[Strong]** Linux Landlock (mainline since kernel 5.13) lets an unprivileged process restrict its own filesystem access, and in newer kernels network ports, for itself and its children. — [kernel.org Landlock docs](https://docs.kernel.org/userspace-api/landlock.html) (from prior knowledge, not re-fetched)

**Prompt injection and too much agent autonomy**
- **[Moderate]** Simon Willison's "lethal trifecta" (16 June 2025): private data, plus exposure to untrusted content, plus a way to communicate externally, makes an agent exploitable. Models follow instructions in whatever text reaches them, and the only dependable defense is to avoid having all three at once. — [simonwillison.net](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/)
- **[Moderate]** Martin Fowler's site: no agentic AI system is currently secure against these attacks. — [Agentic AI and Security](https://martinfowler.com/articles/agentic-ai-security.html)
- **[Strong]** OWASP Top 10 for LLM Applications 2025: LLM01 Prompt Injection (including indirect injection through files and web content) and LLM06 Excessive Agency (too much functionality, permission or autonomy). — [OWASP LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/); [OWASP LLM06](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/) (from prior knowledge)

### Inferences (design for Vi Studio, Windows-first)
1. **The tool layer is the main boundary.** The agent gets no raw shell. It gets typed tools only: `readFile`, `writeFile`, `listDir`, `compile`, `preview`, `runTests`. Every path goes through one `resolveInsideProject()` function that: rejects absolute paths, drive letters, UNC paths and `\\?\` / `\\.\` device paths, alternate data streams (`:`), and reserved names (CON, NUL, ...); joins the path to the root and normalizes it; opens a handle and calls `GetFinalPathNameByHandleW` (Node: `fs.realpath.native`) on the result; then compares *path components* case-insensitively against the real path of the root, never a raw string prefix (the CVE-2025-54794 lesson). Refuse to follow, or to create, symlinks, junctions and hard links, and ideally check reparse attributes on every path component. Do the write through the same verified handle, or write to a temp file in the root and rename, to avoid time-of-check/time-of-use races.
2. **Protected paths inside the project** (as in Codex and Claude Code): writes denied to `.git/`, the Vi Studio config folder, and any hook or script that would later run outside the sandbox.
3. **Processes:** the compiler and language service run in-process, so they need no shell. If the agent must run `npm` or Expo, use a fixed allowlist of commands with fixed arguments, launched in a Windows job object (kill on close, process limits) under a restricted token or low-privilege user with write ACLs only on the project, following Codex's elevated design. No network by default; allow it per request (e.g. `npm install`) only with user approval.
4. **Approvals:** show a diff for every multi-file edit; the user approves deletes, renames outside `src/`, dependency changes and any command. One approval covers one action, never a general category.
5. **Prompt injection:** project files, compiler output, node_modules READMEs and logs are untrusted data. A local, offline model with no network tool breaks the trifecta's "communicate externally" leg. Keep it broken: no web fetch, no rendering remote URLs or images in agent output, no clipboard or env-var reading.

### Gaps
- No public, tested Windows sandbox library for Electron or Node apps equivalent to Seatbelt or Landlock was found; Codex's is the most detailed public design (Rust, Apache-2.0 open source), but reuse was not evaluated.
- Whether `GetFinalPathNameByHandle` plus handle-based writes fully closes junction races in Node on Windows was not confirmed by a primary Microsoft source this session.
- macOS Seatbelt details (`sandbox-exec` is deprecated but still used by Codex and Claude Code) were not re-fetched.
