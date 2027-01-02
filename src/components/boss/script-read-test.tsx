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
import { calibrationAudio, runScriptAudio, type AudioDiagnostic } from "@/lib/boss/script-audio";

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
  const [audioMode, setAudioMode] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [answerId, setAnswerId] = useState("0");
  const [calibration, setCalibration] = useState(false);
  const refreshVoices = useRef<() => void>(() => {});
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
    refreshVoices.current = update;
    window.speechSynthesis?.addEventListener("voiceschanged", update);
    return () => {
      mounted.current = false;
      run.current?.cancel();
      window.speechSynthesis?.removeEventListener("voiceschanged", update);
    };
  }, []);
  const start = (calibrate = false) => {
    setError("");
    try {
      const pairs = parseReadScript(script);
      const voice = voices.find((v) => v.voiceURI === voiceId);
      if (!calibrate && !audioMode && !voice)
        throw new Error(
          "No installed on-device voice is available. Install a system voice and reopen this test. Remote voices are never used.",
        );
      const figure = root.current?.closest("aside")?.querySelector<HTMLElement>(".ayra-figure");
      if (!figure) throw new Error("The avatar is not ready. Reopen the read test.");
      stopLocalAudio();
      setRunning(true);
      setCalibration(calibrate);
      const update = (next: ReadDiagnostic[], index: number) => {
        if (!mounted.current) return;
        setRows(next);
        setActive(index);
      };
      if (calibrate) {
        setAudioMode(true);
        const tone = calibrationAudio();
        run.current = runScriptAudio(
          pairs,
          pairs.map(() => tone),
          figure,
          update,
        );
      } else if (audioMode) {
        if (!file)
          throw new Error(
            "Choose an optional local audio file, or use Run local calibration without a file.",
          );
        const pair = pairs[Number(answerId)] ?? pairs[0];
        if (!pair) throw new Error("No answer is available.");
        run.current = runScriptAudio([pair], [file], figure, update);
      } else {
        run.current = runScriptRead(pairs, voice!, figure, update);
      }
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
  let pairLabels: string[] = [];
  try {
    pairLabels = parseReadScript(script).map((pair) => pair.title);
  } catch {
    /* Run reports validation errors. */
  }
  return (
    <section
      ref={root}
      aria-label="Q&A Script Read Test"
      className="mx-3 mb-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-navy/60"
    >
      <div className="shrink-0 border-b border-border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 flex-1 text-sm font-medium">Q&A read test</h3>
          <Button size="sm" variant="secondary" onClick={() => start()} disabled={running}>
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
        {calibration && (
          <p className="mt-1 text-xs text-muted-foreground">
            Calibration tones only — not spoken Q&A.
          </p>
        )}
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
          {audioMode ? (
            "Local files are decoded and played on this device. Timing uses 5 ms RMS waveform windows and the audio clock, not speech events. Include the one-second pause in answer 5’s recording. File contents are not transcribed or checked against the script. Speaker/device latency is not measured."
          ) : (
            <>
              Questions stay visible and silent; AYRA reads answers. Ellipses insert a 1-second
              closed-mouth pause. Local speech events are not a captured waveform; internal acoustic
              pauses and acoustic onset/tail are unmeasured.
            </>
          )}
        </p>
        <section
          aria-label="Local voice setup"
          className="space-y-2 rounded-lg border border-border p-3 text-xs"
        >
          <h4 className="font-medium">Local voice setup</h4>
          <p>{voices.length} installed on-device voices detected. Remote voices are excluded.</p>
          <ol className="list-decimal space-y-1 pl-4">
            <li>
              Install a system speech voice if needed. Downloads are an optional device setup step;
              this app does not download voices.
            </li>
            <li>Restart your browser, reopen Read test, then press Refresh local voices.</li>
            <li>
              Select a local voice and run the script. No local voice? Run local calibration without
              any file, or optionally select a single recording.
            </li>
          </ol>
          <p>
            Windows: see{" "}
            <a
              className="text-mint underline"
              href="https://support.microsoft.com/en-us/accessibility/windows/narrator/appendix-a-supported-languages-and-voices"
              target="_blank"
              rel="noreferrer"
            >
              Microsoft’s voice setup guide
            </a>
            . Mac: System Settings → Accessibility → Read & Speak; see{" "}
            <a
              className="text-mint underline"
              href="https://support.apple.com/guide/mac-help/change-read-speak-settings-for-accessibility-spch638/mac"
              target="_blank"
              rel="noreferrer"
            >
              Apple’s guide
            </a>
            . System voices may not be exposed by every browser.
          </p>
          <Button
            size="sm"
            variant="secondary"
            disabled={running}
            onClick={() => {
              refreshVoices.current();
              setError("");
            }}
          >
            Refresh local voices
          </Button>
          <Button size="sm" variant="secondary" disabled={running} onClick={() => start(true)}>
            Run local calibration
          </Button>
          <p>
            Calibration plays two gentle tones per line with a one-second silent gap. This checks
            Web Audio timing, not pronunciation or spoken answers. No downloads, remote voices or
            microphone required.
          </p>
        </section>
        <div className="flex flex-wrap gap-2" aria-label="Read test audio source">
          <Button
            size="sm"
            variant={!audioMode ? "secondary" : "ghost"}
            aria-pressed={!audioMode}
            disabled={running}
            onClick={() => {
              setAudioMode(false);
              setRows([]);
            }}
          >
            On-device voice
          </Button>
          <Button
            size="sm"
            variant={audioMode ? "secondary" : "ghost"}
            aria-pressed={audioMode}
            disabled={running}
            onClick={() => {
              setAudioMode(true);
              setRows([]);
            }}
          >
            Local audio timing
          </Button>
        </div>
        {audioMode && (
          <section aria-label="Local answer audio" className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Optional single recording, up to 20 MB / 2 minutes. Select the answer it belongs to.
              Files stay in page memory and are never uploaded. No recording needed for local
              calibration.
            </p>
            <Select
              value={answerId}
              onValueChange={(id) => {
                setAnswerId(id);
                setRows([]);
              }}
              disabled={running}
            >
              <SelectTrigger
                aria-label="Answer for local recording"
                className="w-full min-w-0 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pairLabels.map((title, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {i + 1}. {title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input
              key={script}
              type="file"
              accept="audio/*"
              aria-label="Optional local audio file"
              disabled={running}
              className="block w-full min-w-0 text-xs"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setRows([]);
              }}
            />
          </section>
        )}
        <details open={edited} onToggle={(e) => setEdited(e.currentTarget.open)}>
          <summary className="cursor-pointer text-xs font-medium">Edit custom script</summary>
          <div className="mt-2 space-y-2">
            <label htmlFor="ayra-read-script" className="text-xs">
              Custom Q&A script
            </label>
            <Textarea
              id="ayra-read-script"
              value={script}
              onChange={(e) => {
                setScript(e.target.value);
                setFile(null);
                setAnswerId("0");
                setRows([]);
              }}
              disabled={running}
              className="h-48 resize-y text-xs"
            />
            <Button
              size="sm"
              variant="ghost"
              disabled={running}
              onClick={() => {
                setScript(DEFAULT_READ_SCRIPT);
                setFile(null);
                setAnswerId("0");
                setRows([]);
              }}
            >
              Restore supplied script
            </Button>
          </div>
        </details>
        {!audioMode && (
          <>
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
          </>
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
              {audioMode
                ? "Waveform-to-render diagnostics use decoded PCM and the audio clock; threshold is RMS 0.015 and resolution is 5 ms plus animation frames. No microphone or speaker capture. "
                : "Frame-sampled diagnostics; onset/tail are relative to speech events. "}
              Jaw/lip peak is image-cue strength (0 / 0.5 / 1), not jaw displacement. Tilt is
              rendered rotation; blink count is visible overlay activations. Onset is the first
              open-mouth cue, so words starting with closed-lip consonants can have a longer onset
              lag.
              {audioMode &&
                " Small nonzero silence drift can reflect frame-to-frame settling at sound edges; it is reported rather than assumed to be zero."}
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
                {"basis" in row && (
                  <p className="mt-1 break-words">File: {(row as AudioDiagnostic).fileName}</p>
                )}
                <p className="mt-2 break-words">Q: {row.question}</p>
                <p className="mt-1 break-words">A: {row.answer}</p>
                {row.status !== "pending" && (
                  <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-2 gap-y-1 [&>dd]:break-words [&>dd]:text-right">
                    <dt>{"basis" in row ? "Onset lag · PCM→frame" : "Onset lag · event→frame"}</dt>
                    <dd>{ms(row.onsetLagMs)}</dd>
                    <dt>
                      {"basis" in row ? "Tail cutoff · PCM→frame" : "Tail cutoff · event→frame"}
                    </dt>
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
                    <dt>{"basis" in row ? "Waveform silence total" : "Ellipsis pause elapsed"}</dt>
                    <dd>
                      {ms(
                        "basis" in row ? (row as AudioDiagnostic).waveformSilenceMs : row.pauseMs,
                      )}
                    </dd>
                    <dt>Acoustic onset / tail</dt>
                    <dd>Unmeasured</dd>
                    {"basis" in row && (
                      <>
                        <dt>Timing basis</dt>
                        <dd>PCM / audio clock</dd>
                        <dt>Audio duration</dt>
                        <dd>{ms((row as AudioDiagnostic).audioDurationMs)}</dd>
                        <dt>Waveform RMS peak</dt>
                        <dd>{(row as AudioDiagnostic).rmsPeak.toFixed(3)}</dd>
                        <dt>First / last sound</dt>
                        <dd>
                          {ms((row as AudioDiagnostic).firstSoundMs)} /{" "}
                          {ms((row as AudioDiagnostic).lastSoundMs)}
                        </dd>
                      </>
                    )}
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
