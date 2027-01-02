import { hush, useAyra } from "./voice";
import { mouthFromLevel, stopLocalAudio } from "./local-audio";
import { newDiagnostic, type ReadDiagnostic, type ReadPair } from "./script-read";

export type WaveEnvelope = {
  levels: Float32Array;
  step: number;
  duration: number;
  first: number | null;
  last: number | null;
  silentSeconds: number;
  peak: number;
};
/** Five-millisecond RMS windows from every channel; threshold matches local mouth cues. */
export function analyzeWave(channels: Float32Array[], rate: number): WaveEnvelope {
  if (!channels.length || !channels[0]?.length || rate <= 0)
    throw new Error("The audio is empty or invalid.");
  const length = channels[0].length;
  const width = Math.max(1, Math.round(rate * 0.005));
  const step = width / rate;
  const levels = new Float32Array(Math.ceil(length / width));
  let first: number | null = null;
  let last: number | null = null;
  let silentSeconds = 0;
  let peak = 0;
  for (let i = 0; i < levels.length; i++) {
    const from = i * width;
    const end = Math.min(length, from + width);
    let sum = 0;
    for (const channel of channels) for (let j = from; j < end; j++) sum += (channel[j] ?? 0) ** 2;
    const level = Math.sqrt(sum / ((end - from) * channels.length));
    levels[i] = level;
    peak = Math.max(peak, level);
    if (mouthFromLevel(level) === "closed") silentSeconds += (end - from) / rate;
    else {
      first ??= from / rate;
      last = end / rate;
    }
  }
  return { levels, step, duration: length / rate, first, last, silentSeconds, peak };
}
export const waveLevelAt = (wave: WaveEnvelope, seconds: number) =>
  seconds < 0 || seconds >= wave.duration ? 0 : (wave.levels[Math.floor(seconds / wave.step)] ?? 0);

