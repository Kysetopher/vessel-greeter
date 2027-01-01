import { useEffect, useRef, useState } from "react";
import { Button, Icon } from "@chris/ui";
import { OnboardingFlow, ScreenShell } from "@chris/ui/screens";
import { HullAnimation } from "@chris/brand";
import { applyOverrides, applyTheme } from "@chris/tokens/runtime";
import { HarnessMark } from "./brand-icons";
import { host, type ModelCheck } from "./host";

type State = Awaited<ReturnType<typeof host.harnessStatus>> | null;

/** A download's bar: the same one for a model, voice and an assistant. */
function Bar({ percent }: { percent: number }) {
  return (
    <div className="h-1 w-full bg-border" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div className="h-1 bg-foreground" style={{ width: `${percent}%` }} />
    </div>
  );
}

/** One harness: its own status, and a button that opens its own sign-in (a terminal window; nothing passes through here). */
/** The local assistant: says whether a model is on disk, so it never claims to work when it cannot answer. */
function LocalRow() {
  const [models, setModels] = useState<string[] | null>(null);
  const [pull, setPull] = useState<Awaited<ReturnType<typeof host.modelStatus>> | null>(null);
  useEffect(() => {
    let alive = true;
    const poll = () => {
      host.modelInstalled().then((m) => alive && setModels(m)).catch(() => {});
      host.modelStatus().then((p) => alive && setPull(p)).catch(() => {});   // a download started in the first step
    };
    void poll();
    const t = setInterval(poll, 1500);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const pulling = pull?.state === "pulling";
  const text = pulling
    ? `Downloading ${pull.model}… ${pull.percent}%`
    : models === null ? "Checking…" : models.length ? "Included. Runs on this computer." : "No model downloaded yet. Connect Claude Code, Codex or Gemini CLI, or download one when you are online.";
  return (
    <div className="flex items-center gap-3 border border-border px-3 py-2">
      <Icon name="bot" className="size-4 shrink-0" />
      <div className="flex flex-1 flex-col gap-1">
        <span className="text-sm text-foreground">Local assistant</span>
        {pulling && <Bar percent={pull.percent} />}
        <span className="text-xs text-muted-foreground" role="status">{text}</span>
      </div>
    </div>
  );
}

function HarnessRow({ id, name }: { id: string; name: string }) {
  const [st, setSt] = useState<State>(null);
  const [error, setError] = useState("");
  const [started, setStarted] = useState(false);   // Sign in clicked: a browser page should have opened
  useEffect(() => {
    let alive = true;
    const poll = () => host.harnessStatus(id).then((s) => alive && setSt(s)).catch(() => {});
    void poll();
    const t = setInterval(poll, 3000);   // picks up the sign-in as soon as it finishes in the other window
    return () => { alive = false; clearInterval(t); };
  }, [id]);
  const label = !st
    ? "Checking…"
    : st.installing
      ? `Downloading… ${st.percent ?? 0}%`
      : !st.installed
        ? st.error || (st.installable ? "Not downloaded yet" : "Not installed")
        : st.signed_in
          ? st.keys?.length ? `Key set: ${st.keys.join(", ")}` : "Signed in"
          : st.unchecked
            ? "Could not check (no internet?)"
            : "Signed out";
  return (
    <div className="flex items-center gap-3 border border-border px-3 py-2">
      <HarnessMark id={id} className="size-5 shrink-0" />
      <div className="flex flex-1 flex-col gap-1">
        <span className="text-sm text-foreground">{name}</span>
        {st?.installing && <Bar percent={st.percent ?? 0} />}
        <span className="text-xs text-muted-foreground" role="status">{error || (started && st && !st.signed_in ? (st.window_only ? "Finish signing in in the window that opened." : "Finish signing in on the page that opened in the browser.") : label)}</span>
        {started && st && !st.signed_in && !st.window_only && (
          <button type="button" className="w-fit text-xs text-muted-foreground underline" onClick={() => { setError(""); host.harnessLogin(id, true).catch((e: Error) => setError(e.message)); }}>Page did not open? Show the sign-in window</button>
        )}
      </div>
      {st && !st.installed && st.installable && !st.installing && (
        <Button type="button" variant="primary" onClick={() => { setError(""); host.harnessInstall(id).catch((e: Error) => setError(e.message)); }}>
          {st.error ? "Try again" : "Download"}
        </Button>
      )}
      {st?.installed && !st.signed_in && (
        <Button type="button" variant="primary" onClick={() => { setError(""); setStarted(true); host.harnessLogin(id).catch((e: Error) => setError(e.message)); }}>Sign in</Button>
      )}
    </div>
  );
}

/** Voice (speech in and out): optional, about 430 MB, shown only where the check says it fits. */
function VoiceRow() {
  const [st, setSt] = useState<{ state: string; percent: number; error: string; installed: boolean } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const poll = () => host.voiceStatus().then((s) => alive && setSt(s)).catch(() => {});
    void poll();
    const t = setInterval(poll, 1500);
    return () => { alive = false; clearInterval(t); };
  }, []);
  if (!st) return null;
  const done = st.installed || st.state === "done";
  const pulling = st.state === "pulling";
  return (
    <div className="flex flex-col gap-2 border border-border px-3 py-2">
      <span className="text-sm text-foreground">Talk to your assistant (optional)</span>
      <span className="text-xs text-muted-foreground">Speech in and out, all on this computer. About 430 MB.</span>
      {pulling && <Bar percent={st.percent} />}
      <span className="text-xs text-muted-foreground" role="status">
        {done ? "Ready." : pulling ? `Downloading… ${st.percent}%` : st.error || error}
      </span>
      {!done && !pulling && (
        <div><Button type="button" onClick={() => { setError(""); host.voicePull().catch((e: Error) => setError(e.message)); }}>{st.state === "error" ? "Try again" : "Download voice"}</Button></div>
      )}
    </div>
  );
}

