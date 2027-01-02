import { mouthFromLevel } from "./local-audio";
import { calibrationAudio } from "./script-audio";
import { hush, useAyra } from "./voice";

export type CallPhase = "Listening" | "Streaming" | "Speaking (Live)" | "Interrupted" | "Muted";
export type CallState = {
  active: boolean;
  phase: CallPhase;
  transcript: string;
  reply: string;
  notice: string;
  level: number;
  continuous: boolean;
};
type LocalRecognition = {
  processLocally: boolean;
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((event: {
        results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }>;
        resultIndex: number;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
export const speechDetected = (level: number, milliseconds: number) =>
  level >= 0.035 && milliseconds >= 120;

/** Local-only call rehearsal: no fetch, sockets, remote recognition or credential storage. */
export class LocalVoiceCall {
  state: CallState = {
    active: false,
    phase: "Muted",
    transcript: "",
    reply: "",
    notice: "Local rehearsal — no AI service connected.",
    level: 0,
    continuous: true,
  };
  private revision = 0;
  private captureRevision = 0;
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: AudioBufferSourceNode | null = null;
  private recognition: LocalRecognition | null = null;
  private frame = 0;
  private timer = 0;
  private recognitionTimer = 0;
  private muted = false;
  private held = false;
  private speechAt: number | null = null;
  private interruptedSpeech = false;
  constructor(private update: (state: CallState) => void) {}
  private publish(change: Partial<CallState>) {
    this.state = { ...this.state, ...change };
    this.update({ ...this.state });
  }
  private listening() {
    return (
      this.state.active && !this.muted && (this.state.continuous || this.held) && !!this.stream
    );
  }
  private settle() {
    this.publish({ phase: this.listening() ? "Listening" : "Muted" });
    useAyra.setState({ mode: this.listening() ? "listening" : "idle", mouth: "closed" });
  }
  async start() {
    this.stop();
    const capture = this.captureRevision;
    this.muted = false;
    this.publish({ active: true, notice: "Requesting local microphone access…" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (capture !== this.captureRevision || !this.state.active) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      const context = new AudioContext();
      this.context = context;
      await context.resume();
      if (capture !== this.captureRevision) return;
      const input = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0;
      input.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      stream.getTracks().forEach((t) => {
        t.onended = () => {
          this.stop();
          this.publish({
            notice: "Microphone disconnected. Type instead, or start a new rehearsal.",
          });
        };
      });
      this.publish({ notice: "Microphone stays on-device. Checking on-device transcription…" });
      this.syncCapture();
      this.setupRecognition();
      const tick = () => {
        if (!this.state.active || capture !== this.captureRevision) return;
        analyser.getFloatTimeDomainData(samples);
        const level = this.listening()
          ? Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length)
          : 0;
        this.publish({ level });
        if (level >= 0.035) {
          this.speechAt ??= performance.now();
          if (
            !this.interruptedSpeech &&
            speechDetected(level, performance.now() - this.speechAt) &&
            (this.source || this.state.phase === "Streaming")
          ) {
            this.interruptedSpeech = true;
            this.interrupt();
          }
        } else {
          this.speechAt = null;
          this.interruptedSpeech = false;
        }
        this.frame = requestAnimationFrame(tick);
      };
      tick();
      this.settle();
    } catch {
      if (capture !== this.captureRevision) return;
      this.releaseCapture();
      this.publish({
        notice:
          "Microphone unavailable. Allow access or use the typed transcript; local playback still works.",
      });
      this.settle();
    }
  }
  private setupRecognition() {
    const w = window as unknown as {
      SpeechRecognition?: new () => LocalRecognition;
      webkitSpeechRecognition?: new () => LocalRecognition;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor || !("processLocally" in Ctor.prototype)) {
      this.publish({
        notice:
          "On-device transcription unavailable. Type your transcript below; remote recognition is never used.",
      });
      return;
    }
    const r = new Ctor();
    this.recognition = r;
    r.processLocally = true;
    r.continuous = true;
    r.interimResults = true;
    r.lang = navigator.language || "en-US";
    r.onresult = (e) => {
      if (!this.state.active || this.muted) return;
      let interim = "";
      let final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const item = e.results[i];
        const text = item?.[0]?.transcript ?? "";
        if (item?.isFinal) final += text;
        else interim += text;
      }
      if (interim.trim()) {
        if (this.source || this.state.phase === "Streaming") this.interrupt();
        this.publish({ transcript: interim });
      }
      if (final.trim()) void this.reply(final);
    };
    r.onerror = () => {
      r.onend = null;
      r.abort();
      this.recognition = null;
      this.publish({
        notice:
          "Installed local speech recognition is unavailable. Type instead; no remote fallback.",
      });
    };
    r.onend = () => {
      if (this.recognition === r && this.listening())
        this.recognitionTimer = window.setTimeout(() => {
          if (this.recognition === r && this.listening()) {
            try {
              r.start();
            } catch {
              r.onerror?.();
            }
          }
        }, 250);
    };
    if (this.listening()) {
      try {
        r.start();
        this.publish({
          notice: "On-device interim transcription enabled. Use headphones to reduce speaker echo.",
        });
      } catch {
        r.onerror?.();
      }
    }
  }
  setContinuous(value: boolean) {
    this.publish({ continuous: value });
    this.held = false;
    this.syncCapture();
  }
  hold(value: boolean) {
    if (!this.state.active || this.state.continuous) return;
    this.held = value;
    if (value) this.interrupt();
    this.syncCapture();
  }
  mute(value: boolean) {
    this.muted = value;
    if (value) {
      this.cancelOutput();
      this.settle();
    }
    this.syncCapture();
  }
  private syncCapture() {
    this.stream?.getAudioTracks().forEach((t) => {
      t.enabled = this.listening();
    });
    window.clearTimeout(this.recognitionTimer);
    if (this.recognition) {
      try {
        if (this.listening()) this.recognition.start();
        else this.recognition.stop();
      } catch {
        /* Already running/stopped. */
      }
    }
    if (!this.source && this.state.phase !== "Streaming") this.settle();
  }
  private cancelOutput() {
    this.revision++;
    window.clearTimeout(this.timer);
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
    hush();
  }
  interrupt() {
    this.cancelOutput();
    this.publish({ phase: "Interrupted" });
    useAyra.setState({ mode: this.listening() ? "listening" : "idle", mouth: "closed" });
  }
  async reply(text: string, file?: File) {
    if (!text.trim() || !this.state.active) return;
    this.cancelOutput();
    const mine = this.revision;
    this.publish({ transcript: text.trim(), reply: "", phase: "Streaming" });
    useAyra.setState({ mode: "thinking", mouth: "closed" });
    const reply =
      "I’m here with you. This is a local turn-taking rehearsal, not an AI-generated reply. Playback uses calibration tones unless you choose a local recording.";
    let position = 0;
    const next = () => {
      if (mine !== this.revision || !this.state.active) return;
      position += 20;
      this.publish({ reply: reply.slice(0, position) });
      if (position < reply.length) this.timer = window.setTimeout(next, 30);
      else void this.play(file ?? calibrationAudio(), mine);
    };
    next();
  }
  testVoice(file?: File) {
    if (!this.state.active) this.publish({ active: true });
    return this.reply("Test local playback", file);
  }
  private async play(file: File, mine: number) {
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error();
      const context = this.context ?? new AudioContext();
      this.context = context;
      await context.resume();
      const buffer = await context.decodeAudioData(await file.arrayBuffer());
      if (mine !== this.revision || !this.state.active) return;
      if (buffer.duration > 120) throw new Error();
      const source = context.createBufferSource();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0;
      source.buffer = buffer;
      source.connect(analyser).connect(context.destination);
      this.source = source;
      const samples = new Float32Array(analyser.fftSize);
      source.onended = () => {
        if (this.source !== source) return;
        this.source = null;
        source.disconnect();
        this.settle();
      };
      source.start();
      this.publish({
        phase: "Speaking (Live)",
        notice:
          file.name === "CALIBRATION-NOT-SPEECH.wav"
            ? "Live local playback — calibration tones, not spoken AI."
            : "Live local recording playback — contents are not transcribed.",
      });
      useAyra.setState({ mode: "speaking", mouth: "closed" });
      const tick = () => {
        if (this.source !== source || mine !== this.revision) return;
        analyser.getFloatTimeDomainData(samples);
        const level = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
        useAyra.setState({ mouth: mouthFromLevel(level) });
        requestAnimationFrame(tick);
      };
      tick();
    } catch {
      if (mine !== this.revision) return;
      this.cancelOutput();
      this.settle();
      this.publish({
        notice:
          "Local audio could not play. Keep files below 20 MB / two minutes; reply text remains available.",
      });
    }
  }
  private releaseCapture() {
    window.clearTimeout(this.recognitionTimer);
    cancelAnimationFrame(this.frame);
    if (this.recognition) {
      this.recognition.onend = null;
      this.recognition.onresult = null;
      this.recognition.onerror = null;
      this.recognition.abort();
      this.recognition = null;
    }
    this.stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.stream = null;
  }
  stop() {
    this.captureRevision++;
    this.cancelOutput();
    this.releaseCapture();
    if (this.context) void this.context.close();
    this.context = null;
    this.held = false;
    this.publish({ active: false, phase: "Muted", level: 0 });
  }
}
