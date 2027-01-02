import { hush, speak, useAyra } from "./voice";

export const DEFAULT_READ_SCRIPT = `# Freelancer Greeting & Warmth
Q: "Aur freelancer, kaise ho? Kya main connect kar doonga?"
A: "Main bilkul badhiya hoon, shukriya. Ji haan, aap bilkul connect kar sakte hain—main yahin ready hoon."

# Brand, Scale & Pricing Clarity
Q: "Koi naya client pooche to Software Vala ke baare mein kya boloon?"
A: "Software Vala par softwarevala.net ke zariye 5,000 se zyada business solutions milte hain, aur one-time lifetime access $249 mein hai."

# Franchise & Reseller Pitch
Q: "Franchise ya reseller partner ke saath kaise baat shuru karoon?"
A: "Unhe batayein ki hum franchise aur reseller channels ke saath kaam karte hain, aur ayraai.tech ke saath demo step-by-step dikha sakte hain."

# Offline & Local Readiness
Q: "Agar internet weak ho to offline setup ka kya jawab doon?"
A: "Unhe aaram se batayein ki local aur offline deployment ke options bhi hain, taaki kaam rukey nahi."

# WhatsApp Follow-Up & Turn-Taking Pause
Q: "Call ke baad WhatsApp pe follow-up bhejna ho to ek second ruk ke batao."
A: "Ek pal rukiye... ji, WhatsApp par clear summary aur next steps bhejna sabse aasan rahega, aur agar koi sawaal ho to main yahin hoon."`;

export type ReadPair = { title: string; question: string; answer: string };
export function parseReadScript(text: string): ReadPair[] {
  if (text.length > 12000) throw new Error("Keep the script below 12,000 characters.");
  const pairs: ReadPair[] = [];
  let title = "Custom Q&A";
  let question = "";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      if (question) throw new Error("Add an A: answer before the next heading.");
      title = line.replace(/^#+\s*/, "") || "Custom Q&A";
      continue;
    }
    const match = /^([QA]):\s*(.*)$/i.exec(line);
    if (!match)
      throw new Error("Use one Q: question and one A: answer per pair; # headings are optional.");
    const value = (match[2] ?? "").replace(/^["“]|["”]$/g, "").trim();
    if (!value) throw new Error("Questions and answers cannot be empty.");
    if (match[1]?.toUpperCase() === "Q") {
      if (question) throw new Error("Each Q: needs an A: before the next question.");
      question = value;
    } else {
      if (!question) throw new Error("Add a Q: question before each A: answer.");
      pairs.push({ title, question, answer: value });
      question = "";
    }
  }
  if (question) throw new Error("The final question needs an A: answer.");
  if (!pairs.length || pairs.length > 20) throw new Error("Use between 1 and 20 Q&A pairs.");
  return pairs;
}

/** Every ellipsis requests a real, closed-mouth, one-second inter-segment gap. */
export const answerSegments = (answer: string) =>
  answer
    .split(/\.{3}|…/)
    .map((s) => s.trim())
    .filter(Boolean);
export const localReadVoices = (voices: SpeechSynthesisVoice[]) =>
  voices.filter((v) => v.localService);

export type ReadDiagnostic = ReadPair & {
  status: "pending" | "reading" | "complete" | "stopped" | "failed";
  onsetLagMs: number | null;
  tailCutoffMs: number | null;
  jawLipPeak: number;
  blinkCount: number;
  tiltPeakDeg: number;
  silentOpenMs: number;
  sampledSilenceMs: number;
  pauseMs: number;
  error: string;
};
export const newDiagnostic = (pair: ReadPair): ReadDiagnostic => ({
  ...pair,
  status: "pending",
  onsetLagMs: null,
  tailCutoffMs: null,
  jawLipPeak: 0,
  blinkCount: 0,
  tiltPeakDeg: 0,
  silentOpenMs: 0,
  sampledSilenceMs: 0,
  pauseMs: 0,
  error: "",
});

/** Render sampling, not acoustic measurements or physical jaw displacement. */
export class ReadMeter {
  startedAt: number | null = null;
  endedAt: number | null = null;
  silent = true;
  private lastAt: number | null = null;
  private lastSilent = true;
  private lastOpen = false;
  private blink = false;
  constructor(public row: ReadDiagnostic) {}
  sample(at: number, peak: number, blink: boolean, tilt: number) {
    const dt = this.lastAt === null ? 0 : Math.max(0, at - this.lastAt);
    if (this.lastSilent && this.silent) {
      this.row.sampledSilenceMs += dt;
      if (this.lastOpen || peak > 0) this.row.silentOpenMs += dt;
    }
    if (this.startedAt !== null && this.row.onsetLagMs === null && peak > 0)
      this.row.onsetLagMs = Math.max(0, at - this.startedAt);
    if (this.endedAt !== null && peak === 0) {
      this.row.tailCutoffMs = Math.max(this.row.tailCutoffMs ?? 0, at - this.endedAt);
      this.endedAt = null;
    }
    this.row.jawLipPeak = Math.max(this.row.jawLipPeak, peak);
    this.row.tiltPeakDeg = Math.max(this.row.tiltPeakDeg, Math.abs(tilt));
    if (blink && !this.blink) this.row.blinkCount += 1;
    this.blink = blink;
    this.lastAt = at;
    this.lastSilent = this.silent;
    this.lastOpen = peak > 0;
  }
}

