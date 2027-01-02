import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LocalVoiceCall, type CallState } from "@/lib/boss/local-call";
import { stopLocalAudio } from "@/lib/boss/local-audio";
import { hush } from "@/lib/boss/voice";
import { GeminiVoiceCall } from "./gemini-voice-call";

export function VoiceCall({
  audioOnly,
  onAudioOnly,
}: {
  audioOnly: boolean;
  onAudioOnly: (value: boolean) => void;
}) {
  const [state, setState] = useState<CallState>({
    active: false,
    phase: "Muted",
    transcript: "",
    reply: "",
    notice: "Local rehearsal — no AI service connected.",
    level: 0,
    continuous: true,
  });
  const [live, setLive] = useState(false);
  const [text, setText] = useState("");
  const [muted, setMuted] = useState(false);
  const [file, setFile] = useState<File>();
  const controller = useRef<LocalVoiceCall | null>(null);
  const holdButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    stopLocalAudio();
    hush();
    const call = new LocalVoiceCall(setState);
    controller.current = call;
    const hidden = () => {
      if (document.hidden) {
        call.stop();
        setMuted(false);
      }
    };
    const blur = () => call.hold(false);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", hidden);
    window.addEventListener("blur", blur);
    return () => {
      call.stop();
      controller.current = null;
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", hidden);
      window.removeEventListener("blur", blur);
    };
  }, []);
  if (live)
    return (
      <GeminiVoiceCall
        audioOnly={audioOnly}
        onAudioOnly={onAudioOnly}
        onBack={() => setLive(false)}
      />
    );
  return (
    <section
      aria-label="Face-to-face voice call"
      className="mx-3 mb-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-navy p-3 text-xs"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Face-to-face · Local rehearsal</h3>
        <span
          role="status"
          aria-label="Call phase"
          className="rounded-full border border-mint/35 bg-mint/10 px-2 py-1 text-mint"
        >
          {state.phase}
        </span>
      </div>
      <div
        className="mt-2 h-24 shrink-0 overflow-y-auto rounded-lg border border-border bg-navy-deep p-3"
        role="log"
        aria-label="Call transcript and reply"
        tabIndex={0}
      >
        <p className="break-words">
          <span className="text-muted-foreground">You · </span>
          {state.transcript || "Speak with installed on-device recognition, or type below."}
        </p>
        <p className="mt-2 break-words">
          <span className="text-muted-foreground">AYRA · </span>
          {state.reply || "Your rehearsal reply will appear here."}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Button
          size="sm"
          className="mt-2"
          onClick={() => {
            controller.current?.stop();
            setLive(true);
          }}
        >
          Gemini live · key connected
        </Button>
        <p className="mt-2 text-muted-foreground">
          No remote voice or AI. Streaming below is scripted rehearsal text; Test Voice plays local
          calibration tones or your recording.
        </p>
        <label className="mt-3 flex items-center gap-2">
          <input
            type="checkbox"
            checked={audioOnly}
            onChange={(e) => onAudioOnly(e.target.checked)}
          />
          Low-GPU Audio-Only
        </label>
        <label className="mt-2 flex items-center gap-2">
          <input
            type="checkbox"
            checked={state.continuous}
            onChange={(e) => controller.current?.setContinuous(e.target.checked)}
          />
          Continuous microphone
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={state.active}
            onClick={() => {
              setMuted(false);
              void controller.current?.start();
            }}
          >
            Start rehearsal
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!state.active}
            onClick={() => {
              controller.current?.stop();
              setMuted(false);
            }}
          >
            End call
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!state.active}
            onClick={() => {
              const value = !muted;
              setMuted(value);
              controller.current?.mute(value);
            }}
          >
            {muted ? "Unmute mic" : "Mute mic"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!state.active}
            onClick={() => controller.current?.interrupt()}
          >
            Interrupt
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void controller.current?.testVoice(file);
            }}
          >
            Test Voice
          </Button>
        </div>
        {!state.continuous && (
          <Button
            ref={holdButton}
            size="sm"
            className="mt-2 touch-none"
            disabled={!state.active || muted}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              controller.current?.hold(true);
            }}
            onPointerUp={() => controller.current?.hold(false)}
            onPointerCancel={() => controller.current?.hold(false)}
            onLostPointerCapture={() => controller.current?.hold(false)}
            onKeyDown={(e) => {
              if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                e.preventDefault();
                controller.current?.hold(true);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                controller.current?.hold(false);
              }
            }}
            onBlur={() => controller.current?.hold(false)}
          >
            Hold to talk
          </Button>
        )}
        <p className="mt-2 text-muted-foreground">
          Mic level: {Math.round(state.level * 100)}% · Speech lasting 120 ms can interrupt
          playback. Headphones reduce false interruptions from speaker echo.
        </p>
        <p className="mt-2 text-mint" aria-live="polite">
          {state.notice}
        </p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void controller.current?.reply(text, file);
            setText("");
          }}
        >
          <Input
            aria-label="Local call transcript"
            placeholder="Type a transcript"
            className="min-w-0 flex-1"
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
          />
          <Button size="sm" type="submit" disabled={!state.active || !text.trim()}>
            Rehearse
          </Button>
        </form>
        <label className="mt-3 flex flex-col gap-1 text-muted-foreground">
          Optional local voice recording
          <input
            aria-label="Call audio recording"
            type="file"
            accept="audio/*"
            className="w-full min-w-0 text-xs"
            onChange={(e) => setFile(e.target.files?.[0])}
          />
        </label>
        {file && (
          <Button size="sm" variant="ghost" onClick={() => setFile(undefined)}>
            Use calibration tones
          </Button>
        )}
        <fieldset className="mt-3 rounded-lg border border-border p-2" disabled>
          <legend>BYOK · disconnected</legend>
          <Input
            type="password"
            aria-label="BYOK voice key"
            placeholder="Disabled in local-only rehearsal"
            autoComplete="off"
          />
          <p className="mt-1 text-muted-foreground">
            No keys collected or saved. Gemini/compatible voice connection is off by your choice; a
            real call needs secure short-lived credentials.
          </p>
        </fieldset>
        <p className="mt-3 text-muted-foreground">
          Mobile reality: screen-lock may pause mic capture even if audio playback continues. This
          rehearsal ends when the page is hidden; keep it visible and restart manually.
        </p>
        <p className="mt-2 text-muted-foreground">
          Lip opening follows the local audio envelope, not phoneme-accurate visemes. No camera or
          face video is captured.
        </p>
      </div>
    </section>
  );
}
