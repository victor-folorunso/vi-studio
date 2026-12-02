/**
 * Models the assistant can download (all Apache-2.0, GGUF from Hugging Face), and how well each
 * fits this computer. Vi Studio only relays links: files come straight from Hugging Face.
 * Repos are tried in order; the exact file and its size come from the Hugging Face API at runtime.
 * See docs/reports/Local AI for Vi Studio.md for why these.
 */

export interface ModelTier {
  id: string;
  tier: 'Lite' | 'Standard' | 'Recommended' | 'Pro' | 'Max';
  label: string;
  blurb: string;
  repos: string[];
  /** Preferred quantisations, best first (matched against file names). */
  quants: string[];
  /** Rough download size in GB (the real size is shown once resolved). */
  approxGb: number;
  /** Mixture of experts: only a few billion parameters work per token, so experts can sit in RAM. */
  moe: boolean;
  /** Billions of parameters (for the speed estimate). */
  params: number;
}

export const MODELS: ModelTier[] = [
  {
    id: 'qwen3.5-4b', tier: 'Lite', label: 'Qwen3.5 4B', params: 4, moe: false, approxGb: 3.4,
    blurb: 'Small and quick. Good for explanations and small edits; weaker on big changes.',
    repos: ['unsloth/Qwen3.5-4B-GGUF', 'bartowski/Qwen_Qwen3.5-4B-GGUF', 'lmstudio-community/Qwen3.5-4B-GGUF'],
    quants: ['Q5_K_M', 'Q4_K_M', 'UD-Q4_K_XL'],
  },
  {
    id: 'qwen3.5-9b', tier: 'Standard', label: 'Qwen3.5 9B', params: 9, moe: false, approxGb: 6.6,
    blurb: 'Solid everyday helper on an 8 GB graphics card.',
    repos: ['unsloth/Qwen3.5-9B-GGUF', 'bartowski/Qwen_Qwen3.5-9B-GGUF', 'lmstudio-community/Qwen3.5-9B-GGUF'],
    quants: ['Q5_K_M', 'Q4_K_M', 'UD-Q4_K_XL'],
  },
  {
    id: 'qwen3.6-35b-a3b', tier: 'Recommended', label: 'Qwen3.6 35B-A3B', params: 3, moe: true, approxGb: 22.1,
    blurb: 'The best balance: big-model quality at small-model speed. Needs 32 GB RAM and a 12 GB+ graphics card.',
    repos: ['unsloth/Qwen3.6-35B-A3B-GGUF', 'lmstudio-community/Qwen3.6-35B-A3B-GGUF', 'bartowski/Qwen_Qwen3.6-35B-A3B-GGUF'],
    quants: ['UD-Q4_K_XL', 'Q4_K_M', 'UD-Q3_K_XL', 'Q3_K_M'],
  },
  {
    id: 'qwen3.8-27b', tier: 'Pro', label: 'Qwen3.8 27B', params: 27, moe: false, approxGb: 18,
    blurb: 'Strongest at following instructions. Needs a 24 GB graphics card (or a 32 GB+ Mac).',
    repos: ['unsloth/Qwen3.8-27B-GGUF', 'bartowski/Qwen_Qwen3.8-27B-GGUF', 'lmstudio-community/Qwen3.8-27B-GGUF'],
    quants: ['UD-Q4_K_XL', 'Q4_K_M'],
  },
  {
    id: 'qwen3-coder-next', tier: 'Max', label: 'Qwen3-Coder-Next', params: 3, moe: true, approxGb: 48,
    blurb: 'The strongest coder here. For workstations with 64 GB+ of memory.',
    repos: ['unsloth/Qwen3-Coder-Next-GGUF', 'lmstudio-community/Qwen3-Coder-Next-GGUF', 'bartowski/Qwen_Qwen3-Coder-Next-GGUF'],
    quants: ['UD-Q4_K_XL', 'Q4_K_M', 'UD-Q3_K_XL'],
  },
];

export interface Hardware {
  os: string;
  arch: string;
  ram_gb: number;
  free_disk_gb: number;
  gpus: Array<{ name: string; vendor: string; vram_gb: number }>;
  ai_dir: string;
}

export type FitLevel = 'great' | 'ok' | 'slow' | 'no';

export interface Fit {
  level: FitLevel;
  why: string;
  /** -1 = every layer on the graphics card. */
  gpuLayers: number;
  cpuMoe: boolean;
}

/** Context the assistant runs with: below 32k Vi docs + code + diagnostics don't fit. */
export const MIN_CTX = 32768;
export const CONTEXT_CHOICES = [32768, 49152, 65536, 98304, 131072];

/** KV cache (q8_0) in GB for a context size; Qwen's hybrid attention keeps it small. */
const kvGb = (ctx: number, m: ModelTier) => (ctx / 65536) * (m.moe ? 1.6 : m.params >= 20 ? 4 : 2.4);

export function bestGpu(hw: Hardware) {
  return [...hw.gpus].sort((a, b) => b.vram_gb - a.vram_gb)[0] ?? null;
}

