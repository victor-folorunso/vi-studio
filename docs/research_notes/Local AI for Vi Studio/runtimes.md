# Local LLM inference runtimes for Vi Studio (Tauri 2, Windows/macOS/Linux), as of 2 Dec 2026

Scope note: about 19 searches and fetches, run on 2026-12-02. Several primary pages could not be fetched: the llama.cpp server README returned 503, the onnxruntime-genai GitHub repo returned 404 (it may have moved), and the jan.ai doc redirected and was then fetched. Anything marked "prior knowledge" was not re-checked in this session and should be confirmed before it is relied on.

## 1. Which runtime candidates are viable, and what are their status, license and cadence?

### Takeaway
llama.cpp, run as a `llama-server` sidecar, is the strongest default. It is MIT-licensed, ships a new build almost every day with prebuilt binaries for every GPU vendor, offers the widest feature set, and is the engine Jan, LM Studio and (again) Ollama build on. mistral.rs (MIT, pure Rust) is the main alternative that can be embedded in-process. Ollama, ONNX Runtime GenAI, Transformers.js, candle and LM Studio's engine each have serious drawbacks for this use.

### Cited Findings
**llama.cpp**
- The latest release on 2026-12-02 is **b12921**, a pre-release published that day. Releases are numbered builds that come out almost daily. On 2026-09-30 the latest Windows build was around b11292, so roughly 1,600 builds appeared in two months — [GitHub releases](https://github.com/ggml-org/llama.cpp/releases); [knightli b9196, May 2026](https://knightli.com/en/2026/05/18/llama-cpp-windows-cuda-vulkan-gguf/); [agenticwire](https://www.agenticwire.news/article/llama-cpp-windows)
- `winget install llama.cpp` installs the Vulkan x64 build — [agenticwire](https://www.agenticwire.news/article/llama-cpp-windows)

**Rust bindings for llama.cpp (`llama-cpp-2`)**
- `llama-cpp-2` (utilityai/llama-cpp-rs) is at 0.1.150 or later. Its docs say it "does not attempt to create a stable API" because llama.cpp moves fast, so pin an exact version. The sys crate's version tracks the wrapper's. It has a `cuda` feature, and 0.1.143 exposes an OpenAI-compatible tool-calling flow — [docs.rs 0.1.150](https://docs.rs/crate/llama-cpp-2/0.1.150/source/Cargo.toml.orig); [docs.rs latest](https://docs.rs/crate/llama-cpp-2/latest)

**Ollama**
- Ollama is MIT-licensed — [privacytools](https://www.privacytools.io/app/ollama); [pkg.go.dev](https://pkg.go.dev/github.com/ollama/ollama@v0.15.3)
- Sources disagree on Ollama's engine:
  - From 0.7 (mid-2025) Ollama moved to its own engine built on ggml rather than on llama.cpp — [habr](https://habr.com/ru/post/910576); [sleepingrobots, critical](https://sleepingrobots.com/dreams/stop-using-ollama/)
  - Ollama's own blog says **0.30** improves performance and GGUF compatibility "through llama.cpp", alongside an MLX engine on Apple Silicon — [Ollama blog](https://ollama.com/blog/improved-performance-and-model-support-with-gguf)
  - One secondary report says 0.30 drops the custom GGML fork for a direct dependency on llama.cpp — [aiweekly](https://aiweekly.co/alerts/ollama-drops-custom-ggml-fork-for-llamacpp)
- Ollama pins and patches a vendored llama.cpp and runs it through its own scheduler, so it lags upstream — [glukhov.org](https://glukhov.org/llm-hosting/comparisons/llama-cpp-vs-ollama/)
- A third-party guide recommends Ollama as the inference dependency for desktop apps because it manages model storage and updates and exposes a stable HTTP API — [ertas.ai](https://www.ertas.ai/docs/ship/desktop)

**mistral.rs**
- mistral.rs is MIT-licensed, and v0.9.5 is the newest release listed (no date shown) — [GitHub](https://github.com/EricLBuehler/mistral.rs)
- v0.8.2 shipped 2026-06-01 — [creativeainews](https://www.creativeainews.com/blog/mistral-rs-v082-cuda-local-llm-creators-2026/)
- It is usable as a Rust crate (`cargo add mistralrs`) or as a server (`mistralrs serve`) — [GitHub](https://github.com/EricLBuehler/mistral.rs)

**ONNX Runtime GenAI**
- The newest version seen is 0.15.0 (onnxruntime-genai-cuda, 2026-07-30), after 0.14.1 (2026-06-02) and 0.14.0 (2026-05-26). NuGet ships DirectML builds (0.12 to 0.14.1, Feb–Jun 2026) and a separate WinML package — [CERN PyPI mirror](https://simple-repository.app.cern.ch/project/onnxruntime-genai-cuda); [NuGet DirectML](https://www.nuget.org/packages/Microsoft.ML.OnnxRuntimeGenAI.DirectML/0.12.2); [microsoft/WindowsML](https://github.com/microsoft/WindowsML)
- Microsoft's Windows ML docs point to the ORT GenAI WinML NuGet package for running generative ONNX models — [Microsoft Learn](https://learn.microsoft.com/en-us/windows/ai/new-windows-ml/run-genai-onnx-models)

**Transformers.js**
- The v4 preview came out 2026-02-09. It has a new C++ WebGPU runtime and a default bundle 53% smaller — [HF blog](https://huggingface.co/blog/transformersjs-v4)
- v4.2 added tool calling to the text-generation pipeline — [releases](https://github.com/huggingface/transformers.js/releases)
- A May 2026 paper measured Transformers.js about 41% slower and using about 41% more memory than the paper's own WebGPU engine (version tested not stated) — [arXiv 2605.20706](https://arxiv.org/html/2605.20706)

**LM Studio's engine**
- The GUI app is closed source. The `lms` CLI, the Core SDK and `mlx-engine` are MIT.
- `llmster` is the headless daemon (`lms daemon up`). Its license is not stated, and it most likely falls under the app's Terms of Use.
- Sources: [LM Studio docs](https://lmstudio.ai/docs/app/basics/lmstudio-vs-llmster-vs-lms); [LM Studio 0.4.0](https://lmstudio.ai/blog/0.4.0); [developersdigest](https://www.developersdigest.tech/local-models/runtimes/lm-studio)

**Other**
- Mistral archived its Python `mistral-inference` repo on 2026-05-18 (this is not mistral.rs) — [search summary, glukhov/markaicode](https://markaicode.com/benchmarks/llamacpp-vs-mistral-performance/)

### Inferences
**Prior knowledge, not re-checked in this session**
- llama.cpp is MIT-licensed.
- candle is Apache-2.0/MIT.
- MLC-LLM is Apache-2.0, but it needs models compiled through TVM, which conflicts with letting users download arbitrary GGUF files.

**vLLM and SGLang (no source fetched)**
- They do not fit. Both are Linux/CUDA-first, depend on Python, and are built for high-concurrency serving with PagedAttention, not for a single user on a laptop.
- Neither has first-class native Windows support or GGUF as a main format.
- Both expect the whole model to fit in VRAM, so they cannot split layers between CPU and GPU the way llama.cpp's `-ngl` does on 8–12 GB cards.

**LM Studio's engine**
- It cannot be redistributed: `llmster` and the llama.cpp runtime bundle sit under proprietary terms. Only `mlx-engine` (MIT, macOS only) is reusable.

**Ollama**
- MIT allows bundling it. However:
  - It installs as its own service with its own model store and a fixed port, 11434 (prior knowledge).
  - That clashes with the requirement that Vi Studio controls downloads of user-chosen Hugging Face GGUF files.
  - It adds a lag behind upstream llama.cpp.
- A practical use is "detect an existing Ollama install and connect to it" as an optional provider, not as the bundled engine.

**Transformers.js in WebView2**
- WebGPU works in Chromium, which is what WebView2 is, but on macOS and Linux Tauri uses WKWebView and WebKitGTK, where WebGPU support is uneven.
- That makes it a poor primary engine across platforms. It may still fit small embedding or reranker models.

**ONNX Runtime GenAI**
- It is strong on Windows (DirectML/WinML/NPU), but it uses ONNX models, not GGUF, and its macOS/Linux GPU paths are weaker.
- It is a possible secondary backend for Copilot+ NPUs, not the primary one.

### Gaps
- The exact llama.cpp license file, the release-cadence metric and binary sizes were not fetched. The release page does not show file sizes.
- Not found:
  - candle's 2026 release status
  - MLC-LLM's 2026 status
  - GPT4All's 2026 status (prior knowledge: built on llama.cpp's Vulkan/CUDA backend through its own C++ wrapper, with slowed development)
  - What Zed and Continue use locally (prior knowledge: both connect to external Ollama or LM Studio or OpenAI-compatible endpoints rather than embedding an engine)
- No release notes were found for onnxruntime-genai 0.14 or 0.15. The GitHub repo URL returned 404.

## 2. GPU backends, and shipping one build that works on NVIDIA, AMD, Intel and Apple

### Takeaway
llama.cpp is the only candidate with official prebuilt binaries for every relevant backend: CUDA 12/13, Vulkan, ROCm, SYCL, OpenVINO, Metal and CPU. Jan's approach is a good model: bundle CUDA for NVIDIA, Vulkan for AMD and Intel, and Metal on Apple Silicon, then let the user pick per GPU. mistral.rs covers only CUDA, Metal and CPU (no Vulkan), so AMD and Intel GPUs on Windows would run on CPU.

### Cited Findings
**llama.cpp b12921 assets**
- Windows:
  - cpu-x64 and cpu-arm64
  - cuda-12.4-x64 and cuda-13.5-x64/arm64, each with a separate `cudart-*` runtime zip
  - vulkan-x64 and vulkan-arm64
  - openvino-2026.4.1, sycl-x64 and rocm-10.0-x64
  - opencl-adreno-arm64
- macOS: arm64, x64 and an xcframework. Metal is built into the macOS arm64 build (prior knowledge).
- Linux (Ubuntu): CPU, Vulkan, CUDA 12.8/13.5, ROCm 10.0, OpenVINO, and SYCL fp32/fp16.
- Source: [GitHub releases](https://github.com/ggml-org/llama.cpp/releases)
- The CUDA runtime zip has no build number, so it only needs re-downloading when switching between CUDA 12 and 13. CUDA 12.4 needs Windows driver 551.61 or later — [agenticwire](https://www.agenticwire.news/article/llama-cpp-windows)
- The AMD Windows build was renamed from HIP to `win-rocm-10.0-x64` — [0dev summary](https://0dev.duckdns.org/en/posts/llama-cpp-releases-build-b10809-bumping-project-version-to-0-4-0)

**Jan's backend choices**
- Jan bundles its llama.cpp backends, with no separate download:
  - NVIDIA on Windows/Linux: CUDA 13, with Pascal (GTX 10-series) falling back to Vulkan
  - AMD and Intel: Vulkan
  - Apple Silicon: Metal
  - Intel Macs: not supported by the bundled engine
- CPU-only means turning off the GPU switches. Users can choose between CUDA and Vulkan per GPU under Settings > Hardware.
- Source: [Jan docs](https://docs.jan.ai/desktop/local-engine/llama-cpp)

**Other runtimes**
- mistral.rs: CUDA (FlashAttention v2/v3), Metal, CPU and multi-GPU. Vulkan is not mentioned — [GitHub](https://github.com/EricLBuehler/mistral.rs)
- `llama-cpp-2`: exposes backends as Cargo features such as `cuda` and `static-openmp`. Choosing the backend at compile time means one Rust binary per backend unless the ggml backends are loaded dynamically — [docs.rs](https://docs.rs/crate/llama-cpp-2/0.1.150/source/Cargo.toml.orig)
- ORT GenAI: CUDA, DirectML and WinML packages. AMD reported further WinML/DirectML work at Build 2026 — [NuGet](https://www.nuget.org/packages/Microsoft.ML.OnnxRuntimeGenAI.DirectML/0.12.2); [AMD blog](https://amd.com/en/blogs/2026/advancing-windows-ml-acceleration-with-amd-at-microsoft-build-2026.html)
- Ollama 0.30 uses llama.cpp plus MLX on Apple Silicon. One article title mentions Vulkan for 0.30 — [Ollama blog](https://ollama.com/blog/improved-performance-and-model-support-with-gguf); [webscraft](https://webscraft.org/blog/ollama-030-scho-novogo-gguf-vulkan-llamacpp-i-tool-calling?lang=en)

### Inferences
**A shipping plan**
- Ship the small Vulkan + CPU `llama-server` build in the installer, since it works on every vendor on Windows and Linux.
- Offer an in-app "download CUDA backend" step for NVIDIA. The CUDA build plus the cudart zip is large, a few hundred MB (prior knowledge, not measured here).
- On macOS ship the arm64 Metal build.
- This matches Jan's design and keeps the installer small.

**Sidecar vs Rust bindings**
- The sidecar lets Vi Studio swap the `llama-server` executable without rebuilding the app, which matters given daily upstream releases and model-support fixes.
- Rust bindings tie the app release to one llama.cpp commit, and the backend is fixed at compile time.

### Gaps
- No binary-size figures were found for any release asset.
- No 2026 data was found comparing Vulkan and CUDA speed on the same NVIDIA card.

## 3. Tool calling, OpenAI-compatible API, constrained decoding and chat templates

### Takeaway
`llama-server` with `--jinja` gives OpenAI-style tool calling (parallel calls opt-in), JSON-schema/GBNF-constrained output and Jinja chat templates read from the GGUF. mistral.rs also has OpenAI-compatible and Anthropic-compatible endpoints with tool calling and grammar enforcement. Both cover what an IDE agent needs.

### Cited Findings
**llama-server**
- Started with `--jinja`, it uses OpenAI-style function calling. Parallel tool calls are off by default and are enabled with `"parallel_tool_calls": true` in the request — [llama.cpp function-calling.md (Debian mirror)](https://sources.debian.org/src/llama.cpp/8064%2Bdfsg-2/docs/function-calling.md)
- The server README lists schema-constrained JSON response format as a feature — [llama.cpp server README (raw)](https://raw.githubusercontent.com/ggml-org/llama.cpp/HEAD/tools/server/README.md)

**Jan**
- Jan exposes chat templates and grammar/JSON-schema settings per model — [Jan docs](https://docs.jan.ai/desktop/local-engine/llama-cpp)

**mistral.rs**
- `mistralrs serve` offers OpenAI-compatible `/v1`, Anthropic-compatible Messages, a web UI and Prometheus `/metrics`.
- Tool calling is integrated, with an agentic loop, an MCP client and Python/Rust callbacks.
- It has "grammar enforcement and strict schema mode" for tool calls.
- Source: [GitHub](https://github.com/EricLBuehler/mistral.rs)

**Others**
- `llama-cpp-2` 0.1.143 or later has an OpenAI-compatible tool-calling flow in-process — [docs.rs](https://docs.rs/crate/llama-cpp-2/latest)
- Transformers.js 4.2 added tool calling — [releases](https://github.com/huggingface/transformers.js/releases)

### Inferences
- Talking HTTP to an OpenAI-compatible endpoint lets Vi Studio use one client for its bundled `llama-server`, the user's Ollama or LM Studio, or a remote API.
- Quality of tool calls depends on whether the model's chat template is parsed correctly. llama.cpp has the widest model-specific parser coverage (prior knowledge).

### Gaps
- The full server README was not fetched (503), so these could not be confirmed with exact flag names:
  - the `/v1/responses` endpoint
  - the Anthropic `/v1/messages` endpoint
  - router (multi-model) mode
  - the `--slot-save-path` endpoints
- Ollama's 2026 tool-calling and `/v1` details were not confirmed.

## 4. Long-context features: KV-cache quantization, flash attention, context shift, prompt cache, speculative decoding, RoPE/YaRN

### Takeaway
llama.cpp has the full set, all available as flags and surfaced as settings in Jan:
- KV-cache quantization (`-ctk`/`-ctv` q8_0/q4_0, etc.)
- flash attention (`-fa`, auto)
- context shift
- cache reuse
- a RAM prompt cache
- speculative decoding (draft models and newer spec types)

This is the strongest reason to choose it for 16 GB laptops and 8–12 GB GPUs.

### Cited Findings
**KV cache and cache reuse (llama-server)**
- `--cache-type-k`/`-v` accept f32, f16, bf16, q8_0, q4_0, q4_1, iq4_nl, q5_0 and q5_1, with f16 as the default. The draft model has its own settings, `--cache-type-k-draft`/`-v-draft` — [Debian manpage](https://manpages.debian.org/unstable/llama.cpp-tools/llama-server.1.en.html)
- `--cache-reuse N` defaults to 0, which disables it. It reuses cached prefix chunks through KV shifting — [Debian manpage](https://manpages.debian.org/unstable/llama.cpp-tools/llama-server.1.en.html)

**Speculative decoding (llama-server)**
- Draft-model flags have changed between versions:
  - Older builds use `-md`, `--draft-max` and `--draft-min`.
  - Recent docs show `--spec-type draft-dspark --spec-draft-n-max 7 -fa on --jinja`.
- Sources: [llama.cpp speculative.md](https://raw.githubusercontent.com/ggml-org/llama.cpp/master/docs/speculative.md); [PR #23269](https://github.com/ggml-org/llama.cpp/pull/23269)

**Jan's exposed settings**
- Flash Attention (Auto by default), Context Shift (off by default), and KV cache K/V types (f16 by default, q8_0 or q4_0 to save VRAM)
- Prompt Cache RAM, Cache Reuse, Full SWA Cache, and Keep First N Tokens
- Continuous Batching (on by default), Parallel Sequences, uBatch Size, and GPU Split Mode
- Max Concurrent Models in the router
- Source: [Jan docs](https://docs.jan.ai/desktop/local-engine/llama-cpp)

**mistral.rs**
- PagedAttention on CUDA and Apple Silicon, with prefix caching
- KV-cache quantization is not mentioned in the README
- Speculative decoding is not described, though a `speculative.toml` exists
- Source: [GitHub](https://github.com/EricLBuehler/mistral.rs)

### Inferences
- For an IDE, `--cache-reuse` plus a stable system prompt and file-context prefix will greatly cut time-to-first-token on repeated requests.
- q8_0 KV roughly halves KV memory with little quality loss (prior knowledge).
- Speculative decoding helps code completion. Because the flags change often, Vi Studio should generate them for a pinned server version.

### Gaps
- Not confirmed in this session:
  - the RoPE/YaRN flags (`--rope-scaling yarn`, `--yarn-orig-ctx`)
  - the slot save/restore API
  - `--context-shift`
- These are prior knowledge only.

## 5. Performance benchmarks on consumer hardware

### Takeaway
There is no neutral 2026 comparison across runtimes. On CUDA, mistral.rs claims to be faster than llama.cpp (vendor-reported, measured on datacenter GPUs). On Apple Silicon, MLX beats llama.cpp by about 1.8x in one report. llama.cpp reaches about 80 tok/s on an 8B Q4_K_M model on an RTX 3070.

### Cited Findings
- mistral.rs v0.8.2 claims up to 2.8x faster CUDA throughput than llama.cpp on GB10, B200 and H100 with Gemma 4. These are the developer's own benchmarks — [aiweekly](https://aiweekly.co/node/2280)
- llama.cpp reaches about 80 tok/s on Qwen3-8B Q4_K_M on an RTX 3070 — [markaicode](https://markaicode.com/benchmarks/llamacpp-tokens-per-second-benchmark/)
- MLX runs Qwen3.5-35B-A3B at about 130 tok/s on an M4 Max, about 1.8x llama.cpp — [dev.to](https://dev.to/sleepyquant/mlx-vs-llamacpp-on-m1-max-with-35b-q8-the-honest-benchmark-3496)
- A comparison on an M1 Max covers llama.cpp, Ollama and others — [lilting.ch](https://lilting.ch/en/articles/m1-max-llm-engine-benchmark)

### Inferences
- On Apple Silicon, an MLX path could be added later; LM Studio's `mlx-engine` is MIT.
- On consumer NVIDIA cards with partial offload, llama.cpp's CPU/GPU layer split matters more than peak CUDA throughput.

### Gaps
- No trustworthy consumer-GPU benchmark of candle, mistral.rs and llama.cpp together was found. Vi Studio should run `llama-bench` on its own target machines.

## 6. Tauri sidecar integration issues, and what real desktop apps chose

### Takeaway
Jan, a Tauri app and the closest analogue to Vi Studio, dropped its Cortex wrapper for direct llama.cpp integration, and since v0.8.5 runs the engine in a separate worker process. LM Studio and Ollama also build on llama.cpp. The main Tauri risks are orphaned sidecars and installer file locks on Windows. Both can be solved with a Job Object and port and process cleanup.

### Cited Findings
**What apps chose**
- Jan:
  - In v0.6.6, models "interface directly with llama.cpp", and the Cortex extension was deprecated.
  - Jan uses a Tauri (Rust) backend with a llamacpp extension and a native plugin.
  - It can auto-update its llama.cpp build.
  - Sources: [Jan releases](https://github.com/menloresearch/jan/releases); [DeepWiki janhq/jan](https://deepwiki.com/janhq/jan); [Jan docs](https://jan.ai/integrations/llamacpp)
- Jan since v0.8.5: the engine runs in a separate worker process, and users can point Jan at their own `llama-server` as a custom endpoint — [Jan docs](https://docs.jan.ai/desktop/local-engine/llama-cpp)
- LM Studio: the closed app uses llama.cpp and MLX runtimes, and `mlx-engine` is MIT — [LM Studio docs](https://lmstudio.ai/docs/app/basics/lmstudio-vs-llmster-vs-lms)

**Tauri sidecar issues**
- Tauri does not supervise or automatically kill sidecars.
- On Windows, killing only the PID orphans grandchild processes. The fix is a Job Object with kill-on-close, or `taskkill /T /F`.
- A force-killed shell orphans the sidecar unless an OS-level group or job is used.
- Sources: [tauri-sidecar-lifecycle](https://stuffbucket.github.io/skills/catalog/tauri-sidecar-lifecycle/); [zudo-tauri](https://takazudo-zudo-tauri.pages.dev/pj/zudo-tauri/docs/architecture/process-lifecycle)
- Clear any stale port before spawning a new sidecar — [zudo-tauri](https://takazudo-zudo-tauri.pages.dev/pj/zudo-tauri/docs/architecture/process-lifecycle)
- Tauri v2 NSIS issue #15134: if the sidecar is still running during reinstall or update, the `externalBin` copy silently fails — [tauri#15134](https://github.com/tauri-apps/tauri/issues/15134)
- A real-world orphan bug took several PRs to fix (PyInstaller sidecar) — [blog](https://timetobuildbob.github.io/blog/the-launcher-is-not-the-process/)

### Inferences
**Recommended architecture**
- The Rust backend spawns `llama-server` with `--host 127.0.0.1`, a random port and an API key, and assigns it to a Windows Job Object.
- It health-checks `/health` and proxies or streams to the SvelteKit UI.
- It stops the server before running the updater.
- Backend executables (Vulkan/CUDA/Metal) go into app data rather than `externalBin`, so they can be swapped or updated independently. This also avoids the NSIS replace bug.

**Rust bindings and mistral.rs**
- `llama-cpp-2` in-process avoids the process lifecycle work, but:
  - a GPU driver crash or out-of-memory error takes down the whole IDE
  - backend selection happens at compile time
  - the API is unstable
- mistral.rs in-process has the same crash coupling, and has no Vulkan.

### Gaps
- No primary engineering write-ups from LM Studio or GPT4All on their engine choices were found.
- Not verified: whether Zed or Continue embed any engine (believed not).
