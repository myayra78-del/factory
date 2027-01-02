import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createGeminiLiveToken } from "@/lib/boss/gemini.functions";
import { GeminiLiveCall, type GeminiState } from "@/lib/boss/gemini-live";

export function GeminiVoiceCall({
  audioOnly,
  onAudioOnly,
  onBack,
}: {
  audioOnly: boolean;
  onAudioOnly: (value: boolean) => void;
  onBack: () => void;
}) {
  const [state, setState] = useState<GeminiState>({
    active: false,
    starting: false,
    connected: false,
    phase: "Muted",
    transcript: "",
    reply: "",
    notice: "Gemini key connected securely. Sign in and start a live test.",
    level: 0,
    continuous: true,
  });
  const [consent, setConsent] = useState(false),
    [text, setText] = useState(""),
    [muted, setMuted] = useState(false),
    [signing, setSigning] = useState(false),
    [error, setError] = useState("");
  const call = useRef<GeminiLiveCall | null>(null);
  const client = useQueryClient();
  const account = useQuery({
    queryKey: ["live-voice-account"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      return error ? null : data.user;
    },
  });
  const token = useServerFn(createGeminiLiveToken);
  const mutation = useMutation({
    mutationFn: () => token({ data: { consent: true } }),
    retry: false,
  });
  const obtain = useRef(mutation.mutateAsync);
  obtain.current = mutation.mutateAsync;
  useEffect(() => {
    const controller = new GeminiLiveCall(setState);
    call.current = controller;
    const hidden = () => {
      if (document.hidden) controller.stop();
    };
    const leave = () => controller.stop();
    const blur = () => controller.hold(false);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leave);
    window.addEventListener("blur", blur);
    return () => {
      controller.stop();
      call.current = null;
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("blur", blur);
    };
  }, []);
  useEffect(() => {
    if (account.isSuccess && !account.data) call.current?.stop();
  }, [account.isSuccess, account.data]);
  async function signIn() {
    setSigning(true);
    setError("");
    try {
      const result = await lovable.auth.signInWithOAuth("lovable", {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw result.error;
      await client.invalidateQueries({ queryKey: ["live-voice-account"] });
    } catch {
      setError("Sign-in did not complete. Please try again.");
    } finally {
      setSigning(false);
    }
  }
  return (
    <section
      aria-label="Gemini live voice call"
      className="mx-3 mb-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-navy p-3 text-xs"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Face-to-face · Gemini Live</h3>
        <span
          role="status"
          aria-label="Live call phase"
          className="rounded-full border border-mint/35 bg-mint/10 px-2 py-1 text-mint"
        >
          {state.starting ? "Connecting" : state.phase}
        </span>
      </div>
      <div
        role="log"
        aria-label="Live transcript and reply"
        tabIndex={0}
        className="mt-2 h-24 shrink-0 overflow-y-auto rounded-lg border border-border bg-navy-deep p-3"
      >
        <p className="break-words">
          You · {state.transcript || "Your live transcript appears here."}
        </p>
        <p className="mt-2 break-words">
          AYRA · {state.reply || "Real Gemini replies appear here—not rehearsal text."}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <p className="mt-2 text-mint" aria-live="polite">
          {state.notice}
        </p>
        <p className="mt-2 text-muted-foreground">
          Your Gemini key is held by the secure connector, not this browser. Model: Gemini 4 Live.
          Single-use session, up to five minutes; no automatic reconnection.
        </p>
        {!account.data && (
          <Button
            size="sm"
            variant="outline"
            className="mt-2"
            disabled={signing || account.isPending}
            onClick={() => void signIn()}
          >
            <LovableMark />
            Continue with Lovable
          </Button>
        )}
        <label className="mt-3 flex items-start gap-2">
          <input
            type="checkbox"
            checked={consent}
            disabled={state.active}
            onChange={(e) => setConsent(e.target.checked)}
          />
          I agree to send microphone audio and typed call text to Google Gemini using the connected
          key and its quota. No camera, AYRA photo or Factory records are sent.
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={state.active || !consent || !account.data || mutation.isPending}
            onClick={() => {
              setMuted(false);
              void call.current?.start(() => obtain.current());
            }}
          >
            Start live test
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!state.active}
            onClick={() => {
              call.current?.stop();
              setMuted(false);
            }}
          >
            End live call
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!state.connected}
            onClick={() => {
              const value = !muted;
              setMuted(value);
              call.current?.mute(value);
            }}
          >
            {muted ? "Unmute live mic" : "Mute live mic"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!state.connected}
            onClick={() => call.current?.interrupt()}
          >
            Interrupt live reply
          </Button>
        </div>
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
            onChange={(e) => call.current?.setContinuous(e.target.checked)}
          />
          Continuous live microphone
        </label>
        {!state.continuous && (
          <Button
            size="sm"
            className="mt-2 touch-none"
            disabled={!state.connected || muted}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              call.current?.hold(true);
            }}
            onPointerUp={() => call.current?.hold(false)}
            onPointerCancel={() => call.current?.hold(false)}
            onLostPointerCapture={() => call.current?.hold(false)}
            onKeyDown={(e) => {
              if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                e.preventDefault();
                call.current?.hold(true);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                call.current?.hold(false);
              }
            }}
            onBlur={() => call.current?.hold(false)}
          >
            Hold to talk live
          </Button>
        )}
        <p className="mt-2 text-muted-foreground">
          Mic level: {Math.round(state.level * 100)}% · Use headphones for reliable interruption and
          to avoid speaker echo.
        </p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            call.current?.text(text);
            setText("");
          }}
        >
          <Input
            aria-label="Message in live call"
            placeholder="Ask AYRA live"
            className="min-w-0 flex-1"
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
          />
          <Button size="sm" type="submit" disabled={!state.connected || !text.trim()}>
            Send live
          </Button>
        </form>
        {(error || mutation.error) && (
          <p role="alert" className="mt-2 text-destructive">
            {error || "Live setup failed. Check the call status above; no automatic retry."}
          </p>
        )}
        <p className="mt-3 text-muted-foreground">
          Mobile screen-lock may pause microphone capture even if audio playback continues. This
          test ends when the page is hidden; keep it visible and restart manually. Lip opening
          follows received audio amplitude, not exact phonemes.
        </p>
        <p className="mt-2 text-muted-foreground">
          This shared connected key pays for signed-in app users’ tests. Keep access to this test
          app private.
        </p>
        <Button
          size="sm"
          variant="ghost"
          className="mt-2"
          onClick={() => {
            call.current?.stop();
            onBack();
          }}
        >
          Back to local rehearsal
        </Button>
      </div>
    </section>
  );
}
