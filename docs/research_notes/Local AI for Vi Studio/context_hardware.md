# Context Window and Hardware Requirements for a Local LLM Coding Agent (as of December 2026)

Scope: numbers for picking a minimum context window and minimum hardware for Vi Studio's local AI assistant. That assistant has to hold the Vi language reference (10-30k tokens raw), relevant user code, compiler diagnostics, logs and conversation.

Note on the model landscape (Dec 2026): the field has moved past the models named in the brief. Current local coding favourites are Qwen3.6-27B (dense, Apr 2026), Qwen3.6-35B-A3B (MoE, 3B active), Qwen3.5 9B/4B, Devstral Small 2 (24B), Qwen3-Coder-30B-A3B, Qwen3-Coder-Next (80B-A3B), gpt-oss-20b and Gemma 4 26B-A4B — [InsiderLLM guide](https://insiderllm.com/guides/best-local-coding-models-2026/), [KDnuggets](https://www.kdnuggets.com/top-7-coding-models-you-can-run-locally-in-2026). OpenHands now names Qwen3.6-35B-A3B "the first local model to try" — [OpenHands docs](https://docs.openhands.dev/openhands/usage/llms/local-llms). The Qwen3.5/3.6 family uses hybrid attention: 3 linear-attention (Gated DeltaNet) layers to 1 full-attention layer. That cuts KV memory a lot, and it is the most important new fact for this decision.

---

## 1. KV-cache memory per token (fp16 / q8_0 / q4_0) at 32k / 64k / 128k

### Takeaway
KV cost per token now ranges more than 8x across popular models. The hybrid and sliding-window models (Qwen3.6-35B-A3B at about 20 KiB/token, gpt-oss-20b at 24 KiB, Qwen3.6-27B at 64 KiB, Gemma 3 27B at 80 KiB) hold 64k-128k context in 1-10 GiB. Classic full-attention GQA models (Qwen3 8B/14B, Devstral Small 2, GLM-4.5-Air at 144-184 KiB/token) need 5-6 GiB just for 32k at fp16. A q8_0 KV cache roughly halves these numbers.

### Formula
```
KV bytes/token = 2 (K and V) x n_full_attention_layers x n_kv_heads x head_dim x bytes_per_element
bytes_per_element: fp16 = 2;  q8_0 = 34/32 = 1.0625;  q4_0 = 18/32 = 0.5625   (llama.cpp block formats)
=> q8_0 ~ 0.53 x fp16,  q4_0 ~ 0.28 x fp16
Sliding-window layers add a constant: n_swa_layers x window x (2 x n_kv_heads x head_dim x bytes).
Linear-attention (DeltaNet) layers add a constant recurrent state that does not grow with context.
GiB at N tokens = bytes/token x N / 2^30   (32k = 32,768 tokens)
```

### Cited inputs (model configs)
- Qwen3-Coder-30B-A3B: 48 layers, 4 KV heads, head_dim 128, all full attention, max_position_embeddings 262,144 — [config.json](https://huggingface.co/Qwen/Qwen3-Coder-30B-A3B-Instruct/raw/main/config.json)
- gpt-oss-20b: 24 layers that alternate sliding_attention and full_attention (12 of each), 8 KV heads, head_dim 64, sliding_window 128, max 131,072 — [config.json](https://huggingface.co/openai/gpt-oss-20b/raw/main/config.json)
- Qwen3.6-27B: 64 layers with full_attention_interval 4, so 16 full-attention layers; 4 KV heads, head_dim 256; 48 linear layers (48 value heads, key/value dim 128); max 262,144 — [config.json](https://huggingface.co/Qwen/Qwen3.6-27B/raw/main/config.json)
- Qwen3.6-35B-A3B: 40 layers, interval 4, so 10 full-attention layers; 2 KV heads, head_dim 256; 30 linear layers (32 value heads, dim 128, mamba_ssm_dtype float32); max 262,144 — [config.json](https://huggingface.co/Qwen/Qwen3.6-35B-A3B/raw/main/config.json)
- Devstral Small 2 (24B): 40 layers, 8 KV heads, head_dim 128, sliding_window null (all full attention), max 393,216 — [config.json](https://huggingface.co/mistralai/Devstral-Small-2-24B-Instruct-2512/raw/main/config.json)
- Gemma 3 27B: 62 layers, 16 KV heads, head_dim 128, sliding_window 1024, sliding_window_pattern 6 (5 local to 1 global, so 10 global layers), max 131,072 — [config.json (unsloth mirror)](https://huggingface.co/unsloth/gemma-3-27b-it/raw/main/config.json)

### Computed table (per sequence, 32k = 32,768 tokens; GiB)

| Model | Inputs (full-attn L x KVh x hd) | fp16 KiB/tok | fp16 32k / 64k / 128k | q8_0 32k / 64k / 128k | q4_0 32k / 64k / 128k | Constant extra |
|---|---|---|---|---|---|---|
| Qwen3.6-35B-A3B (hybrid) | 10 x 2 x 256 | 20 | 0.63 / 1.25 / 2.5 | 0.33 / 0.66 / 1.33 | 0.18 / 0.35 / 0.70 | DeltaNet state ~60 MiB (30 x 32 x 128 x 128 x 4 B) |
| gpt-oss-20b (SWA 128) | 12 x 8 x 64 | 24 | 0.75 / 1.5 / 3.0 | 0.40 / 0.80 / 1.59 | 0.21 / 0.42 / 0.84 | SWA ~3 MiB (12 x 128 x 2 KiB) |
| Qwen3.6-27B (hybrid) | 16 x 4 x 256 | 64 | 2.0 / 4.0 / 8.0 | 1.06 / 2.13 / 4.25 | 0.56 / 1.13 / 2.25 | DeltaNet state ~150 MiB if fp32 (48 x 48 x 128 x 128 x 4 B) |
| Gemma 3 27B (SWA 1024, 5:1) | 10 x 16 x 128 | 80 | 2.5 / 5.0 / 10.0 | 1.33 / 2.66 / 5.31 | 0.70 / 1.41 / 2.81 | 52 local layers x 1024 tok ~ 416 MiB fp16 |
| Qwen3-Coder-30B-A3B | 48 x 4 x 128 | 96 | 3.0 / 6.0 / 12.0 | 1.59 / 3.19 / 6.38 | 0.84 / 1.69 / 3.38 | none |
| Devstral Small 2 (24B) | 40 x 8 x 128 | 160 | 5.0 / 10.0 / 20.0 | 2.66 / 5.31 / 10.6 | 1.41 / 2.81 / 5.63 | none |

Models where I did not re-fetch the config in this session. These values are from memory of the published configs; check them before relying on them:
- Qwen3-8B (36 x 8 x 128): 144 KiB/tok, so 4.5 / 9 / 18 GiB fp16.
- Qwen3-14B (40 x 8 x 128): 160 KiB/tok, the same as Devstral.
- Gemma 3 12B (8 global layers x 8 x 256, window 1024): 64 KiB/tok, so 2 / 4 / 8 GiB.
- GLM-4.5-Air (46 x 8 x 128): 184 KiB/tok, so 5.75 / 11.5 / 23 GiB.
- Qwen3-Next-80B-A3B / Qwen3-Coder-Next (12 full x 2 x 256): 24 KiB/tok.

### Inferences
- Sliding-window attention only pays off if the runtime implements it. For Gemma 3 27B, treating all 62 layers as full attention would cost about 496 KiB/token (15.5 GiB at 32k) instead of 80 KiB. llama.cpp has a SWA-aware cache, and its `--swa-full` option turns that saving off. Vi Studio should pin a runtime that supports the hybrid and SWA cache types.
- gpt-oss's attention sinks and 128-token window keep its KV tiny, but only 12 layers see the whole context. That tends to hurt long-range recall more than a cheap cache suggests (see section 4).
- A q8_0 KV cache is the practical default. The 3060 build in section 2 runs it at 64k. q4_0 for K is more lossy (inference; I did not find a quality study in this session).
- With hybrid models, the context budget is no longer limited by memory on 12-16 GB GPUs. 128k of KV for Qwen3.6-35B-A3B is about 2.5 GiB fp16.

### Gaps
- I found no direct measurement of quality loss from q8_0 or q4_0 KV in coding tasks.
- I did not verify the Qwen3-8B/14B, Gemma 3 12B, GLM-4.5-Air and Qwen3-Next configs this session.
- llama.cpp's real allocation includes compute buffers (often 0.5-2 GB at large ubatch), which the formula does not cover.

---

## 2. Total memory (weights + KV) and what fits on 8/12/16 GB VRAM and 16/32 GB Macs; MoE expert offload

### Takeaway
An MoE model with 3B active parameters plus `--n-cpu-moe` / `-ncmoe` makes 35B-class coding models usable on 8-12 GB GPUs at 64k context, provided there is about 32 GB of system RAM. Fully on-GPU agent work at 64k starts at 24 GB VRAM for 27-35B models. 16 GB Macs and 8 GB GPUs are limited to roughly 4-9B dense models or heavily offloaded MoE.

### Cited Findings
- Weight sizes (GGUF):
  - Qwen3.6-27B Q4_K_M is 16.8 GB — [InsiderLLM, citing Simon Willison](https://insiderllm.com/guides/best-local-coding-models-2026/)
  - Qwen3.6-35B-A3B: UD-IQ1_M 10 GB, UD-Q3_K_M 16.6 GB, UD-Q4_K_M 22.1 GB, Q8_0 36.9 GB — [InsiderLLM](https://insiderllm.com/guides/best-local-coding-models-2026/)
  - At Q4: Qwen 3.5 9B about 6.6 GB, Qwen 3.5 4B 3.4 GB, Devstral Small 2 about 14 GB, Qwen 2.5 Coder 7B about 5 GB, Qwen3-Coder-Next about 38 GB — [InsiderLLM](https://insiderllm.com/guides/best-local-coding-models-2026/)
- Measured on an RTX 3060 12 GB with 31 GB DDR4 (Xeon E5-2650 v4):
  - Model and settings: Qwen3.6-35B-A3B UD-IQ3_XXS (13.2 GB), `--ctx-size 65536`, q8_0 K/V cache, flash-attn on.
  - Without `-ncmoe` it ran out of memory.
  - `-ncmoe 25`: 7.1 GB VRAM + 7.7 GB RAM, 22.9 tok/s generation.
  - `-ncmoe 35`: 4.5 GB VRAM + 10.7 GB RAM, 19.7 tok/s.
  - Source: [jeanfbrito blog, May/Sep 2026](https://jeanfbrito.github.io/posts/running-qwen3.6-35b-moe-rtx3060-ncmoe/)
- InsiderLLM's own 3060 12 GB run: a Qwen3.x Coder MoE at IQ1_M with llama.cpp `-ncmoe 44` reached 9.14 tok/s using 8.7 GB VRAM at a 4K prompt — [InsiderLLM](https://insiderllm.com/guides/best-local-coding-models-2026/)
- `--n-cpu-moe N` keeps the MoE expert weights of the first N layers in system RAM. Prompt processing is still offloaded to the GPU when batches are large enough — [Hugging Face MoE offload guide](https://huggingface.co/blog/Doctor-Shotgun/llamacpp-moe-offload-guide)
- Reported 8 GB laptop RTX 3070 gains: generation went from 4.02 to 32.82 tok/s with the flag, and prompt processing roughly tripled. An RTX 3070 Ti went from 8.7 to 40+ tok/s — [WindowsForum summary](https://windowsforum.com/news/llama-cpp-n-cpu-moe-run-qwen3-35b-faster-on-8gb-rtx-laptop-gpus.449607/?amp=1), [Medium](https://medium.com/coding-nexus/one-flag-tripled-my-tokens-per-second-on-an-8gb-gpu-238f55d1e3bd). Both are secondary write-ups.
- Tier advice in the InsiderLLM guide:
  - 8 GB: Qwen 3.5 9B for chat; Qwen3.6-35B-A3B only with 64 GB+ system RAM and hybrid offload.
  - 16 GB: Qwen3.6-35B-A3B UD-Q3_K_M.
  - 24 GB: Qwen3.6-27B (~17 GB Q4).
  - Apple: M4 Pro 64 GB runs Qwen3.6-27B "comfortably" on MLX; Qwen3-Coder-Next needs 64 GB+.
  - Source: [InsiderLLM](https://insiderllm.com/guides/best-local-coding-models-2026/)
- OpenHands hardware guidance: "at least 24GB of VRAM" or a Mac with "at least 64GB of unified memory" for quantized variants — [OpenHands docs](https://docs.openhands.dev/openhands/usage/llms/local-llms)
- Cline's RAM guidance: 16-32 GB for small or quantized models, 32-64 GB for mid-size coding models, 64 GB+ for larger models and bigger context windows — [Cline docs](https://docs.cline.bot/running-models-locally/overview.md)

### Inferences (computed: weights + q8_0 KV + ~1 GB buffers)
| Model @ quant | 32k total | 64k total | Fits |
|---|---|---|---|
| Qwen 3.5 9B Q4 (6.6 GB; hybrid, so KV is small) | ~8 GB | ~8.5 GB | 8 GB GPU is tight; fits 12 GB comfortably; 16 GB Mac with nothing else open |
| Qwen3.6-35B-A3B UD-Q4_K_M (22.1 GB + 0.33/0.66 GiB) | ~23.5 GB | ~24 GB | 24 GB GPU (tight); 32 GB Mac is tight because macOS reserves part of unified memory for the GPU limit; 8-12 GB GPU + 32 GB RAM via -ncmoe |
| Qwen3.6-27B Q4_K_M (16.8 GB + 1.1/2.1 GiB) | ~19 GB | ~20 GB | 24 GB GPU; 32 GB Mac (tight) |
| Qwen3-Coder-30B-A3B Q4_K_M (~18.6 GB, unverified + 1.6/3.2 GiB) | ~21 GB | ~23 GB | 24 GB GPU; 12-16 GB GPU via -ncmoe |
| Devstral Small 2 Q4 (~14 GB + 2.7/5.3 GiB) | ~18 GB | ~20 GB | 24 GB GPU; 16 GB only at 16-24k with q8_0 KV |
| gpt-oss-20b (~13 GB MXFP4, unverified + 0.4/0.8 GiB) | ~14.5 GB | ~15 GB | 16 GB GPU; 12 GB with a few layers offloaded |

### Gaps
- I found no systematic table of optimal `-ncmoe` values per VRAM tier. One article says this "has not been systematically benchmarked."
- I found no measured AMD (ROCm/Vulkan) totals.
- macOS's default GPU wired-memory limit, roughly 65-75% of unified memory, is from memory and was not sourced this session.

---

## 3. Prefill and generation speed; how long a 32k prefill takes; prompt caching

### Takeaway
Prefill is the bottleneck for an agent that re-reads a 20-30k-token reference. NVIDIA GPUs from the 3060 up prefill thousands of tokens/s, so a 32k prompt takes seconds to about half a minute. Base M1-M4 Macs prefill 100-220 tok/s on a 7B model, so a cold 32k prompt takes 2.5-5+ minutes. Prompt (prefix) caching is therefore required: keep the Vi reference as a stable prefix so later turns only prefill the new tokens.

### Cited Findings
- llama.cpp CUDA scoreboard (Llama 2 7B Q4_0, pp512 / tg128 t/s, with flash attention) — [llama.cpp #15013](https://github.com/ggml-org/llama.cpp/discussions/15013):

| GPU | pp512 t/s | tg128 t/s |
|---|---|---|
| RTX 3060 12 GB | 2,408 | 77 |
| RTX 4060 Ti 8 GB | 3,803 | 64 |
| RTX 4070 Ti SUPER | 7,612 | 133 |
| RTX 3090 | 5,560 | 162 |
| RTX 4090 | 14,771 | 189 |
| RTX 5090 | 14,970 | 300 |

  There is no plain 4060 or 4070 row, and no AMD rows: AMD results are in separate Vulkan/ROCm threads.
- llama.cpp Apple Silicon (Llama 2 7B Q4_0, pp512 / tg128) — [llama.cpp #4167](https://github.com/ggml-org/llama.cpp/discussions/4167):

| Chip | pp512 t/s | tg128 t/s |
|---|---|---|
| M1 8-core GPU | 118 | 14.2 |
| M1 Pro 16-core | 266 | 36 |
| M1 Max 32-core | 530 | 61 |
| M2 10-core | 180 | 22 |
| M2 Max 38-core | 671 | 66 |
| M3 10-core | 187 | 21 |
| M3 Pro 18-core | 342 | 31 |
| M3 Max 40-core | 760 | 66 |
| M4 10-core | 221 | 24 |
| M4 Pro 20-core | 440 | 51 |
| M4 Max 40-core | 886 | 83 |
| M5 10-core | 723 | 32 |

  The M5 row was run on a newer build, so it is not directly comparable with the other rows.
- Prompt processing is compute-bound and barely changes between quants; generation is bandwidth-bound — [search summary of Mac benchmarks](https://markaicode.com/benchmarks/llamacpp-phi-3-m4-max-throughput-benchmark/) (secondary).
- Real agent-sized models:
  - Qwen3.6-27B Q4_K_M on llama-server at 65K context: 25.57 tok/s generation (Simon Willison's run).
  - RTX 3090 with Qwen3.6-27B UD-Q4_K_XL: 41.8 tok/s.
  - RTX 3090 with Qwen3.6-35B-A3B: 101.7 tok/s at a short prompt, 80.9 tok/s at a long prompt.
  - Source: [InsiderLLM](https://insiderllm.com/guides/best-local-coding-models-2026/)
- MoE offload on a 3060 12 GB at 64k: about 20-23 tok/s generation — [jeanfbrito](https://jeanfbrito.github.io/posts/running-qwen3.6-35b-moe-rtx3060-ncmoe/)

### Inferences (32k cold prefill estimates; my own arithmetic)
These numbers are 32,768 divided by pp512 for a 7B Q4_0 model. That is a best case, because prefill speed falls as context grows: attention cost rises with length. A 3B-active MoE prefills somewhat faster than 7B dense, and 24-27B dense models about 3x slower.
- RTX 4090: ~2-5 s
- RTX 3090: ~6-10 s
- RTX 4060 Ti: ~9-15 s
- RTX 3060: ~14-25 s
- M4 Max: ~40-60 s
- M4 Pro: ~75-120 s
- M5 base: ~45-70 s
- M4 base: ~150-250 s
- M1 base: ~280-450 s
- CPU-only laptops: probably tens of minutes (not sourced; see Gaps)
- With -ncmoe on 8-12 GB, prefill is lower than fully on-GPU; no absolute figures were found.

Design implications:
- Order the agent's prompt so the static part comes first: system prompt, then the Vi reference, then project summary. Only append diagnostics, code and chat after that, so llama.cpp's prompt cache can reuse the prefix (llama-server `cache_prompt`, slot save/restore).
- Hybrid DeltaNet models keep a recurrent state that cannot simply be truncated to an arbitrary prefix. Check how the chosen runtime handles prefix reuse and checkpoints for Qwen3.5/3.6 (unverified; see Gaps).

### Gaps
- I found no sourced CPU-only laptop prefill numbers.
- I found no sourced AMD Vulkan/ROCm numbers.
- I found no direct measured "32k prefill seconds" for current coding models on a 3060 or 4060.
- I did not fetch the llama.cpp server documentation on prompt-cache behaviour for hybrid models this session.

---

## 4. Long-context quality: needle-in-a-haystack vs. real tasks; effective vs. advertised context

### Takeaway
Advertised 128k-262k windows overstate usable context. On tasks that need more than literal string matching, most models lose a large share of their accuracy by 32k. Small local models should be treated as reliable to roughly 16-32k of task-relevant content, so Vi Studio should retrieve and compress context rather than stuff the window.

### Cited Findings
- NoLiMa (LMU Munich / Adobe) tested 13 models that each claim at least 128K context. "At 32K, for instance, 11 models drop below 50% of their strong short-length baselines." GPT-4o fell from 99.3% to 69.7%. The authors attribute the drops to attention struggling when there are no literal matches — [arXiv 2502.05167](https://arxiv.org/abs/2502.05167)
- Chroma's "Context Rot" (July 2025) evaluated 18 models, including Qwen3, GPT-4.1, Claude 4 and Gemini 2.5. Findings:
  - Performance grows less reliable as input length grows, even on simple tasks.
  - More distractors make it worse.
  - Semantic matching degrades more than lexical matching.
  - Needle-in-a-haystack measures only lexical retrieval.
  - The authors recommend "context engineering."
  - Sources: [Chroma report](https://research.trychroma.com/context-rot), [the-decoder](https://the-decoder.com/yet-another-study-finds-that-overloading-llms-with-information-leads-to-worse-results/). Chroma sells retrieval infrastructure, so the framing may be biased — [Cobus Greyling critique](https://cobusgreyling.substack.com/p/llm-context-rot)

### Inferences
- A new-language reference is exactly the non-literal, semantic use case NoLiMa and Context Rot find fragile: the model must apply rules rather than copy strings. Put a compressed, high-signal Vi cheat sheet (≤8-12k tokens) at the start of the prompt. Retrieve detailed sections on demand rather than including the whole 30k raw docs.
- Size the "useful" budget at about half the configured window. Configure 64k and plan on about 32k of working content.

### Gaps
- I did not retrieve RULER, LongBench v2 or Fiction.LiveBench numbers for the Dec-2026 small models (Qwen3.6, Devstral Small 2, gpt-oss-20b).
- I found no published effective-context figures for the hybrid DeltaNet models.

---

## 5. Tool guidance on minimum context for coding agents

### Takeaway
Agent tool vendors converge on 32k as the practical minimum, with about 22k as a hard floor for low-VRAM systems. They also warn that default runtime windows (Ollama's 2k-4k) silently truncate prompts.

### Cited Findings
- OpenHands: LM Studio context "at least 22000 (for lower VRAM systems) or 32768 (recommended)". Ollama: `OLLAMA_CONTEXT_LENGTH` at least 22000, example 32768, and "The default (4096) is way too small." Its SGLang example uses 131072 — [OpenHands docs](https://docs.openhands.dev/openhands/usage/llms/local-llms)
- Ollama's Cline integration guide: "at least 32K tokens" — [Ollama docs](https://docs.ollama.com/integrations/cline). Cline's own guide shows `/set parameter num_ctx 32768` — [Cline Ollama docs](https://docs.cline.bot/provider-config/ollama)
- Cline's local-model guidance:
  - Enable "Use Compact Prompt."
  - "Keep tasks focused (smaller context = faster responses)."
  - Start a new task when the context grows too large.
  - Source: [Cline docs](https://docs.cline.bot/running-models-locally/overview.md)
- If the runtime's window and the agent's window differ, prompts are silently truncated — [LogRocket](https://blog.logrocket.com/cline-ollama-local-ai-agent/)

### Gaps
- I did not fetch Aider, Roo Code or Continue docs this session. Aider's repo-map approach, which sends a compact symbol map instead of whole files, is relevant but unsourced here.

---

## 6. Recommended tiers for Vi Studio (synthesis)

### Takeaway
- Minimum: 32k context on a 4-9B hybrid model (8 GB GPU or 16 GB Mac).
- Recommended: 64k context on Qwen3.6-35B-A3B or a similar 3B-active MoE (12-16 GB GPU + 32 GB RAM, or a 32 GB Mac).
- Best: 128k context on Qwen3.6-27B or 35B-A3B fully on GPU (24-32 GB GPU, or a 48-64 GB+ Mac).

### Cited Findings
- The 32k floor and the 22k hard minimum come from OpenHands, Ollama and Cline (section 5).
- The 64k-on-3060 setup is measured (section 2).
- The 24 GB / 64 GB Mac "comfortable" tier comes from OpenHands and InsiderLLM (section 2).

### Inferences
Token budget for Vi Studio at 32k:
- System prompt and tool schemas: ~3-5k
- Compressed Vi reference: ~8-12k
- Retrieved code (repo map plus relevant files): ~8-10k
- Diagnostics and logs: ~2-4k
- Conversation and output headroom: ~4-6k

That is just enough. 64k leaves room for multi-file edits and long build logs, and it keeps the model below the zone where quality drops (section 4). Projects with hundreds of thousands of lines can never fit, so retrieval and repo-map summarisation are required at every tier.

| Tier | Context (configured) | Model | Hardware | Expected speed (est.) |
|---|---|---|---|---|
| Minimum | 32k, q8_0 KV | Qwen 3.5 9B / 4B (hybrid), or gpt-oss-20b on 16 GB | 8 GB NVIDIA (RTX 4060/3060 Ti) or a 16 GB M-series Mac; 16 GB system RAM | NVIDIA: cold 32k prefill ~15-30 s. Base M1-M4: 2.5-7 min cold, so prompt caching is required. Generation ~15-40 tok/s |
| Recommended | 64k, q8_0 KV | Qwen3.6-35B-A3B (Q3/Q4) or Qwen3-Coder-30B-A3B with -ncmoe; or fully on GPU at 16-24 GB | RTX 3060 12 GB / 4060 Ti 16 GB + 32 GB RAM; or a 32 GB M-series Pro/Max Mac | ~20-25 tok/s measured on 3060 + offload; prefill ~10-40 s cold |
| Best | 128k (use ~64k actively) | Qwen3.6-27B Q4-Q6 or Qwen3.6-35B-A3B Q4-Q8; Qwen3-Coder-Next at 64 GB+ | RTX 3090/4090 (24 GB) or 5090 (32 GB); Mac with 48-64 GB+ (M4 Pro/Max) | 40-100 tok/s generation on 3090; 32k prefill in a few seconds on 4090 |

- Vi Studio should cap the configured context automatically from KV bytes per token (table in section 1) and free VRAM. It should default the KV cache to q8_0 and refuse to run below 22k.
- Hybrid-attention model families (Qwen3.5/3.6, Qwen3-Next) are the best fit for long agent contexts on consumer hardware. Their per-token KV is 3-8x smaller than Qwen3 or Devstral-style full GQA models.

### Gaps
- None of these speeds are measured with a Vi-specific workload.
- Quality on a brand-new language from a compressed in-context reference is untested. Vi Studio should build its own small eval: tasks graded by whether the output compiles, run at 16k, 32k and 64k.
