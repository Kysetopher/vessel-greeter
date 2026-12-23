import { useEffect, useState } from "react";
import { Button, Icon } from "@chris/ui";
import { OnboardingFlow, ScreenShell } from "@chris/ui/screens";
import { VesselAnimation } from "@chris/brand";
import { host } from "./host";

type State = { installed: boolean; signed_in: boolean } | null;

/** One harness: its own status, and a button that opens its own sign-in (a terminal window; nothing passes through here). */
function HarnessRow({ id, name }: { id: string; name: string }) {
  const [st, setSt] = useState<State>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const poll = () => host.harnessStatus(id).then((s) => alive && setSt(s)).catch(() => {});
    void poll();
    const t = setInterval(poll, 3000);   // picks up the sign-in as soon as it finishes in the other window
    return () => { alive = false; clearInterval(t); };
  }, [id]);
  const label = !st ? "Checking…" : !st.installed ? "Not installed" : st.signed_in ? "Signed in" : "Signed out";
  return (
    <div className="flex items-center gap-3 border border-border px-3 py-2">
      <Icon name={st?.signed_in ? "check" : "bot"} className="size-4 shrink-0" />
      <div className="flex flex-1 flex-col">
        <span className="text-sm text-foreground">{name}</span>
        <span className="text-xs text-muted-foreground" role="status">{error || label}</span>
      </div>
      {st?.installed && !st.signed_in && (
        <Button type="button" variant="primary" onClick={() => { setError(""); host.harnessLogin(id).catch((e: Error) => setError(e.message)); }}>Sign in</Button>
      )}
    </div>
  );
}

/**
 * First run in the user's session (screenhost `#welcome`, a normal window): choose and sign in to your assistants. Each
 * harness signs in through its own flow in a terminal window; this only shows who is signed in. More harnesses
 * (Codex) and the theme follow as they are built (docs/iso.md → First boot).
 */
export function Welcome() {
  return (
    <ScreenShell logo={<VesselAnimation className="size-20 text-foreground" state="default" />}>
      <div className="w-[28rem] max-w-full">
        <OnboardingFlow
          finishLabel="Start"
          onFinish={() => void host.welcomeFinish().catch(() => {})}
          steps={[
            {
              id: "assistants",
              title: "Your assistants",
              skippable: true,
              content: (
                <div className="flex flex-col gap-2">
                  <HarnessRow id="claude" name="Claude Code" />
                  <div className="flex items-center gap-3 border border-border px-3 py-2">
                    <Icon name="bot" className="size-4 shrink-0" />
                    <div className="flex flex-1 flex-col">
                      <span className="text-sm text-foreground">Local assistant</span>
                      <span className="text-xs text-muted-foreground">Included. Runs on this computer.</span>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Sign in to the ones you use. You can add more later in Settings.</p>
                </div>
              ),
            },
            {
              id: "ready",
              title: "You're set",
              content: <p className="text-sm text-muted-foreground">Ask your assistant to change anything about this desktop. It asks before it does, and you can undo it.</p>,
            },
          ]}
        />
      </div>
    </ScreenShell>
  );
}
