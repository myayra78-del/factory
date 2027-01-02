import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DEFAULT_READ_SCRIPT,
  localReadVoices,
  parseReadScript,
  runScriptRead,
  type ReadDiagnostic,
} from "@/lib/boss/script-read";
import { stopLocalAudio } from "@/lib/boss/local-audio";

const ms = (value: number | null) => (value === null ? "N/A" : `${Math.round(value)} ms`);
export function ScriptReadTest() {
  const root = useRef<HTMLElement>(null);
  const run = useRef<ReturnType<typeof runScriptRead> | null>(null);
  const [script, setScript] = useState(DEFAULT_READ_SCRIPT);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceId, setVoiceId] = useState("");
  const [rows, setRows] = useState<ReadDiagnostic[]>([]);
  const [active, setActive] = useState(-1);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [edited, setEdited] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const update = () => {
      const local = localReadVoices(window.speechSynthesis?.getVoices() ?? []);
      setVoices(local);
      setVoiceId((id) =>
        local.some((v) => v.voiceURI === id)
          ? id
          : ((
              local.find((v) => v.lang.startsWith("hi")) ??
              local.find((v) => v.lang === "en-IN") ??
              local[0]
            )?.voiceURI ?? ""),
      );
    };
    update();
    window.speechSynthesis?.addEventListener("voiceschanged", update);
    return () => {
      mounted.current = false;
      run.current?.cancel();
      window.speechSynthesis?.removeEventListener("voiceschanged", update);
    };
  }, []);
  const start = () => {
    setError("");
    try {
      const pairs = parseReadScript(script);
      const voice = voices.find((v) => v.voiceURI === voiceId);
      if (!voice)
        throw new Error(
          "No installed on-device voice is available. Install a system voice and reopen this test. Remote voices are never used.",
        );
      const figure = root.current?.closest("aside")?.querySelector<HTMLElement>(".ayra-figure");
      if (!figure) throw new Error("The avatar is not ready. Reopen the read test.");
      stopLocalAudio();
      setRunning(true);
      run.current = runScriptRead(pairs, voice, figure, (next, index) => {
        if (!mounted.current) return;
        setRows(next);
        setActive(index);
      });
      void run.current.done.then(() => {
        if (mounted.current) setRunning(false);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The script could not start.");
      setRunning(false);
    }
  };
  const current =
    active >= 0
      ? rows[active]
      : rows
          .slice()
          .reverse()
          .find((row) => row.status !== "pending");
  const finished = rows.filter((r) => r.status === "complete").length;
  return (
    <section
      ref={root}
      aria-label="Q&A Script Read Test"
      className="mx-3 mb-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-navy/60"
    >
      <div className="shrink-0 border-b border-border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 flex-1 text-sm font-medium">Q&A read test</h3>
          <Button size="sm" variant="secondary" onClick={start} disabled={running}>
            Run script
          </Button>
          {running && (
            <Button size="sm" variant="ghost" onClick={() => run.current?.cancel()}>
              Stop test
            </Button>
          )}
        </div>
        <p role="status" className="mt-1 text-xs text-mint">
          {running
            ? `Reading answer ${active + 1} of ${rows.length}`
            : rows.length
              ? `${finished} of ${rows.length} answers completed`
              : "Ready · on-device voices only"}
        </p>
      </div>
      {current && (
        <div
          aria-label="Current Q&A reply"
          aria-live="polite"
          tabIndex={0}
          className="max-h-[40%] shrink-0 space-y-2 overflow-y-auto border-b border-mint/25 bg-navy p-3"
        >
          <p className="text-xs text-muted-foreground">Q: {current.question}</p>
          <p className="break-words text-sm">A: {current.answer}</p>
        </div>
      )}
      <div
        className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3"
        tabIndex={0}
        aria-label="Read test details"
      >
        <p className="text-xs leading-relaxed text-muted-foreground">
          Questions stay visible and silent; AYRA reads answers. Ellipses insert a 1-second
          closed-mouth pause. Local speech events are not a captured waveform; internal acoustic
          pauses and acoustic onset/tail are unmeasured.
        </p>
        <details open={edited} onToggle={(e) => setEdited(e.currentTarget.open)}>
          <summary className="cursor-pointer text-xs font-medium">Edit custom script</summary>
          <div className="mt-2 space-y-2">
            <label htmlFor="ayra-read-script" className="text-xs">
              Custom Q&A script
            </label>
            <Textarea
              id="ayra-read-script"
              value={script}
              onChange={(e) => setScript(e.target.value)}
              disabled={running}
              className="h-48 resize-y text-xs"
            />
            <Button
              size="sm"
              variant="ghost"
              disabled={running}
              onClick={() => setScript(DEFAULT_READ_SCRIPT)}
            >
              Restore supplied script
            </Button>
          </div>
        </details>
        <label className="block text-xs" htmlFor="ayra-read-voice">
          On-device voice
        </label>
        {voices.length ? (
          <Select value={voiceId} onValueChange={setVoiceId} disabled={running}>
            <SelectTrigger id="ayra-read-voice" className="w-full min-w-0 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {voices.map((v) => (
                <SelectItem key={v.voiceURI} value={v.voiceURI}>
                  {v.name} · {v.lang}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="text-xs text-muted-foreground">
            No on-device voices detected. No remote fallback.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Script claims and pricing are supplied by you, not independently verified. Hindi/Romanized
          pronunciation depends on the installed voice.
        </p>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        {!!rows.length && (
          <div aria-label="Per-line diagnostics" className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Frame-sampled diagnostics; onset/tail are relative to speech events. Jaw/lip peak is
              image-cue strength (0 / 0.5 / 1), not jaw displacement. Tilt is rendered rotation;
              blink count is visible overlay activations. Onset is the first open-mouth cue, so
              words starting with closed-lip consonants can have a longer onset lag.
            </p>
            {rows.map((row, index) => (
              <article
                key={index}
                aria-label={`Answer ${index + 1} diagnostics`}
                className="rounded-lg border border-border p-3 text-xs"
              >
                <h4 className="font-medium">
                  {index + 1}. {row.title}
                </h4>
                <p className="mt-1 text-mint">{row.status}</p>
                <p className="mt-2 break-words">Q: {row.question}</p>
                <p className="mt-1 break-words">A: {row.answer}</p>
                {row.status !== "pending" && (
                  <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-2 gap-y-1">
                    <dt>Onset lag · event→frame</dt>
                    <dd>{ms(row.onsetLagMs)}</dd>
                    <dt>Tail cutoff · event→frame</dt>
                    <dd>{ms(row.tailCutoffMs)}</dd>
                    <dt>Jaw/lip peak · cue</dt>
                    <dd>{row.jawLipPeak}</dd>
                    <dt>Blinks</dt>
                    <dd>{row.blinkCount}</dd>
                    <dt>Nod/tilt · rotation peak</dt>
                    <dd>{row.tiltPeakDeg.toFixed(2)}°</dd>
                    <dt>Silent-gap mouth drift</dt>
                    <dd>{ms(row.silentOpenMs)}</dd>
                    <dt>Sampled explicit silence</dt>
                    <dd>{ms(row.sampledSilenceMs)}</dd>
                    <dt>Ellipsis pause elapsed</dt>
                    <dd>{ms(row.pauseMs)}</dd>
                    <dt>Acoustic onset / tail</dt>
                    <dd>Unmeasured</dd>
                  </dl>
                )}
                {row.error && (
                  <p role="alert" className="mt-2 text-destructive">
                    {row.error}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
