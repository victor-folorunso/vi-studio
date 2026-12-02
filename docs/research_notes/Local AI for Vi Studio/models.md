# Local Open-Weight Coding / Agentic Models for Vi Studio (as of 2 Dec 2026)

Research date: 2026-12-02. Researcher knowledge cutoff is June 2026, so everything released after mid-2026 (Qwen3.8, Muse Glimmer, Laguna XS 2.1, etc.) is taken only from the web sources cited here. All benchmark numbers are vendor-reported unless stated otherwise. Several search hits were SEO-style "best local LLM" blogs and are flagged as low-confidence.

## Newest releases and dates across families

### Takeaway
Qwen dominates the permissive (Apache-2.0) local tier in 2026: Qwen3.5 (Feb–Mar 2026, 0.8B–397B), Qwen3.6 (27B dense + 35B-A3B MoE, ~April 2026) and Qwen3.8-27B (Aug 2026). The main Apache-2.0 challengers are Google Gemma 4 (Apr 2026), Mistral Devstral Small 2 (24B), Meta Muse Glimmer 30B (Aug 2026) and OpenAI gpt-oss-20b. NVIDIA Nemotron 3 Nano and Poolside Laguna XS 2.1 are alternatives under custom licenses.

### Cited Findings
**Qwen (Alibaba)**
- Qwen3.5 rollout: 397B-A17B in mid-Feb 2026; on 24 Feb 2026 Qwen3.5-27B, 35B-A3B and 122B-A10B; on 2 Mar 2026 dense small models 0.8B, 2B, 4B and 9B (plus Base versions). All are Apache 2.0. — [DeepLearning.AI The Batch](https://www.deeplearning.ai/the-batch/alibabas-latest-flagship-models-are-open-weights-moe-performers-in-sizes-from-less-than-1b-parameters); [VentureBeat](https://venturebeat.com/technology/alibabas-small-open-source-qwen3-5-9b-beats-openais-gpt-oss-120b-and-can-run); [Artificial Analysis, 5 Mar 2026](https://artificialanalysis.ai/articles/qwen3-5-small-models)
- Heise reports that the Qwen3.5 small models in particular "have a strong tendency to get stuck in endless loops" when reasoning mode is on. — [heise](https://heise.de/-11210875)
- Qwen3.6 has two sizes, 27B dense and 35B-A3B MoE, both with MTP variants. The model-card citation says April 2026, and Unsloth NVFP4 quants followed on 10 Jul 2026. — [Qwen3.6-35B-A3B card](https://huggingface.co/Qwen/Qwen3.6-35B-A3B); [Unsloth Qwen3.6 docs](https://unsloth.ai/docs/models/qwen3.6)
- Qwen3.8-27B is a dense 27B vision-language model released in August 2026 (collection updated 13 Aug) under Apache-2.0. Its card shows no other Qwen3.8 sizes (no small or MoE variant), and it compares against Qwen3.7-Plus, which appears to be API-only (not verified). — [Qwen/Qwen3.8-27B](https://huggingface.co/Qwen/Qwen3.8-27B)
- Qwen3-Coder-Next is an 80B MoE (3B active) released Feb 2026, needing about 52 GB at Q4_K_M, with 256K context. — [PromptQuorum (blog, low confidence)](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)

**Google**
- Gemma 4 was released 2 Apr 2026 in four sizes: E2B (~2.3B effective), E4B (~4.5B effective), 26B-A4B MoE (3.8B active) and 31B dense. Edge models have 128K context, larger ones up to 256K. It is **Apache 2.0**, replacing the earlier custom Gemma license. — [Google blog](https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/); [9to5Google](https://9to5google.com/2026/04/02/google-gemma-4/); [eWeek](https://www.eweek.com/news/google-gemma-4-apache-2-open-models/)

**Mistral**
- Devstral Small 2 (24B) scores 68.0% on SWE-bench Verified, has 256K context, accepts image input and is **Apache 2.0**. Devstral 2 (123B) uses a modified MIT license that bars companies with more than $20M monthly revenue without a commercial license. — [Mistral announcement](https://mistral.ai/news/devstral-2-vibe-cli/); [VentureBeat](https://venturebeat.com/ai/mistral-launches-powerful-devstral-2-coding-model-including-open-source); [Vercel](https://vercel.com/ai-gateway/models/devstral-small-2)
- One blog gives 65.8% for Devstral Small 2 on SWE-bench Verified and 384K context in Ollama, which conflicts with Mistral's 68.0% / 256K. — [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)
- Codestral 22B: 32K context, non-Apache terms, described as about two years old. — [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)

**Meta**
- Muse Glimmer 30B is a dense 30B model released 9–10 Aug 2026 (sources disagree on the day), distilled from Muse Spark. It is **Apache 2.0**, a departure from the Llama licenses. Meta positions it for local coding agents and tool invocation, and it is supported in llama.cpp, MLX, Ollama, LM Studio and vLLM. — [InfoQ](https://infoq.com/news/2026/08/meta-muse-glimmer); [Phoronix](https://www.phoronix.com/news/Meta-Muse-Glimmer); [HF blog](https://huggingface.co/blog/muse-glimmer); [LM Studio](https://lmstudio.ai/muse-glimmer)
- Artificial Analysis Coding Index 49.0 (high effort), per OpenRouter. Other AA figures conflict across sources (35 vs 6.3). — [OpenRouter](https://openrouter.ai/meta/muse-glimmer-30b-20260810)

**NVIDIA**
- Nemotron 3 Nano 30B-A3B is a hybrid Mamba-Transformer MoE released Dec 2025. It is fine-tuned on code, tool calling and structured outputs, is evaluated on SWE-Bench, tau-2 and RULER@1M, and NVIDIA claims 2.2x the throughput of gpt-oss-20b and 3.3x that of Qwen3-30B-A3B-Thinking-2507 at 8K/16K. — [arXiv 2512.20848](https://arxiv.org/html/2512.20848v1); [HF blog](https://huggingface.co/blog/nvidia/nemotron-3-nano-efficient-open-intelligent-models)
- A "Nemotron 3.5 Bolt E4B" listing exists in NVIDIA NIM docs. It was not investigated. — [NVIDIA docs](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3_5-bolt-e4b)

**Poolside**
- Laguna XS 2.1 is a 33B MoE (3B active) released 2 Jul 2026 for "long-horizon agentic coding". It has 256K context, 70.9% SWE-bench Verified, ~20 GB at Q4_K_M, and the **OpenMDW-1.1** license. — [PromptQuorum (blog, low confidence)](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)

**Others**
- Kimi K2.6 / K2.7 Code (1T total / 32B active) need 300+ GB and are not runnable on consumer hardware. — [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)
- The April 2026 r/LocalLLaMA megathread (secondhand) called out GLM-5.1 and MiniMax-M2.7 as notable releases. Both are large models. — [DEV / aggregator](https://dev.to/kunal_d6a8fea2309e1571ee7/9-picks-for-the-best-local-model-for-agentic-coding-2026-4a2m)
- gpt-oss-20b is described as a 21B / 3.6B-active MoE needing ~16 GB at Q4, under Apache 2.0. — [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding); [localaimaster](https://localaimaster.com/vram/best-coding-llm-16gb-vram)

### Inferences
- For a commercial IDE that hosts download links, the clean Apache-2.0 set is: Qwen3.5 / 3.6 / 3.8, Gemma 4, Devstral Small 2, Muse Glimmer 30B and gpt-oss-20b. Nemotron (NVIDIA Open Model License), Laguna (OpenMDW) and Devstral 2 (modified MIT with a revenue cap) need legal review.
- 2026 has no clearly newer small (3–9B) Qwen than Qwen3.5 (March). The 2026 "Qwen3.6/3.8" generations focused on 27B–35B.

### Gaps
- Not verified in this pass: DeepSeek 2026 distills/Coder, Microsoft Phi (newer than Phi-4-mini), IBM Granite 4.x, Ai2 OLMo 3, GLM-4.7-Flash / GLM-5 Air variants, MiniMax small models. Searches returned no usable primary data, so it is unknown whether any 2026 release in these families beats Qwen at the same size.
- gpt-oss-20b facts from prior knowledge, not re-verified here: released 5 Aug 2025; 128K context; alternating full / sliding-window (128-token) attention; MXFP4 weights ~13 GB; harmony chat format. Check against [openai.com/index/introducing-gpt-oss](https://openai.com/index/introducing-gpt-oss/) before use.
- The Laguna XS 2.1 figures come only from a blog and need a check against Poolside's model card.

## Size tiers: benchmarks, context, attention, GGUF, memory, speed, license

### Takeaway
- **~3–4B:** Qwen3.5-4B or Gemma 4 E4B.
- **~7–9B:** Qwen3.5-9B, which is strong on tool benchmarks (BFCL-V4 66.1, TAU2 79.1).
- **~12–16B:** there is no standout new release. Gemma 4 E4B/26B-A4B or gpt-oss-20b (~13–16 GB) fill this slot.
- **~20–32B:** Qwen3.6-35B-A3B (fast MoE, 73.4 SWE-V, ~22–23 GB at 4-bit) and Qwen3.8-27B / Qwen3.6-27B (best quality, ~18 GB at 4-bit) are the strongest Apache-2.0 options. Devstral Small 2 and Muse Glimmer are runners-up.
- **64 GB machines:** Qwen3-Coder-Next 80B-A3B (~52 GB Q4).

### Cited Findings
**~3–4B tier**
- Qwen3.5-4B: BFCL-V4 50.3, TAU2-Bench 79.9, VITA-Bench 22.0. The table is from the model card via mirrors. — [Qwen3.5-9B card](https://huggingface.co/QWEN/Qwen3.5-9B)
- Gemma 4 E4B (~4.5B effective) has 128K context and native audio input. — [eWeek](https://www.eweek.com/news/google-gemma-4-apache-2-open-models/)
- Raschka used Gemma 4 E2B as a "can't trivially solve it" baseline on local agent tasks, which suggests the smallest models fail at agentic coding. — [Raschka, 26 Jun 2026](https://sebastianraschka.com/blog/2026/local-open-weight-llms-coding-harnesses.html)
- Older options: Phi-4 Mini 3.8B (~2.5 GB), Qwen3 4B (~4 GB VRAM). — [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)

**~7–9B tier**
- Qwen3.5-9B: BFCL-V4 66.1, TAU2-Bench 79.1, VITA-Bench 29.8, DeepPlanning 18.0. TAU2 was run with Opus-4.5-system-card airline fixes. — [Qwen3.5-9B card](https://huggingface.co/QWEN/Qwen3.5-9B)
- VentureBeat headline: Qwen3.5-9B "beats gpt-oss-120b" on Alibaba's benchmarks. This is vendor framing. — [VentureBeat](https://venturebeat.com/technology/alibabas-small-open-source-qwen3-5-9b-beats-openais-gpt-oss-120b-and-can-run)
- One tester found qwen3:8b outperformed qwen2.5-coder:14b at tool calling, so tool-call training matters more than size or "coder" branding. — [DEV aggregator](https://dev.to/kunal_d6a8fea2309e1571ee7/9-picks-for-the-best-local-model-for-agentic-coding-2026-4a2m)
- Qwen3 8B: ~5 GB VRAM, 20–35 tok/s (hardware unspecified). — [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)

**~12–16B tier**
- Guides recommend gpt-oss-20b for 16 GB machines (21B/3.6B active, ~16 GB at Q4, Apache 2.0). One user found gpt-oss-20b and Devstral "harder to guide and much less reliable as coding agents". — [localaimaster](https://localaimaster.com/vram/best-coding-llm-16gb-vram); [DEV aggregator](https://dev.to/kunal_d6a8fea2309e1571ee7/9-picks-for-the-best-local-model-for-agentic-coding-2026-4a2m)
- One guide mentions a "Gemma 4 12B" for 12–16 GB. This conflicts with Google's announced sizes (E2B/E4B/26B-A4B/31B) and is likely an error. — [DEV aggregator](https://dev.to/kunal_d6a8fea2309e1571ee7/9-picks-for-the-best-local-model-for-agentic-coding-2026-4a2m) vs [Google blog](https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/)

**~20–32B tier (core recommendation)**
- **Qwen3.6-35B-A3B** (Apache-2.0):
  - Benchmarks: SWE-bench Verified 73.4, Multilingual 67.2, Pro 49.5, Terminal-Bench 2.0 51.5, LiveCodeBench v6 80.4, MCPMark 37.0, MCP-Atlas 62.8, TAU3-Bench 67.2.
  - Same-table comparisons: Gemma4-31B SWE-V 52.0 / TB2 42.9; Gemma4-26B-A4B SWE-V 17.4 / TB2 34.2.
  - Context: 262,144 native, 1.01M with YaRN.
  - Architecture: 40 layers as 3 Gated DeltaNet (linear attention) to 1 Gated Attention (16 Q / 2 KV heads). Only 1/4 of layers keep a growing KV cache.
  - The SWE scores used Qwen's internal bash + edit scaffold at 200K context.
  - Source: [HF card](https://huggingface.co/Qwen/Qwen3.6-35B-A3B)
- **Qwen3.6-27B** (dense): SWE-bench Verified 77.2, Pro 53.5, Terminal-Bench 2.0 59.3. — [mirror of card via search](https://huggingface.co/Prince-1/Qwen3.6-27B); [Qwen3.8 card comparison](https://huggingface.co/Qwen/Qwen3.8-27B)
- **Qwen3.8-27B** (dense, Apache-2.0):
  - Benchmarks: Terminal-Bench 2.1 73.0, SWE-bench Pro 61.7, LiveCodeBench v6 90.3, IFBench 79.5, NL2Repo 42.3.
  - Comparison with Qwen3.6-27B: 63.4 / 53.5 / 83.9 / 69.1 / 36.2.
  - Comparison with Opus 4.6 Max: TB2.1 78.2, SWE-Pro 53.4.
  - Not reported on the card: SWE-bench Verified, BFCL and tau2.
  - Context: 262,144 native, 1M with YaRN.
  - Architecture: 64 layers in 16 blocks of 3 Gated DeltaNet + 1 Gated Attention (24 Q / 4 KV heads, head dim 256). It has MTP, and thinking is on by default (`enable_thinking:false` to disable, `reasoning_effort` low / medium / xhigh).
  - Source: [Qwen/Qwen3.8-27B](https://huggingface.co/Qwen/Qwen3.8-27B)
- Qwen3.8-27B needs ~18 GB at Q4_K_M. — [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)
- **Qwen3.6 memory (Unsloth, RAM+VRAM):**

  | Model | 3-bit | 4-bit | 6-bit | 8-bit | BF16 |
  |---|---|---|---|---|---|
  | 27B | 15 GB | 18 GB | 24 GB | 30 GB | 55 GB |
  | 35B-A3B | 17 GB | 23 GB | 30 GB | 38 GB | 70 GB |

  MTP variants add ~1 GB. — [Unsloth docs](https://unsloth.ai/docs/models/qwen3.6)
- A static Q4_K_M of 35B-A3B is about 21.3 GB (mradermacher). — [mradermacher GGUF](https://huggingface.co/mradermacher/Qwen3.6-35B-A3B-GGUF)
- **GGUF availability:**
  - Unsloth: [unsloth/Qwen3.6-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen3.6-35B-A3B-GGUF) and [unsloth/Qwen3.6-27B-GGUF](https://huggingface.co/unsloth/Qwen3.6-27B-GGUF), plus MTP-GGUF.
  - LM Studio community: [lmstudio-community/Qwen3.6-35B-A3B-GGUF](https://huggingface.co/lmstudio-community/Qwen3.6-35B-A3B-GGUF)
  - mradermacher: [mradermacher/Qwen3.6-35B-A3B-GGUF](https://huggingface.co/mradermacher/Qwen3.6-35B-A3B-GGUF)
- **Speed:**
  - RTX 6000 with MTP: 27B ~160 tok/s, 35B-A3B ~240 tok/s.
  - Without MTP: 27B ~140 tok/s (UD-Q2_K_XL), 35B-A3B ~220 tok/s.
  - MTP speedup: ~1.4–2x on dense models, only ~1.15–1.25x on MoE.
  - Source: [Unsloth docs](https://unsloth.ai/docs/models/qwen3.6)
  - On a Mac / DGX Spark, 30B MoE models reach ~40 tok/s, which Raschka calls the practical "sweet spot". — [Raschka](https://sebastianraschka.com/blog/2026/local-open-weight-llms-coding-harnesses.html)
- **Qwen3.6 llama.cpp notes:**
  - Chat-template updates reduce looping and tool-call inconsistencies, and nested-object tool-arg parsing is improved.
  - The `developer` role is supported.
  - CUDA 13.2 can produce gibberish.
  - If output is garbage, try bf16 KV cache (`--cache-type-k bf16 --cache-type-v bf16`).
  - Source: [Unsloth docs](https://unsloth.ai/docs/models/qwen3.6)
- **Devstral Small 2 24B:** 68.0% SWE-V (Mistral), 256K context, Apache 2.0, ~15 GB at Q4_K_M. One guide says the KV-cache headroom is tight on 16 GB. — [Mistral](https://mistral.ai/news/devstral-2-vibe-cli/); [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)
- **Muse Glimmer 30B** (dense, Apache 2.0): AA Coding Index 49.0. SWE-V and TerminalBench numbers exist on NVIDIA's card but could not be reliably parsed. — [OpenRouter](https://openrouter.ai/meta/muse-glimmer-30b-20260810); [NVIDIA model card](https://build.nvidia.com/meta/muse-glimmer-30b/modelcard)
- **Qwen3-Coder 30B-A3B** (older, Apache 2.0): ~19 GB, 256K context. — [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding)

**Larger tier (64 GB machines)**
- Qwen3-Coder-Next 80B-A3B is ~52 GB at Q4_K_M, recommended for 48 GB GPUs or 64 GB Macs. — [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding); [DEV aggregator](https://dev.to/kunal_d6a8fea2309e1571ee7/9-picks-for-the-best-local-model-for-agentic-coding-2026-4a2m)
- Qwen3.6 BF16 sizes (55 / 70 GB) exceed 64 GB machines in practice. 8-bit (30 / 38 GB) fits. — [Unsloth docs](https://unsloth.ai/docs/models/qwen3.6)

### Inferences
- Hybrid linear attention (Gated DeltaNet 3:1) in Qwen3.5/3.6/3.8 means only 1 of every 4 layers keeps a growing KV cache. Combined with few KV heads (2–4), this makes 128K–256K context far cheaper in memory than in pure-GQA models (Devstral, Muse Glimmer dense). That suits an IDE that stuffs Vi documentation into context. Nemotron 3 Nano (Mamba hybrid) has a similar property. Neither was measured in GB per token here.
- Proposed shipping tiers for Vi Studio:

  | Tier | Machine | Model | Approx. download |
  |---|---|---|---|
  | Lite | 8 GB | Qwen3.5-4B | ~3 GB |
  | Standard | 16 GB | Qwen3.5-9B | ~6 GB |
  | Pro | 32 GB | Qwen3.6-35B-A3B | ~22 GB Q4 |
  | Pro-dense | 24 GB GPU | Qwen3.8-27B | ~17–18 GB Q4 |
  | Max | 64 GB | Qwen3-Coder-Next | ~52 GB Q4 |

  Gemma 4 and Devstral Small 2 are the non-Qwen Apache fallbacks. The Qwen3.5 Q4 file sizes are an estimate (not sourced).
- Qwen's self-reported SWE numbers come from its own scaffold. Vi Studio's own tool set will produce different results, so an internal eval is needed.

### Gaps
- No sourced GGUF file sizes for Qwen3.5-4B/9B, Gemma 4 (E4B/26B/31B), Devstral Small 2 Q5/Q8, Muse Glimmer or Nemotron 3 Nano.
- No sourced independent BFCL leaderboard snapshot (Dec 2026), Aider polyglot results or Artificial Analysis rankings for the small models. One mid-2026 article claims Qwen holds ~10 of 13 open-weight slots on BFCL ([d-central / aggregator](https://d-central.tech/local-llm-agent-capability/)), which is unverified.
- No tok/s measurements on mainstream consumer hardware (RTX 4060/4070, M-series 16–32 GB) for the specific models.
- Gemma 4 attention layout (likely sliding-window + global, as in Gemma 3) was not verified.
- Qwen3.5 small-model SWE-bench / LiveCodeBench numbers were not found.

## Evidence on small models learning an unseen language/API from in-context documentation

### Takeaway
Direct evidence is thin. Academic work on low-resource languages and DSLs shows mixed results for in-context learning at the 7–13B scale, and documentation-grounded or constrained generation (retrieval plus grammar rules) beats plain ICL. Vi Studio should pair docs-in-context with retrieval, compiler feedback in the tool loop, and possibly grammar-constrained decoding.

### Cited Findings
- "No Silver Bullet" (arXiv 2501.19085) compared ICL variants against fine-tuning on R and Racket (MultiPL-E). For 7B–13B models results were mixed: ICL was better for R, fine-tuning better for Racket. — [arXiv 2501.19085](https://arxiv.org/html/2501.19085v1)
- DocCGen (arXiv 2406.11925) argues that ICL for DSLs suffers from scarce examples and prompt sensitivity, while enterprises maintain good DSL documentation. It uses rules extracted from documentation to constrain decoding (Ansible-YAML benchmark). — [DocCGen](https://ar5iv.labs.arxiv.org/html/2406.11925)
- CL4SE (arXiv 2602.23047, 2026) benchmarks context learning in software engineering and notes that low-resource languages lack the task-specific context needed for effective demonstrations. — [CL4SE](https://arxiv.org/pdf/2602.23047)
- A survey (arXiv 2410.03981) catalogues evaluation techniques for LLM code generation in low-resource languages and DSLs. — [arXiv 2410.03981](https://arxiv.org/pdf/2410.03981v3)
- Instruction-following proxy: Qwen3.8-27B IFBench 79.5 vs Qwen3.6-27B 69.1. — [Qwen3.8 card](https://huggingface.co/Qwen/Qwen3.8-27B)

### Inferences
- Because Vi is unseen, the tool loop (compile, read the error, fix) is likely to matter more than raw model size. Tool-calling quality (BFCL / TAU / MCP scores) and long-context retrieval are the key selection criteria, ahead of SWE-bench.
- Few-shot Vi examples plus a compact grammar/API reference in the system prompt, combined with a `compile` tool, follows the DocCGen insight. GBNF grammar-constrained output in llama.cpp is an option for small tiers.

### Gaps
- No study found that measures 3–9B 2026 models learning a fully novel language from docs alone. Vi Studio should build its own eval (e.g. 50 Vi tasks with a compiler check) to choose among the tiers.

## Popularity in local coding tools

### Takeaway
As of late 2026, community and blog consensus is: Qwen 27B-class (3.6/3.8) for 24–32 GB, gpt-oss-20b or Devstral Small 2 for 16 GB, and Qwen3-Coder-Next for 64 GB+. 30B-class MoE is the practical sweet spot. No primary Ollama download stats or LM Studio staff-pick list was retrieved.

### Cited Findings
- Guides split picks by memory: 24 GB GPU / 32 GB Mac → Qwen 27B-class; 16 GB → Devstral Small 2 or gpt-oss-20b; 96 GB+ → gpt-oss-120b or Devstral 2. — [Kilo](https://kilo.ai/open-source-models); [PromptQuorum](https://www.promptquorum.com/local-llms/best-local-llms-for-coding); [localaimaster](https://localaimaster.com/vram/best-coding-llm-16gb-vram)
- One 2026 guide: "On 24 to 32 GB, run Qwen3.8-27B", with Muse Glimmer-30B as runner-up. — [DEV aggregator](https://dev.to/kunal_d6a8fea2309e1571ee7/9-picks-for-the-best-local-model-for-agentic-coding-2026-4a2m)
- The April 2026 r/LocalLLaMA megathread opener highlighted Qwen3.5 and Gemma 4 (secondhand summary). — [DEV aggregator](https://dev.to/kunal_d6a8fea2309e1571ee7/9-picks-for-the-best-local-model-for-agentic-coding-2026-4a2m)
- Raschka (Jun 2026) tested local models in Qwen-Code, Codex and Claude Code harnesses. He found harness choice matters a lot (Claude Code used about 2x the tokens of Codex) and called 30B MoE the sweet spot at ~40 tok/s. — [Raschka](https://sebastianraschka.com/blog/2026/local-open-weight-llms-coding-harnesses.html)
- Muse Glimmer and Qwen3.6 are listed in LM Studio, and Qwen3.6 has an lmstudio-community GGUF. — [LM Studio Muse Glimmer](https://lmstudio.ai/muse-glimmer); [lmstudio-community](https://huggingface.co/lmstudio-community/Qwen3.6-35B-A3B-GGUF)
- llama.cpp maintainers published an offline agentic-coding tutorial with llama-server. — [llama.cpp discussion #14758](https://github.com/ggml-org/llama.cpp/discussions/14758)

### Inferences
- Choosing the Qwen family as the default gives the best community support (Unsloth / LM Studio GGUFs, template fixes, llama.cpp support for Gated DeltaNet and MTP), which lowers integration risk for an embedded runtime.

### Gaps
- Ollama library pull counts, LM Studio staff picks for Dec 2026, Continue/Cline official recommendations and a current (Nov–Dec 2026) r/LocalLLaMA consensus thread were not retrieved. The morphllm "Best Ollama Models (November 2026)" page returned HTTP 429.
- Many ranking sources are SEO blogs whose numbers conflict, for example Devstral Small 2 at 65.8 vs 68.0, and a nonexistent "Gemma 4 12B".