export function runScriptRead(
  pairs: ReadPair[],
  voice: SpeechSynthesisVoice,
  figure: HTMLElement,
  onUpdate: (rows: ReadDiagnostic[], active: number) => void,
) {
  if (!voice.localService) throw new Error("Only an installed on-device voice is allowed.");
  const abort = new AbortController();
  const rows = pairs.map(newDiagnostic);
  let active = -1;
  let meter: ReadMeter | null = null;
  let frame = 0;
  const publish = () =>
    onUpdate(
      rows.map((row) => ({ ...row })),
      active,
    );
  const cancel = () => {
    abort.abort();
    hush();
  };
  const hidden = () => {
    if (document.hidden) cancel();
  };
  document.addEventListener("visibilitychange", hidden);
  const sample = () => {
    if (abort.signal.aborted) return;
    if (meter) {
      const oh = figure.querySelector<HTMLElement>('[data-cue="oh"]');
      const ah = figure.querySelector<HTMLElement>('[data-cue="ah"]');
      const peak =
        ah && Number(getComputedStyle(ah).opacity) > 0.5
          ? 1
          : oh && Number(getComputedStyle(oh).opacity) > 0.5
            ? 0.5
            : 0;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(figure).transform);
      meter.sample(
        performance.now(),
        peak,
        figure.dataset["blink"] === "true",
        (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI,
      );
    }
    frame = requestAnimationFrame(sample);
  };
  const delay = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      if (abort.signal.aborted) {
        reject(new Error("Read test stopped."));
        return;
      }
      const done = () => {
        abort.signal.removeEventListener("abort", stop);
        resolve();
      };
      const timer = window.setTimeout(done, ms);
      const stop = () => {
        clearTimeout(timer);
        reject(new Error("Read test stopped."));
      };
      abort.signal.addEventListener("abort", stop, { once: true });
    });
  const segment = (text: string, current: ReadMeter) =>
    new Promise<void>((resolve, reject) => {
      if (abort.signal.aborted) {
        reject(new Error("Read test stopped."));
        return;
      }
      let finished = false;
      let timer = 0;
      const finish = (error?: string) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        abort.signal.removeEventListener("abort", stop);
        if (error) {
          hush();
          reject(new Error(error));
        } else resolve();
      };
      const stop = () => finish("Read test stopped.");
      abort.signal.addEventListener("abort", stop, { once: true });
      timer = window.setTimeout(
        () => finish("The on-device voice did not start within 10 seconds."),
        10000,
      );
      speak(text, {
        voice,
        onEvent: (event) => {
          if (finished || abort.signal.aborted) return;
          if (event === "start" || event === "resume") {
            current.startedAt ??= performance.now();
            current.silent = false;
            clearTimeout(timer);
            timer = window.setTimeout(
              () => finish("The voice did not finish within two minutes."),
              120000,
            );
          } else if (event === "pause") {
            current.silent = true;
          } else {
            current.silent = true;
            current.endedAt = performance.now();
            finish(event === "error" ? "The on-device voice reported a speech error." : undefined);
          }
        },
      });
    });
  sample();
  publish();
  const done = (async () => {
    try {
      for (const [index, row] of rows.entries()) {
        if (abort.signal.aborted) throw new Error("Read test stopped.");
        active = index;
        row.status = "reading";
        meter = new ReadMeter(row);
        hush();
        publish();
        // The question is visible but silent. AYRA reads the answer only.
        await delay(600);
        const segments = answerSegments(row.answer);
        for (const [i, text] of segments.entries()) {
          await segment(text, meter);
          await delay(50); // observe the actual rendered closed mouth after the speech event
          if (i < segments.length - 1) {
            const start = performance.now();
            await delay(1000);
            row.pauseMs += performance.now() - start;
          }
          publish();
        }
        await delay(600);
        row.status = "complete";
        publish();
      }
    } catch (error) {
      const row = rows[active];
      if (row) {
        row.status = abort.signal.aborted ? "stopped" : "failed";
        row.error = error instanceof Error ? error.message : "Read test failed.";
      }
    } finally {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", hidden);
      hush();
      active = -1;
      publish();
    }
  })();
  return { cancel, done };
}
