// The page's view of screenhost (docs/screenhost.md): window.host is injected before the page loads.
import type { Prompt } from "@chris/ui/screens";

export type Step = { messages: Prompt[]; prompt: Prompt | null; accepted: boolean };
type Reply<T> = { ok: true; value: T } | { ok: false; error: string };
declare global {
  interface Window {
    host?: { call: (type: string, data?: unknown) => Promise<Reply<unknown>>; on: (type: string, fn: (d: unknown) => void) => void };
  }
}

async function call<T>(type: string, data?: unknown): Promise<T> {
  if (!window.host) throw new Error("not running inside screenhost");
  const r = (await window.host.call(type, data)) as Reply<T>;
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

/** The cloud model keys (Groq, Gemini): which are set. No key material ever comes back. */
export type ProviderKeys = { providers: { id: string; name: string; set: boolean; key_page: string }[] };

export const host = {
  info: () => call<{ greetd: boolean; layer_shell: boolean; user: string; theme: { theme: string; colors: Record<string, string>; wallpaper?: string } | null; firstboot?: boolean }>("info"),
  begin: (user: string) => call<Step>("greetd.begin", { user }),
  respond: (answer: string | null) => call<Step>("greetd.respond", { answer }),
  start: () => call<true>("greetd.start", {}),
  cancel: () => call<true>("greetd.cancel"),
  /** First boot only: the helper sets the user's password (and marks the machine set up). */
  setPassword: (password: string) => call<true>("firstboot.set_password", { password }),
  /** First run in the user's session: is a harness installed / signed in, and open its own sign-in window. */
  harnessStatus: (id: string) =>
    call<{ installed: boolean; signed_in: boolean; unchecked?: boolean; window_only?: boolean; installable?: boolean; installing?: boolean; error?: string }>("harness.status", { id }),
  /** Download a harness the image leaves out (Claude Code, Codex): from its maker, into the user's own profile. */
  harnessInstall: (id: string) => call<true>("harness.install", { id }),
  harnessLogin: (id: string, window = false) => call<true>("harness.login", { id, window }),
  providersStatus: () => call<ProviderKeys>("providers.status"),
  providersSet: (id: string, key: string) => call<ProviderKeys>("providers.set", { id, key }),
  providersRemove: (id: string) => call<ProviderKeys>("providers.remove", { id }),
  /** The hardware check: what this machine has, the best local model it runs well, what a bigger one needs. */
  modelCheck: () => call<ModelCheck>("model.check"),
  /** Download the recommended model in the background (the host refuses anything else); poll modelStatus. */
  modelPull: (model: string) => call<true>("model.pull", { model }),
  /** Download the voice models (speech in and out) in the background; poll voiceStatus. The host refuses it where voice doesn't fit. */
  voicePull: () => call<true>("voice.pull"),
  voiceStatus: () => call<{ state: "idle" | "pulling" | "done" | "error"; percent: number; error: string; installed: boolean }>("voice.status"),
  /** Names of the models on disk in the local Ollama (empty when there is none). */
  modelInstalled: () => call<string[]>("model.installed"),
  modelStatus: () => call<{ state: "idle" | "pulling" | "done" | "error"; model: string; percent: number; error: string }>("model.status"),
  /** Open one of a fixed list of apps ("assistant", "terminal"). */
  openApp: (id: string) => call<true>("app.open", { id }),
  /** The desktop's themes (four colours each, for a preview) and the active one; switching runs the desktop's own `ui-theme`. */
  themes: () => call<{ active: string; themes: { name: string; scheme: string; colors: string[] }[] }>("theme.list"),
  setTheme: (name: string) => call<true>("theme.set", { name }),
  /** The welcome is done: it doesn't open again (the host closes the window). */
  welcomeFinish: () => call<true>("welcome.finish"),
  power: (action: "restart" | "poweroff") => call<true>("power", { action }),
};

export type ModelCheck = {
  hardware: { ram_gb: number; cores: number; gpu: string; vram_gb: number; virtual: boolean; virt: string; disk_free_gb: number };
  recommendation: { model: string | null; size_gb: number; why: string; advice: string; verdict: "ok" | "cloud"; upgrade: { model: string; needs: string } | null };
  voice: boolean;
};
