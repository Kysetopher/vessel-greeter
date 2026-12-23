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

export const host = {
  info: () => call<{ greetd: boolean; layer_shell: boolean; user: string; theme: { theme: string; colors: Record<string, string>; wallpaper?: string } | null; firstboot?: boolean }>("info"),
  begin: (user: string) => call<Step>("greetd.begin", { user }),
  respond: (answer: string | null) => call<Step>("greetd.respond", { answer }),
  start: () => call<true>("greetd.start", {}),
  cancel: () => call<true>("greetd.cancel"),
  /** First boot only: the helper sets the user's password (and marks the machine set up). */
  setPassword: (password: string) => call<true>("firstboot.set_password", { password }),
  /** First run in the user's session: is a harness installed / signed in, and open its own sign-in window. */
  harnessStatus: (id: string) => call<{ installed: boolean; signed_in: boolean }>("harness.status", { id }),
  harnessLogin: (id: string) => call<true>("harness.login", { id }),
  /** Open one of a fixed list of apps ("assistant", "terminal"). */
  openApp: (id: string) => call<true>("app.open", { id }),
  /** The desktop's themes (four colours each, for a preview) and the active one; switching runs the desktop's own `ui-theme`. */
  themes: () => call<{ active: string; themes: { name: string; scheme: string; colors: string[] }[] }>("theme.list"),
  setTheme: (name: string) => call<true>("theme.set", { name }),
  /** The welcome is done: it doesn't open again (the host closes the window). */
  welcomeFinish: () => call<true>("welcome.finish"),
  power: (action: "restart" | "poweroff") => call<true>("power", { action }),
};
