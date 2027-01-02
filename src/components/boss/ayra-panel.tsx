import { ArrowUp, Brain, Mic } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { viewTitle } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import { hush, tellAyra, useAyra } from "@/lib/boss/voice";
import { playLocalAudio, startLocalMicrophone, stopLocalAudio } from "@/lib/boss/local-audio";
import { cn } from "@/lib/utils";

import { AyraFigure } from "./ayra-figure";
import { BrainPanel, KeyPanel } from "./key-brain";
import { ScriptReadTest } from "./script-read-test";
import { VoiceCall } from "./voice-call";

type Side = "talk" | "key" | "brain" | "tasks" | "read" | "call";
const MODE_WORDS = {
  idle: "Ready for you",
  listening: "Listening",
  thinking: "Working on it",
  speaking: "Speaking",
};

/** Shared local avatar and reply layout, including the compact phone view. */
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
  const [audioOnly, setAudioOnly] = useState(false);
  const mode = useAyra((s) => s.mode);
  const talking = side === "talk";
  const tasks = useBoss((s) => s.tasks);
  const [audioError, setAudioError] = useState("");
  useEffect(() => () => stopLocalAudio(), []);

  const microphone = () => {
    if (mode === "listening") {
      stopLocalAudio();
      return;
    }
    hush();
    setAudioError("");
    void startLocalMicrophone().catch((error: unknown) =>
      setAudioError(error instanceof Error ? error.message : "Microphone could not start."),
    );
  };

  return (
    <aside
      aria-label="AYRA AI CEO"
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-navy-deep"
    >
      {!(side === "call" && audioOnly) && (
        <AyraFigure
          className={cn(
            "relative w-full shrink-0 max-h-[480px]",
            side === "call" ? "h-[30%]" : side === "read" ? "h-[34%]" : "h-[46%]",
          )}
        />
      )}
      {corner && <div className="absolute left-3 top-3 z-10">{corner}</div>}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <div className="ayra-controls-row" aria-label="AYRA controls">
          <Button
            size="sm"
            variant={side === "key" ? "secondary" : "ghost"}
            aria-pressed={side === "key"}
            onClick={() => setSide(side === "key" ? "talk" : "key")}
          >
            KEY
          </Button>
          <Button
            size="sm"
            variant={side === "tasks" ? "secondary" : "ghost"}
            aria-pressed={side === "tasks"}
            onClick={() => setSide(side === "tasks" ? "talk" : "tasks")}
          >
            Task
          </Button>
          <Button
            size="icon-sm"
            variant={side === "brain" ? "secondary" : "ghost"}
            aria-label="BRAIN"
            aria-pressed={side === "brain"}
            onClick={() => setSide(side === "brain" ? "talk" : "brain")}
          >
            <Brain />
          </Button>
          <Button
            size="icon-sm"
            variant={mode === "listening" ? "lime" : "secondary"}
            aria-label={mode === "listening" ? "Stop listening" : "Speak to AYRA"}
            title="Local microphone only; not transcribed"
            aria-pressed={mode === "listening"}
            disabled={side === "read" || side === "call"}
            onClick={microphone}
          >
            <Mic />
          </Button>
        </div>
        {side !== "read" && side !== "call" && (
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
                      setAudioError(
                        error instanceof Error ? error.message : "Audio could not play.",
                      ),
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
            <button
              type="button"
              className="cursor-pointer rounded-md px-2 py-1 text-mint hover:bg-foreground/10"
              onClick={() => {
                stopLocalAudio();
                hush();
                setSide("read");
              }}
            >
              Read test
            </button>
            <button
              type="button"
              className="cursor-pointer rounded-md px-2 py-1 text-mint hover:bg-foreground/10"
              onClick={() => {
                stopLocalAudio();
                hush();
                setSide("call");
              }}
            >
              Voice call
            </button>
          </div>
        )}
        {audioError && (
          <p role="alert" className="px-3 text-xs text-destructive">
            {audioError}
          </p>
        )}
        {!talking && (
          <button
            type="button"
            onClick={() => setSide("talk")}
            className="mx-3 mb-2 shrink-0 cursor-pointer self-start text-xs text-mint"
          >
            Back to replies
          </button>
        )}
        {talking ? (
          <Talk immersive={immersive} localOnly={localOnly} />
        ) : side === "call" ? (
          <VoiceCall audioOnly={audioOnly} onAudioOnly={setAudioOnly} />
        ) : side === "read" ? (
          <ScriptReadTest />
        ) : side === "tasks" ? (
          <section aria-label="Local tasks" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
            <h3 className="mb-2 text-sm font-medium">Local tasks</h3>
            <p className="mb-3 text-xs text-muted-foreground">
              Local records only. No agent execution.
            </p>
            {tasks.length ? (
              <ul className="space-y-2">
                {tasks.map((task) => (
                  <li key={task.id} className="rounded-lg border border-border bg-navy p-3">
                    <p className="break-words text-sm">{task.title}</p>
                    <span className="text-xs text-muted-foreground">{task.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No local tasks yet.</p>
            )}
          </section>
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
    if (chat.length || heard || problem)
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
        className="mx-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-navy/60"
        aria-label="AYRA replies"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
          <span className="text-xs font-medium text-muted-foreground">Reply</span>
          <span role="status" className="whitespace-nowrap text-xs text-mint">
            {MODE_WORDS[mode]}
          </span>
        </div>
        <div
          className="min-h-0 flex-1 overflow-y-auto p-3"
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
                    ? "I’m here with you. Type a local command, or play audio to see on-device mouth cues."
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
            {heard && (
              <li className="text-right text-[0.9375rem] text-muted-foreground">{heard}</li>
            )}
            {problem && (
              <li role="alert" className="text-sm text-destructive">
                {problem}
              </li>
            )}
          </ol>
          <div ref={end} />
        </div>
      </div>
      <form
        onSubmit={send}
        className="flex shrink-0 items-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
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
        ) : null}
      </form>
    </>
  );
}