/** How well a model (of real size `sizeGb`) runs here with `ctx` tokens of context. */
export function fitFor(m: ModelTier, hw: Hardware, sizeGb = m.approxGb, ctx = MIN_CTX): Fit {
  const gpu = bestGpu(hw);
  const vram = gpu ? gpu.vram_gb : 0;
  const apple = gpu?.vendor === 'apple';
  const need = sizeGb + kvGb(ctx, m) + 0.8;
  const freeRam = hw.ram_gb - 4; // the OS, Studio and the preview need some
  if (vram >= need) return { level: 'great', why: `Runs fully on ${apple ? 'this Mac' : gpu!.name}.`, gpuLayers: -1, cpuMoe: false };
  if (m.moe && vram >= 6 && freeRam >= sizeGb) {
    return { level: vram >= 10 ? 'great' : 'ok', why: `Experts in RAM, the rest on ${gpu!.name}. Fast for its size.`, gpuLayers: -1, cpuMoe: true };
  }
  if (apple) return { level: 'no', why: `Needs about ${Math.ceil(need)} GB of shared memory; this Mac can give ${Math.floor(vram)} GB.`, gpuLayers: 0, cpuMoe: false };
  if (vram >= 4 && freeRam + vram >= need) {
    return { level: m.params <= 9 ? 'ok' : 'slow', why: 'Split between the graphics card and RAM: works, slower.', gpuLayers: Math.max(1, Math.floor((vram - kvGb(ctx, m) - 0.8) / sizeGb * 40)), cpuMoe: false };
  }
  if (freeRam >= need) return { level: 'slow', why: 'No suitable graphics card: runs on the processor, slowly.', gpuLayers: 0, cpuMoe: false };
  return { level: 'no', why: `Needs about ${Math.ceil(need)} GB of memory; this computer has ${Math.floor(hw.ram_gb)} GB RAM${vram ? ` and ${Math.floor(vram)} GB on the graphics card` : ''}.`, gpuLayers: 0, cpuMoe: false };
}

/** The model to suggest first: the strongest that fits well, else the best that runs at all. */
export function recommended(hw: Hardware): ModelTier {
  const rank: FitLevel[] = ['great', 'ok', 'slow'];
  for (const level of rank) {
    const fits = MODELS.filter((m) => fitFor(m, hw).level === level && m.tier !== 'Max');
    if (fits.length) return fits.sort((a, b) => b.approxGb - a.approxGb)[0];
  }
  return MODELS[0];
}

/** The biggest context that still fits well (never below MIN_CTX). */
export function suggestedContext(m: ModelTier, hw: Hardware, sizeGb = m.approxGb): number {
  let best = MIN_CTX;
  for (const c of CONTEXT_CHOICES) if (fitFor(m, hw, sizeGb, c).level === fitFor(m, hw, sizeGb, MIN_CTX).level) best = c;
  return Math.min(best, 65536);
}

/** Pick the GGUF file for a model from a repo listing: preferred quant, single file or split parts. */
export function pickFiles(m: ModelTier, files: Array<{ path: string; size: number; url: string }>) {
  const ggufs = files.filter((f) => !/mmproj|imatrix/i.test(f.path));
  for (const q of m.quants) {
    const hit = ggufs.filter((f) => f.path.split('/').pop()!.toLowerCase().includes(q.toLowerCase()) && !/(^|[-_.])(f16|bf16)/i.test(f.path));
    if (!hit.length) continue;
    // Split files (…-00001-of-00003.gguf) come together.
    const first = hit.sort((a, b) => a.path.localeCompare(b.path))[0];
    const split = /-(\d{5})-of-(\d{5})\.gguf$/i.exec(first.path);
    const parts = split ? hit.filter((f) => f.path.replace(/-\d{5}-of-/, '-X-of-') === first.path.replace(/-\d{5}-of-/, '-X-of-')) : [first];
    return { quant: q, parts, size: parts.reduce((s, p) => s + p.size, 0) };
  }
  return null;
}

/** The llama.cpp build for this computer (Vulkan works on NVIDIA, AMD and Intel). */
export function runtimeAsset(hw: Hardware, names: string[]): { name: string; backend: string } | null {
  const gpu = bestGpu(hw);
  const arm = hw.arch === 'aarch64' || hw.arch === 'arm64';
  const tries: Array<[RegExp, string]> =
    hw.os === 'windows'
      ? [...(gpu && !arm ? [[/bin-win-vulkan-x64\.zip$/i, 'vulkan'] as [RegExp, string]] : []), [arm ? /bin-win-cpu-arm64\.zip$/i : /bin-win-cpu-x64\.zip$/i, 'cpu']]
      : hw.os === 'macos'
        ? [[arm ? /bin-macos-arm64\.(zip|tar\.gz)$/i : /bin-macos-x64\.(zip|tar\.gz)$/i, 'metal']]
        : [...(gpu ? [[/bin-ubuntu-vulkan-x64\.(zip|tar\.gz)$/i, 'vulkan'] as [RegExp, string]] : []), [/bin-ubuntu-x64\.(zip|tar\.gz)$/i, 'cpu']];
  for (const [re, backend] of tries) {
    const name = names.find((n) => re.test(n));
    if (name) return { name, backend };
  }
  return null;
}

export const gb = (bytes: number) => bytes / 1024 ** 3;
export const fmtGb = (g: number) => (g >= 10 ? `${Math.round(g)} GB` : `${g.toFixed(1)} GB`);
