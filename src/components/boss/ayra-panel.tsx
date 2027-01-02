import {
  ArrowUp,
  Check,
  ChevronDown,
  Mic,
  PanelRightClose,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { viewTitle } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import { hush, listen, stopListening, tellAyra, useAyra } from "@/lib/boss/voice";
import { playLocalAudio, stopLocalAudio } from "@/lib/boss/local-audio";
import { cn } from "@/lib/utils";

import { AyraFigure } from "./ayra-figure";
import { BrainPanel, KeyPanel } from "./key-brain";
import { Choice } from "./kit";
import { TaskExecution } from "./task-execution";

type Side = "talk" | "key" | "brain" | "tasks";
const MODE_WORDS = {
  idle: "Ready for you",
  listening: "Listening",
  thinking: "Working on it",
  speaking: "Speaking",
};

/** Chooses who AYRA works with. The chat and BRAIN follow, each agent with its own. */
function PartnerPicker({ immersive }: { immersive: boolean }) {
  const { agents, talkTo, quiet } = useBoss();
  const partner = agents.find((a) => a.id === talkTo);
  const pick = (id: string) => quiet((s) => void (s.talkTo = id));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Working with ${partner?.name ?? "AYRA"}. Choose someone else`}
          className={cn(
            "flex cursor-pointer items-center gap-1.5 text-sm font-medium",
            immersive
              ? "key h-11 rounded-xl px-3.5 text-foreground [--face:var(--navy-lift)]"
              : "-ml-2 mt-1 h-7 rounded-md px-2 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground",
          )}
        >
          {partner
            ? immersive
              ? partner.name
              : `With ${partner.name}`
            : immersive
              ? "AYRA"
              : "AI CEO"}
          <ChevronDown aria-hidden className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56 rounded-xl p-1.5">
        {[{ id: "ayra", name: "AYRA", role: "AI CEO", on: true }, ...agents].map((a) => (
          <DropdownMenuItem
            key={a.id}
            onSelect={() => pick(a.id)}
            className="cursor-pointer gap-3 rounded-lg px-3 py-2"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{a.name}</span>
              <span className="block text-xs text-muted-foreground">
                {a.role}
                {a.on ? "" : ", off"}
              </span>
            </span>
            {(partner?.id ?? "ayra") === a.id && <Check className="size-4 text-mint" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** AYRA's zone. `immersive` is the phone version: she fills the screen behind the chat. */
export function AyraPanel({
  immersive = false,
  corner,
  localOnly = false,
}: {
  immersive?: boolean;
  corner?: ReactNode;
  localOnly?: boolean;
}) {
  const [side, setSide] = useState<Side>("talk");
  const mode = useAyra((s) => s.mode);
  const quiet = useBoss((s) => s.quiet);
  const voice = useBoss((s) => s.prefs.voice);
  const talking = side === "talk";
  const [audioError, setAudioError] = useState("");
  useEffect(() => () => stopLocalAudio(), []);

  const controls = (
    <div className="flex items-center gap-2">
      {immersive && <PartnerPicker immersive />}
      <Button
        size="icon-sm"
        variant="secondary"
        aria-label={voice ? "Turn AYRA's voice off" : "Turn AYRA's voice on"}
        aria-pressed={voice}
        onClick={() => {
          if (voice) {
            stopLocalAudio();
            hush();
          }
          quiet((s) => void (s.prefs.voice = !voice));
        }}
      >
        {voice ? <Volume2 /> : <VolumeX />}
      </Button>
      {!immersive && (
        <Button
          size="icon-sm"
          variant="secondary"
          aria-label="Hide AYRA"
          onClick={() => {
            hush();
            quiet((s) => void (s.prefs.ayraOpen = false));
          }}
        >
          <PanelRightClose />
        </Button>
      )}
    </div>
  );

  return (
    <aside
      aria-label="AYRA AI CEO"
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-navy-deep"
    >
      <AyraFigure
        className={cn(
          immersive && talking
            ? "absolute inset-0"
            : "relative w-full shrink-0 transition-[height] duration-500",
          !(immersive && talking) && (talking ? "h-[53%]" : "ayra-short h-40"),
        )}
      />
      <div className="relative order-first flex shrink-0 items-center justify-between gap-3 px-4 py-2">
        {corner ?? (
          <div>
            <h2 className="text-2xl leading-none font-semibold">AYRA</h2>
            <PartnerPicker immersive={false} />
          </div>
        )}
        {controls}
      </div>

      <div
        className={cn(
          "relative z-10 flex min-h-0 flex-col",
          immersive && talking
            ? "mt-auto max-h-[52%] bg-linear-to-t from-navy-deep from-72% to-transparent pt-12"
            : "flex-1",
        )}
      >
        <div className="ayra-controls-row">
          <Choice<Side>
            small
            label="AYRA panel"
            value={side}
            onChange={setSide}
            options={[
              { id: "talk", name: "Talk" },
              { id: "key", name: "KEY" },
              { id: "brain", name: "BRAIN" },
              ...(!localOnly ? [{ id: "tasks" as const, name: "Tasks" }] : []),
            ]}
          />
          <span className="flex items-center gap-2 text-sm font-medium" role="status">
            {mode === "speaking" || mode === "listening" ? (
              <span aria-hidden className="level flex h-4 items-center gap-[3px]">
                {[0, 140, 280, 90].map((d) => (
                  <span
                    key={d}
                    className="h-full w-[3px] rounded-full bg-mint"
                    style={{ animationDelay: `${d}ms` }}
                  />
                ))}
              </span>
            ) : null}
            {MODE_WORDS[mode]}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2 px-3 pb-2 text-xs text-muted-foreground">
          <label className="cursor-pointer rounded-md border border-border bg-navy px-2 py-1 text-foreground">
            Local audio
            <input
              type="file"
              accept="audio/*"
              aria-label="Play local audio with AYRA"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setAudioError("");
                  void playLocalAudio(file).catch((error: unknown) =>
                    setAudioError(error instanceof Error ? error.message : "Audio could not play."),
                  );
                }
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              stopLocalAudio();
              hush();
            }}
            className="cursor-pointer rounded-md px-2 py-1 hover:bg-foreground/10"
          >
            Stop audio
          </button>
          <span>On-device only</span>
        </div>
        {audioError && (
          <p role="alert" className="px-3 text-xs text-destructive">
            {audioError}
          </p>
        )}
        {talking ? (
          <Talk immersive={immersive} localOnly={localOnly} />
        ) : side === "tasks" ? (
          <TaskExecution compact />
        ) : side === "key" ? (
          <KeyPanel />
        ) : (
          <BrainPanel />
        )}
      </div>
    </aside>
  );
}

const PARTNER_STARTERS = ["Add task Prepare a weekly plan by Friday", "What do you remember?"];
const STARTERS = ["Brief me", "What is waiting for me?", "Add task Call the bank tomorrow"];

function Talk({ immersive, localOnly }: { immersive: boolean; localOnly: boolean }) {
  const all = useBoss((s) => s.chat);
  const partner = useBoss((s) => s.agents.find((a) => a.id === s.talkTo));
  const chat = all.filter((l) => (l.with ?? "ayra") === (partner?.id ?? "ayra"));
  const mode = useAyra((s) => s.mode);
  const heard = useAyra((s) => s.heard);
  const problem = useAyra((s) => s.problem);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const go = useGo();
  // On a phone the chat stays in front; the reply offers the page as a link instead.
  const open = immersive ? undefined : go;

  useEffect(() => {
    end.current?.parentElement?.scrollTo({ top: end.current.parentElement.scrollHeight });
  }, [chat.length, heard, problem]);

  const send = (e: FormEvent) => {
    e.preventDefault();
    stopLocalAudio();
    tellAyra(text, open);
    setText("");
  };

  return (
    <>
      <div
        className={cn("min-h-0 flex-1 overflow-y-auto px-4", immersive && "min-h-28")}
        aria-live="polite"
        tabIndex={0}
        role="log"
        aria-label="Conversation with AYRA"
      >
        {chat.length === 0 && (
          <div className="pb-2">
            <p className="text-[0.9375rem] leading-relaxed">
              {partner
                ? `What should I pass to ${partner.name}? Tasks and memories you give here go to ${partner.name} only.`
                : localOnly
                  ? "Your workspace companion. Type a local command or play an audio file to see AYRA’s mouth cues."
                  : "Tell me what you need. Chat follows local commands; use an audio file to try on-device mouth cues."}
            </p>
            {!localOnly && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(partner ? PARTNER_STARTERS : STARTERS).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => tellAyra(s, open)}
                    className="cursor-pointer rounded-lg border border-mint/35 bg-ink/50 px-3 py-2 text-left text-sm font-medium transition-colors hover:border-mint hover:bg-mint/12"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <ol className="space-y-3 pb-3">
          {chat.map((line) => (
            <li key={line.id} className={cn("flex flex-col", line.who === "boss" && "items-end")}>
              <p
                className={cn(
                  "max-w-[88%] text-[0.9375rem] leading-snug break-words",
                  line.who === "boss"
                    ? "rounded-xl rounded-br-sm bg-mint px-3.5 py-2 font-medium text-ink"
                    : "rounded-xl rounded-bl-sm bg-ink/60 px-3.5 py-2.5",
                )}
              >
                {line.text}
              </p>
              {line.view && (
                <button
                  type="button"
                  onClick={() => go(line.view ?? "home")}
                  className="mt-2 cursor-pointer self-start rounded-lg border border-iris/30 bg-iris/15 px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-iris/25"
                >
                  Open {viewTitle(line.view)}
                </button>
              )}
            </li>
          ))}
          {heard && <li className="text-right text-[0.9375rem] text-muted-foreground">{heard}</li>}
          {problem && (
            <li role="alert" className="text-sm text-destructive">
              {problem}
            </li>
          )}
        </ol>
        <div ref={end} />
      </div>
      <form
        onSubmit={send}
        className="flex items-center gap-2 p-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tell AYRA what to do"
          aria-label="Message to AYRA"
          autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-xl text-base md:text-[0.9375rem]"
        />
        {text.trim() ? (
          <Button type="submit" size="icon" className="size-11 rounded-xl" aria-label="Send">
            <ArrowUp className="size-5!" />
          </Button>
        ) : mode === "speaking" ? (
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="size-11 rounded-xl"
            aria-label="Stop speaking"
            onClick={() => {
              stopLocalAudio();
              hush();
            }}
          >
            <Square />
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            variant={mode === "listening" ? "lime" : "default"}
            className="size-11 rounded-xl"
            aria-label={mode === "listening" ? "Stop listening" : "Speak to AYRA"}
            onClick={() => (mode === "listening" ? stopListening() : listen(open))}
          >
            <Mic className="size-5!" />
          </Button>
        )}
      </form>
    </>
  );
}