/** Your computer: what it has, the best local model for it and why, what a bigger one needs; download it (or skip). */
function ModelStep() {
  const [c, setC] = useState<ModelCheck | null>(null);
  const [st, setSt] = useState<{ state: string; percent: number; error: string }>({ state: "idle", percent: 0, error: "" });
  const [error, setError] = useState("");
  useEffect(() => { host.modelCheck().then(setC).catch((e: Error) => setError(e.message)); }, []);
  useEffect(() => {
    const t = setInterval(() => host.modelStatus().then(setSt).catch(() => {}), 1500);
    return () => clearInterval(t);
  }, []);
  if (!c) return <p className="text-sm text-muted-foreground" role="status">{error || "Looking at this computer…"}</p>;
  const h = c.hardware, r = c.recommendation;
  const machine = `${h.ram_gb} GB memory, ${h.cores} processor cores` + (h.vram_gb && !h.virtual ? `, ${h.vram_gb} GB of video memory` : "") + (h.virtual ? ", in a virtual machine" : "") + `, ${h.disk_free_gb} GB free`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 border border-border px-3 py-2">
        <Icon name="bot" className="size-5 shrink-0" />
        <div className="flex flex-1 flex-col">
          <span className="text-sm text-foreground">Why a local model</span>
          <span className="text-xs text-muted-foreground">
            The Assistant app runs on it: it answers and changes this desktop with no account and no internet, right on this computer.
          </span>
        </div>
        <Button type="button" onClick={() => { setError(""); host.openApp("assistant").catch((e: Error) => setError(e.message)); }}>
          Open the Assistant
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{machine}</p>
      {r.model ? (
        <div className="flex flex-col gap-2 border border-border px-3 py-2">
          <span className="text-sm text-foreground">Best for this computer: {r.model} ({r.size_gb} GB)</span>
          <span className="text-xs text-muted-foreground">It {r.why}.</span>
          {st.state === "pulling" && <Bar percent={st.percent} />}
          <span className="text-xs text-muted-foreground" role="status">
            {st.state === "pulling" ? `Downloading… ${st.percent}%` : st.state === "done" ? "Ready. Your assistant runs on this computer." : st.error || (error ? error : "")}
          </span>
          {st.state !== "pulling" && st.state !== "done" && (
            <div><Button type="button" variant="primary" onClick={() => { setError(""); host.modelPull(r.model!).catch((e: Error) => setError(e.message)); }}>{st.state === "error" ? "Try again" : "Download it"}</Button></div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-1 border border-border px-3 py-2">
          <span className="text-sm text-foreground">This computer is too small for a local model.</span>
          <span className="text-xs text-muted-foreground">Sign in to Claude, Codex or Gemini in the next step, or give it more memory.</span>
        </div>
      )}
      {r.upgrade && <p className="text-xs text-muted-foreground">{r.upgrade.needs}.</p>}
      {c.voice && <VoiceRow />}
      <p className="text-xs text-muted-foreground">You can keep going while it downloads, or skip: no internet needed to use the desktop.</p>
    </div>
  );
}

type Theme = { name: string; scheme: string; colors: string[] };

/** The look of the desktop: a swatch per theme; a click switches the whole desktop (and this window follows). */
function ThemePicker() {
  const [themes, setThemes] = useState<Theme[]>([]);
  const [active, setActive] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { host.themes().then((r) => { setThemes(r.themes); setActive(r.active); }).catch((e: Error) => setError(e.message)); }, []);
  const choose = async (name: string) => {
    if (busy || name === active) return;
    setBusy(name); setError("");
    try {
      await host.setTheme(name);
      setActive(name);
      const info = await host.info();     // ui-build wrote the new theme where this window reads it: follow it now
      if (info.theme) { applyTheme(info.theme.theme); applyOverrides(info.theme.colors); }
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy("");
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto pr-1" role="radiogroup" aria-label="Theme">
        {themes.map((t) => (
          <button
            key={t.name}
            type="button"
            role="radio"
            aria-checked={t.name === active}
            disabled={!!busy}
            onClick={() => void choose(t.name)}
            className={"flex flex-col gap-1 border p-2 text-left text-xs " + (t.name === active ? "border-foreground" : "border-border hover:border-muted-foreground")}
          >
            <span className="flex h-4">{t.colors.map((c, i) => <span key={i} className="h-full flex-1" style={{ background: c }} />)}</span>
            <span className="flex items-center justify-between text-foreground">{t.name}{busy === t.name ? <Icon name="loader-2" className="size-3" /> : t.name === active ? <Icon name="check" className="size-3" /> : null}</span>
          </button>
        ))}
      </div>
      <p className="min-h-4 text-xs text-muted-foreground" role="status">{error || (themes.length ? "Pick one; you can change it any time in Settings." : "Loading…")}</p>
    </div>
  );
}

const EXAMPLES = [
  "Make the top bar a bit taller",
  "Switch to a light theme in the evening",
  "Open the planner and add a task for tomorrow",
  "Show me everything you changed today, and undo the last change",
];

/** The last step: what to ask, and a button to ask it. The assistant changes this desktop, asks before it does, and keeps an undo. */
function Demo() {
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-1">
        {EXAMPLES.map((t) => (
          <li key={t} className="flex items-center gap-2 border border-border px-3 py-2 text-sm text-foreground">
            <Icon name="message-square" className="size-4 shrink-0 text-muted-foreground" />“{t}”
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">It asks before it changes anything, and every change can be undone.</p>
      <div className="flex gap-2">
        <Button type="button" variant="primary" onClick={() => { setError(""); host.openApp("assistant").catch((e: Error) => setError(e.message)); }}>Open the assistant</Button>
        <Button type="button" onClick={() => { setError(""); host.openApp("terminal").catch((e: Error) => setError(e.message)); }}>Open a terminal</Button>
      </div>
      <p className="min-h-4 text-xs text-muted-foreground" role="status">{error}</p>
    </div>
  );
}

/** The last step: every app on the desktop and what it does, from the start menu's own list (~/.config/favorites). */
function AppList() {
  const [list, setList] = useState<{ name: string; about: string }[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { host.apps().then(setList).catch((e: Error) => setError(e.message)); }, []);
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto pr-1">
        {(list ?? []).map((a) => (
          <li key={a.name} className="flex flex-col border border-border px-3 py-2">
            <span className="text-sm text-foreground">{a.name}</span>
            {a.about && <span className="text-xs text-muted-foreground">{a.about}</span>}
          </li>
        ))}
      </ul>
      <p className="min-h-4 text-xs text-muted-foreground" role="status">{error || (list ? "They are all in the start menu, top left." : "Loading…")}</p>
    </div>
  );
}

/**
 * First run in the user's session (screenhost `#welcome`, a normal window): choose and sign in to your assistants. Each
 * harness signs in through its own flow in a terminal window; this only shows who is signed in. More harnesses
 * (Codex) and the theme follow as they are built (docs/iso.md → First boot).
 */
export function Welcome() {
  const [index, setIndex] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  // keyboard only: each step puts the focus on its Next button, so Enter goes on without a mouse
  useEffect(() => {
    const buttons = box.current?.querySelectorAll("button");
    buttons?.[buttons.length - 1]?.focus();
  }, [index]);
  return (
    <ScreenShell logo={<HullAnimation className="size-20 text-foreground" design="mesh" state="default" />}>
      <div className="w-[28rem] max-w-full" ref={box}>
        <OnboardingFlow
          index={index}
          onIndexChange={setIndex}
          finishLabel="Start"
          onFinish={() => void host.welcomeFinish().catch(() => {})}
          steps={[
            { id: "model", title: "Your computer", skippable: true, content: <ModelStep /> },
            {
              id: "assistants",
              title: "Your assistants",
              skippable: true,
              content: (
                <div className="flex flex-col gap-2">
                  <HarnessRow id="claude" name="Claude Code" />
                  <HarnessRow id="codex" name="Codex" />
                  <HarnessRow id="gemini" name="Gemini CLI" />
                  <HarnessRow id="opencode" name="OpenCode" />
                  <LocalRow />
                  <p className="text-xs text-muted-foreground">Download and sign in to the ones you use. OpenCode's keys, and more sign-ins, are in Settings → Providers.</p>
                </div>
              ),
            },
            { id: "theme", title: "Pick a look", skippable: true, content: <ThemePicker /> },
            { id: "ready", title: "Try asking it to…", content: <Demo /> },
            { id: "apps", title: "Your apps", content: <AppList /> },
          ]}
        />
      </div>
    </ScreenShell>
  );
}