/** Locally generated calibration tones, never a pretend spoken answer. */
export function calibrationAudio(): File {
  const rate = 16000;
  const count = rate * 3;
  const bytes = new ArrayBuffer(44 + count * 2);
  const view = new DataView(bytes);
  const label = (offset: number, text: string) =>
    [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  label(0, "RIFF");
  view.setUint32(4, 36 + count * 2, true);
  label(8, "WAVE");
  label(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const sounding = (t >= 0.3 && t < 0.8) || (t >= 1.8 && t < 2.3);
    view.setInt16(
      44 + i * 2,
      sounding ? Math.round(11000 * Math.sin(2 * Math.PI * 220 * t)) : 0,
      true,
    );
  }
  return new File([bytes], "CALIBRATION-NOT-SPEECH.wav", { type: "audio/wav" });
}
export type AudioDiagnostic = ReadDiagnostic & {
  basis: "decoded PCM / AudioContext clock";
  audioDurationMs: number;
  rmsPeak: number;
  waveformSilenceMs: number;
  firstSoundMs: number | null;
  lastSoundMs: number | null;
  fileName: string;
};
export function runScriptAudio(
  pairs: ReadPair[],
  files: File[],
  figure: HTMLElement,
  onUpdate: (rows: AudioDiagnostic[], active: number) => void,
) {
  if (pairs.length !== files.length) throw new Error("Select one audio file for every answer.");
  const rows: AudioDiagnostic[] = pairs.map((pair, i) => ({
    ...newDiagnostic(pair),
    basis: "decoded PCM / AudioContext clock",
    audioDurationMs: 0,
    rmsPeak: 0,
    waveformSilenceMs: 0,
    firstSoundMs: null,
    lastSoundMs: null,
    fileName: files[i]?.name ?? "",
  }));
  const abort = new AbortController();
  let active = -1;
  let stopPlayback: (() => void) | null = null;
  const publish = () =>
    onUpdate(
      rows.map((row) => ({ ...row })),
      active,
    );
  const cancel = () => {
    abort.abort();
    stopPlayback?.();
    hush();
  };
  const hidden = () => {
    if (document.hidden) cancel();
  };
  document.addEventListener("visibilitychange", hidden);
  stopLocalAudio();
  hush();
  const play = async (file: File, row: AudioDiagnostic) => {
    if (file.size > 20 * 1024 * 1024) throw new Error("Keep each audio file below 20 MB.");
    const context = new AudioContext();
    let source: AudioBufferSourceNode | null = null;
    let frame = 0;
    try {
      await context.resume();
      const buffer = await context.decodeAudioData(await file.arrayBuffer());
      if (abort.signal.aborted) throw new Error("Audio test stopped.");
      if (buffer.duration > 120) throw new Error("Keep each answer audio below two minutes.");
      const wave = analyzeWave(
        Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)),
        buffer.sampleRate,
      );
      row.audioDurationMs = wave.duration * 1000;
      row.rmsPeak = wave.peak;
      row.waveformSilenceMs = wave.silentSeconds * 1000;
      row.firstSoundMs = wave.first === null ? null : wave.first * 1000;
      row.lastSoundMs = wave.last === null ? null : wave.last * 1000;
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      const start = context.currentTime + 0.05;
      let lastTime = 0;
      let previousOpen = false;
      let previousBlink = false;
      let soundEnd: number | null = null;
      const sample = (elapsed: number) => {
        const ah = figure.querySelector<HTMLElement>('[data-cue="ah"]');
        const oh = figure.querySelector<HTMLElement>('[data-cue="oh"]');
        const peak =
          ah && Number(getComputedStyle(ah).opacity) > 0.5
            ? 1
            : oh && Number(getComputedStyle(oh).opacity) > 0.5
              ? 0.5
              : 0;
        const level = waveLevelAt(wave, elapsed);
        const silent = mouthFromLevel(level) === "closed";
        const dt = Math.max(0, elapsed - lastTime) * 1000;
        if (silent) {
          row.sampledSilenceMs += dt;
          if (peak > 0) row.silentOpenMs += dt;
        }
        if (wave.first !== null && elapsed >= wave.first && row.onsetLagMs === null && peak > 0)
          row.onsetLagMs = Math.max(0, elapsed - wave.first) * 1000;
        if (previousOpen && silent) {
          for (
            let i = Math.floor(lastTime / wave.step) + 1;
            i <= Math.ceil(elapsed / wave.step);
            i++
          ) {
            if (mouthFromLevel(wave.levels[i] ?? 0) === "closed") {
              soundEnd = Math.min(wave.duration, i * wave.step);
              break;
            }
          }
        }
        if (soundEnd !== null && peak === 0) {
          row.tailCutoffMs = Math.max(
            row.tailCutoffMs ?? 0,
            Math.max(0, elapsed - soundEnd) * 1000,
          );
          soundEnd = null;
        }
        row.jawLipPeak = Math.max(row.jawLipPeak, peak);
        const blink = figure.dataset["blink"] === "true";
        if (blink && !previousBlink) row.blinkCount++;
        previousBlink = blink;
        const matrix = new DOMMatrixReadOnly(getComputedStyle(figure).transform);
        row.tiltPeakDeg = Math.max(
          row.tiltPeakDeg,
          Math.abs((Math.atan2(matrix.b, matrix.a) * 180) / Math.PI),
        );
        previousOpen = !silent;
        lastTime = elapsed;
      };
      await new Promise<void>((resolve, reject) => {
        let ended = false;
        const cleanup = (error?: string) => {
          if (ended) return;
          ended = true;
          cancelAnimationFrame(frame);
          source!.onended = null;
          source!.stop();
          useAyra.setState({ mode: "idle", mouth: "closed" });
          abort.signal.removeEventListener("abort", stop);
          stopPlayback = null;
          if (error) reject(new Error(error));
          else resolve();
        };
        const stop = () => cleanup("Audio test stopped.");
        stopPlayback = stop;
        abort.signal.addEventListener("abort", stop, { once: true });
        source!.onended = () => {
          cancelAnimationFrame(frame);
          useAyra.setState({ mode: "idle", mouth: "closed" });
          // Wait for the next rendered frame to measure the final visible cutoff.
          frame = requestAnimationFrame(() => {
            sample(Math.max(wave.duration, context.currentTime - start));
            cleanup();
          });
        };
        const tick = () => {
          if (ended) return;
          const elapsed = Math.max(0, context.currentTime - start);
          sample(elapsed); // observe what was actually rendered, before setting the next cue
          const mouth = mouthFromLevel(waveLevelAt(wave, context.currentTime - start));
          useAyra.setState({
            mode: context.currentTime >= start && elapsed < wave.duration ? "speaking" : "idle",
            mouth,
          });
          frame = requestAnimationFrame(tick);
        };
        source!.start(start);
        tick();
      });
    } finally {
      cancelAnimationFrame(frame);
      await context.close();
    }
  };
  publish();
  const done = (async () => {
    try {
      for (const [i, row] of rows.entries()) {
        active = i;
        if (abort.signal.aborted) throw new Error("Audio test stopped.");
        const file = files[i];
        if (!file) throw new Error("Select an audio file for this answer.");
        row.status = "reading";
        publish();
        await play(file, row);
        row.status = "complete";
        publish();
      }
    } catch (error) {
      const row = rows[active];
      if (row) {
        row.status = abort.signal.aborted ? "stopped" : "failed";
        row.error = error instanceof Error ? error.message : "Local audio could not play.";
      }
    } finally {
      document.removeEventListener("visibilitychange", hidden);
      hush();
      active = -1;
      publish();
    }
  })();
  return { cancel, done };
}
