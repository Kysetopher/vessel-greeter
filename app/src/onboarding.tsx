import { useEffect, useRef, useState } from "react";
import { Icon, Input } from "@chris/ui";
import { OnboardingFlow } from "@chris/ui/screens";

export const MIN_PASSWORD = 8;

/** Why this password can't be used yet, or "" when it can. */
export function passwordProblem(pw: string, again: string): string {
  if (pw.length < MIN_PASSWORD) return `At least ${MIN_PASSWORD} characters (${pw.length} so far).`;
  if (pw !== again) return again ? "The two passwords differ." : "Type it once more to be sure.";
  return "";
}

/**
 * First boot: a short guided path to a working account. Welcome, make a password, done; `onDone` gets the password
 * (the screen then asks the root helper to set it and signs in with it). More steps (harness, theme, model) follow
 * as they are built (docs/iso.md → First boot).
 */
export function Onboarding({ user, error, busy, onDone }: { user: string; error: string; busy: boolean; onDone: (password: string) => void }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [index, setIndex] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const problem = passwordProblem(pw, again);
  // keyboard only: each step puts the focus where Enter does the next thing (the password step's own field has autoFocus)
  useEffect(() => {
    if (index === 1) return;
    const buttons = box.current?.querySelectorAll("button");
    buttons?.[buttons.length - 1]?.focus();
  }, [index]);
  return (
    <div className="w-[26rem] max-w-full" ref={box}>
      <OnboardingFlow
        index={index}
        onIndexChange={setIndex}
        finishLabel={busy ? "Setting up…" : "Sign in"}
        onFinish={() => { if (!busy && !problem) onDone(pw); }}
        steps={[
          {
            id: "welcome",
            title: "Welcome to Vessel",
            content: (
              <p className="text-sm text-muted-foreground">
                A desktop your AI agent can manage. It takes a minute to set up: first a password for <b className="text-foreground">{user}</b>.
              </p>
            ),
          },
          {
            id: "password",
            title: "Make a password",
            ready: !problem,
            content: (
              <div className="flex flex-col gap-2">
                <Input autoFocus type={show ? "text" : "password"} icon="lock" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" aria-label="Password" />
                <Input type={show ? "text" : "password"} icon="lock" placeholder="Again" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" aria-label="Password again" />
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show it
                </label>
                <p className="min-h-4 text-xs text-muted-foreground" role="status">{pw || again ? problem : ""}</p>
              </div>
            ),
          },
          {
            id: "done",
            title: "Ready",
            content: error ? (
              <p className="flex items-start gap-2 text-sm text-destructive" role="alert"><Icon name="circle-alert" className="mt-0.5 size-4 shrink-0" />{error}</p>
            ) : (
              <p className="text-sm text-muted-foreground">That is all for now. Sign in to your desktop.</p>
            ),
          },
        ]}
      />
    </div>
  );
}
