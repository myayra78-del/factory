import { ArrowLeft, ArrowRight, ExternalLink, RotateCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { WorkTab } from "@/lib/boss/types";
import { step, visit } from "@/lib/browser/workspace";
import { toUrl } from "@/lib/browser/address";

export function AddressBar({ tab, big = false }: { tab: WorkTab; big?: boolean }) {
  const url = tab.history[tab.at] ?? "";
  const [text, setText] = useState(url);
  useEffect(() => setText(url), [url]);
  const send = (event: FormEvent) => {
    event.preventDefault();
    const next = toUrl(text);
    if (next) visit(tab.id, next);
  };
  return (
    <form onSubmit={send} className="flex min-w-0 flex-1 gap-2">
      <input
        aria-label="Website address or search"
        placeholder="Type a website or search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="well h-10 w-full min-w-0 rounded-lg px-3 text-sm"
      />
      {big && <Button type="submit">Go</Button>}
    </form>
  );
}

export function WorkspaceBrowserIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect
        x="2"
        y="3"
        width="20"
        height="18"
        rx="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M3 8h18M7 16l3-5 3 5 3-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="6" cy="5.5" r=".7" fill="currentColor" />
    </svg>
  );
}

/** No proxy or server checks: visitor-controlled external navigation only. */
export function LocalWebTab({ tab }: { tab: WorkTab }) {
  const url = tab.history[tab.at] ?? "";
  const [embed, setEmbed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => setEmbed(false), [url]);
  return (
    <section aria-label="Workspace Browser" className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b p-2">
        <WorkspaceBrowserIcon className="mr-1 size-5 shrink-0 text-iris" />
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Back"
          disabled={tab.at === 0}
          onClick={() => {
            setEmbed(false);
            step(tab.id, -1);
          }}
        >
          <ArrowLeft />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Forward"
          disabled={tab.at >= tab.history.length - 1}
          onClick={() => {
            setEmbed(false);
            step(tab.id, 1);
          }}
        >
          <ArrowRight />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Reload website"
          onClick={() => setRound((n) => n + 1)}
        >
          <RotateCw />
        </Button>
        <AddressBar tab={tab} />
      </div>
      {embed ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 p-2 text-xs text-muted-foreground">
            <span>Some websites block embedded viewing.</span>
            <Button size="sm" variant="ghost" onClick={() => setEmbed(false)}>
              Show fallback
            </Button>
          </div>
          <iframe
            key={`${url}-${round}`}
            src={url}
            title="Workspace website"
            sandbox="allow-scripts allow-forms"
            referrerPolicy="no-referrer"
            className="min-h-0 flex-1 bg-offwhite"
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-start justify-center gap-4 overflow-auto p-6">
          <WorkspaceBrowserIcon className="size-12 text-iris" />
          <h2 className="text-2xl font-semibold">Software Vala / AYRA Browser</h2>
          <p className="max-w-lg break-words text-muted-foreground">{url}</p>
          <p className="max-w-lg text-sm text-muted-foreground">
            Open websites in their own tab, or try the restricted embedded view. No private
            workspace files or chat are sent to the website. Blocked embeds cannot be detected
            reliably by the browser.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open website
              </a>
            </Button>
            <Button variant="secondary" onClick={() => { if (new URL(url).origin !== window.location.origin) setEmbed(true); }}>
              Try sandboxed view
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
