import { createRoot } from "react-dom/client";
import { useCallback, useEffect, useRef, useState } from "react";
import "./index.css";
import { Icon } from "@chris/ui";
import { Splash, splashIds } from "@chris/ui/splash";
import { Clock, PowerActions, PromptFlow, ScreenShell, type Prompt } from "@chris/ui/screens";
import { HullAnimation } from "@chris/brand";
import { applyOverrides, applyTheme } from "@chris/tokens/runtime";
import { host, type Step } from "./host";
import { Onboarding } from "./onboarding";
import { Welcome } from "./welcome";

/** How long the eye stays open before the desktop is asked for: the welcome. */
const WELCOME_MS = 1800;

type State =
  | { phase: "connecting" }
  | { phase: "onboarding"; error: string; busy: boolean }
  | { phase: "asking"; prompt: Prompt | null; messages: Prompt[]; busy: boolean }
  | { phase: "welcome" }
  | { phase: "failed"; error: string };

/** The splash chosen as wallpaper (Settings → Appearance), if this build knows it. */
const known = (id?: string) => (id && splashIds.includes(id) ? id : "");

function applyInfoTheme(t: { theme: string; colors: Record<string, string> } | null) {
  if (t) {
    applyTheme(t.theme);
    applyOverrides(t.colors);
  }
}

/**
 * The desktop wallpaper: this bundle shown by `wallpaper` (screenhost on the background layer, `#wallpaper`). Only the
 * chosen splash on the desktop colour; it follows theme and choice by reading ui-build's theme file again every 2 s.
 */
function Wallpaper() {
  const [id, setId] = useState("");
  useEffect(() => {
    const poll = () =>
      host.info().then((info) => {
        applyInfoTheme(info.theme);
        setId(known(info.theme?.wallpaper));
      }).catch(() => {});
    void poll();
    const t = setInterval(poll, 2000);
    return () => clearInterval(t);
  }, []);
  return <div className="fixed inset-0" style={{ background: "var(--color-desktop)" }}>{id && <Splash name={id} />}</div>;
}

function Greeter() {
  const [wallpaper, setWallpaper] = useState("");
  const [state, setState] = useState<State>({ phase: "connecting" });
  const [user, setUser] = useState("");
  const started = useRef(false);

  const take = useCallback((step: Step) => {
    if (step.accepted) {
      setState({ phase: "welcome" });
      setTimeout(() => host.start().catch((e: Error) => setState({ phase: "failed", error: e.message })), WELCOME_MS);
    } else setState({ phase: "asking", prompt: step.prompt, messages: step.messages, busy: false });
  }, []);

  const begin = useCallback(async () => {
    setState({ phase: "connecting" });
    try {
      const info = await host.info();
      // the desktop's theme and colour edits (ui-build writes them where this user can read them)
      applyInfoTheme(info.theme);
      setWallpaper(known(info.theme?.wallpaper));
      if (!info.user) throw new Error("no user to sign in (screenhost --user)");
      setUser(info.user);
      if (info.firstboot) {
        // a new machine: no password yet; make one first, then the normal login below
        setState({ phase: "onboarding", error: "", busy: false });
        return;
      }
      take(await host.begin(info.user));
    } catch (e) {
      setState({ phase: "failed", error: (e as Error).message });
    }
  }, [take]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void begin();
  }, [begin]);

  /** The first-boot flow is done: the helper sets the password, then this signs in with it. */
  const onboard = async (password: string) => {
    setState({ phase: "onboarding", error: "", busy: true });
    try {
      await host.setPassword(password);
    } catch (e) {
      setState({ phase: "onboarding", error: (e as Error).message, busy: false });
      return;
    }
    try {
      const first = await host.begin(user);
      take(first.prompt?.kind === "secret" ? await host.respond(password) : first);
    } catch (e) {
      setState({ phase: "failed", error: (e as Error).message });
    }
  };

  const respond = async (answer: string | null) => {
    setState((s) => (s.phase === "asking" ? { ...s, busy: true } : s));
    try {
      take(await host.respond(answer));
    } catch (e) {
      setState({ phase: "failed", error: (e as Error).message });
    }
  };

  const eyeOpen = state.phase === "welcome";
  return (
    <ScreenShell
      background={wallpaper ? <Splash name={wallpaper} /> : undefined}
      logo={<HullAnimation className="size-24 text-foreground" design="mesh" state={eyeOpen ? "pyramid-eye-open" : "default"} />}
      footerStart={<Clock />}
      footerEnd={<PowerActions actions={["restart", "poweroff"]} disabled={eyeOpen} onAction={(a) => void host.power(a === "restart" ? "restart" : "poweroff").catch(() => {})} />}
    >
      {state.phase === "failed" ? (
        <div className="flex flex-col items-center gap-3 text-center" role="alert">
          <Icon name="circle-alert" className="size-5 text-destructive" />
          <p className="text-sm text-muted-foreground">{state.error}</p>
          <button autoFocus className="text-sm underline" onClick={() => void begin()}>Try again</button>
          <p className="text-xs text-muted-foreground">Ctrl+Alt+F2 opens a text login.</p>
        </div>
      ) : state.phase === "onboarding" ? (
        <Onboarding user={user} error={state.error} busy={state.busy} onDone={(pw) => void onboard(pw)} />
      ) : (
        <PromptFlow
          user={user}
          prompt={state.phase === "asking" ? state.prompt : null}
          messages={state.phase === "asking" ? state.messages : []}
          busy={state.phase === "asking" && state.busy}
          welcome={state.phase === "welcome" ? <p className="text-lg">Welcome, {user}</p> : undefined}
          onRespond={(a) => void respond(a)}
        />
      )}
    </ScreenShell>
  );
}

createRoot(document.getElementById("root")!).render(location.hash === "#wallpaper" ? <Wallpaper /> : location.hash === "#welcome" ? <Welcome /> : <Greeter />);
