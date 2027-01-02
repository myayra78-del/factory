import { hush, useAyra } from "./voice";

let stop: (() => void) | null = null;
let generation = 0;
export const mouthFromLevel = (level: number) =>
  level < 0.015 ? "closed" : level < 0.09 ? "oh" : "ah";

export function stopLocalAudio() {
  generation += 1;
  stop?.();
  stop = null;
  useAyra.setState({ mode: "idle", mouth: "closed" });
}

/** Local microphone presence only: no recognition service or audio upload. */
export async function startLocalMicrophone() {
  stopLocalAudio();
  hush();
  const mine = generation;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const tracks = stream.getTracks();
    if (mine !== generation) {
      tracks.forEach((track) => track.stop());
      return;
    }
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      tracks.forEach((track) => {
        track.onended = null;
        track.stop();
      });
      if (mine === generation) useAyra.setState({ mode: "idle", mouth: "closed" });
    };
    stop = finish;
    tracks.forEach((track) => {
      track.onended = finish;
    });
    useAyra.setState({ mode: "listening", mouth: "closed" });
  } catch {
    if (mine !== generation) return;
    useAyra.setState({ mode: "idle", mouth: "closed" });
    throw new Error(
      "Microphone unavailable. Allow microphone access, or type instead. Audio stays on this device; it is not transcribed.",
    );
  }
}

/** Analyze a user-selected audio file locally; amplitude cues are not phonemes. */
export async function playLocalAudio(file: File) {
  stopLocalAudio();
  hush();
  const mine = generation;
  const context = new AudioContext();
  try {
    await context.resume();
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    if (mine !== generation) {
      await context.close();
      return;
    }
    const source = context.createBufferSource();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0;
    source.buffer = buffer;
    source.connect(analyser).connect(context.destination);
    const samples = new Float32Array(analyser.fftSize);
    let frame = 0;
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      cancelAnimationFrame(frame);
      source.onended = null;
      source.stop();
      void context.close();
      if (mine === generation) useAyra.setState({ mode: "idle", mouth: "closed" });
    };
    stop = finish;
    source.onended = finish;
    source.start();
    useAyra.setState({ mode: "speaking", mouth: "closed" });
    const tick = () => {
      if (ended || mine !== generation) return;
      analyser.getFloatTimeDomainData(samples);
      const level = Math.sqrt(
        samples.reduce((sum, value) => sum + value * value, 0) / samples.length,
      );
      useAyra.setState({ mouth: mouthFromLevel(level) });
      frame = requestAnimationFrame(tick);
    };
    tick();
  } catch {
    await context.close();
    if (mine === generation) useAyra.setState({ mode: "idle", mouth: "closed" });
    throw new Error("This audio could not be played. Choose a supported audio file.");
  }
}
