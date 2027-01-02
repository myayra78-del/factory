import { encodePcm, decodePcm, geminiSetup } from "./gemini-contract";
import { mouthFromLevel } from "./local-audio";
import type { CallState } from "./local-call";
import { hush, useAyra } from "./voice";
import { z } from "zod";
export type GeminiState = CallState & { starting: boolean; connected: boolean };
const messageSchema = z.object({
  setupComplete: z.unknown().optional(),
  error: z.object({ message: z.string().optional() }).optional(),
  goAway: z.unknown().optional(),
  serverContent: z
    .object({
      interrupted: z.boolean().optional(),
      turnComplete: z.boolean().optional(),
      inputTranscription: z.object({ text: z.string().optional() }).optional(),
      outputTranscription: z.object({ text: z.string().optional() }).optional(),
      modelTurn: z
        .object({
          parts: z
            .array(
              z.object({
                text: z.string().optional(),
                inlineData: z.object({ data: z.string(), mimeType: z.string() }).optional(),
              }),
            )
            .optional(),
        })
        .optional(),
    })
    .optional(),
});
const workletCode = `class AyraCapture extends AudioWorkletProcessor {
 constructor(){super();this.samples=[];}
 process(inputs){const channel=inputs[0]?.[0];if(channel){for(const x of channel)this.samples.push(x);if(this.samples.length>=1024){this.port.postMessage(new Float32Array(this.samples));this.samples=[];}}return true;}
} registerProcessor('ayra-capture',AyraCapture);`;
export class GeminiLiveCall {
  state: GeminiState = {
    active: false,
    starting: false,
    connected: false,
    phase: "Muted",
    transcript: "",
    reply: "",
    notice: "Gemini key connected. Start a live test when ready.",
    level: 0,
    continuous: true,
  };
  private revision = 0;
  private socket: WebSocket | null = null;
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private capture: AudioWorkletNode | null = null;
  private input: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private silence: GainNode | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private nextTime = 0;
  private frame = 0;
  private muted = false;
  private held = false;
  private activity = false;
  private speechAt: number | null = null;
  private quietAt: number | null = null;
  private prebuffer: Uint8Array[] = [];
  private suppress = false;
  private complete = true;
  private replyNew = true;
  private transcriptNew = true;
  constructor(private update: (state: GeminiState) => void) {}
  private publish(change: Partial<GeminiState>) {
    this.state = { ...this.state, ...change };
    this.update({ ...this.state });
  }
  private enabled() {
    return !this.muted && (this.state.continuous || this.held);
  }
  private send(data: object) {
    if (this.socket?.readyState === WebSocket.OPEN) {
      if (this.socket.bufferedAmount > 1024 * 1024) {
        this.fail(
          "Connection cannot keep up with microphone audio. Ended safely; restart manually.",
        );
        return;
      }
      this.socket.send(JSON.stringify(data));
    }
  }
  async start(getToken: () => Promise<{ token: string }>) {
    this.stop();
    const mine = this.revision;
    this.muted = false;
    this.publish({
      active: true,
      starting: true,
      notice: "Allow microphone access; connecting to Gemini…",
      transcript: "",
      reply: "",
    });
    try {
      const context = new AudioContext();
      this.context = context;
      await context.resume();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (mine !== this.revision) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      stream.getTracks().forEach((t) => {
        t.onended = () => this.fail("Microphone disconnected. The live test ended.");
      });
      const grant = await getToken();
      if (mine !== this.revision) return;
      const url = new URL(
        "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained",
      );
      url.searchParams.set("access_token", grant.token);
      const socket = new WebSocket(url);
      this.socket = socket;
      socket.binaryType = "arraybuffer";
      socket.onopen = () => {
        if (mine === this.revision) this.send({ setup: geminiSetup() });
      };
      socket.onmessage = (e) => {
        if (mine !== this.revision) return;
        try {
          const raw =
            typeof e.data === "string" ? e.data : new TextDecoder().decode(e.data as ArrayBuffer);
          this.receive(JSON.parse(raw), mine);
        } catch {
          this.fail("Gemini sent an unsupported live message. The test ended; no automatic retry.");
        }
      };
      socket.onerror = () => {
        if (mine === this.revision)
          this.fail(
            "Gemini live connection failed. Check your network and Google Live access, then restart manually.",
          );
      };
      socket.onclose = () => {
        if (mine === this.revision)
          this.fail("Gemini live session ended. Restart manually if you want another test.");
      };
    } catch (error) {
      if (mine === this.revision)
        this.fail(
          error instanceof Error && !/permission|notallowed/i.test(error.name)
            ? error.message
            : "Microphone access is required for a live test. Allow it and try again.",
        );
    }
  }
  private receive(raw: unknown, mine: number) {
    const parsed = messageSchema.safeParse(raw);
    if (!parsed.success) throw new Error("Invalid live message");
    const data = parsed.data;
    if (data.error) {
      this.fail(
        "Gemini rejected the live session. Check model access, key restrictions and quota in Google AI Studio.",
      );
      return;
    }
    if (data.goAway) {
      this.fail("Gemini requested session shutdown. The live test ended without reconnecting.");
      return;
    }
    if (data.setupComplete !== undefined) {
      void this.connected(mine);
    }
    const content = data.serverContent;
    if (!content) return;
    if (content.interrupted) {
      this.clearOutput();
      this.suppress = false;
      this.publish({ phase: "Interrupted" });
    }
    const input = content.inputTranscription?.text;
    if (input) {
      this.publish({ transcript: (this.transcriptNew ? "" : this.state.transcript) + input });
      this.transcriptNew = false;
    }
    const output = content.outputTranscription?.text;
    if (output && !this.suppress) {
      this.publish({
        reply: (this.replyNew ? "" : this.state.reply) + output,
        phase: this.sources.size ? "Speaking (Live)" : "Streaming",
      });
      this.replyNew = false;
      this.complete = false;
    }
    for (const part of content.modelTurn?.parts ?? []) {
      if (this.suppress) continue;
      if (part.text && !output) {
        this.publish({
          reply: (this.replyNew ? "" : this.state.reply) + part.text,
          phase: "Streaming",
        });
        this.replyNew = false;
      }
      if (part.inlineData) {
        if (!part.inlineData.mimeType.startsWith("audio/pcm")) {
          this.fail("Gemini returned an unsupported audio format. Text remains visible.");
          return;
        }
        this.enqueue(part.inlineData.data);
      }
    }
    if (content.turnComplete) {
      this.complete = true;
      this.replyNew = true;
      this.transcriptNew = true;
      if (!this.sources.size) this.settle();
    }
  }
  private async connected(mine: number) {
    const context = this.context,
      stream = this.stream;
    if (!context || !stream || this.state.connected) return;
    this.publish({
      connected: true,
      starting: false,
      phase: this.enabled() ? "Listening" : "Muted",
      notice:
        "Live Gemini connected. Microphone audio goes to Google; no camera or AYRA image is sent.",
    });
    try {
      const blob = new Blob([workletCode], { type: "text/javascript" });
      const url = URL.createObjectURL(blob);
      try {
        await context.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      if (mine !== this.revision) return;
      const input = context.createMediaStreamSource(stream),
        capture = new AudioWorkletNode(context, "ayra-capture"),
        silence = context.createGain();
      silence.gain.value = 0;
      input.connect(capture).connect(silence).connect(context.destination);
      this.input = input;
      this.capture = capture;
      this.silence = silence;
      capture.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (mine !== this.revision || !this.state.connected) return;
        this.captureFrame(e.data, context.sampleRate);
      };
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0;
      this.analyser = analyser;
      const values = new Float32Array(analyser.fftSize);
      const tick = () => {
        if (mine !== this.revision) return;
        analyser.getFloatTimeDomainData(values);
        const level = Math.sqrt(values.reduce((s, x) => s + x * x, 0) / values.length);
        useAyra.setState({
          mouth: this.sources.size ? mouthFromLevel(level) : "closed",
          mode: this.sources.size
            ? "speaking"
            : this.complete
              ? this.enabled()
                ? "listening"
                : "idle"
              : "thinking",
        });
        this.frame = requestAnimationFrame(tick);
      };
      tick();
      // Trigger a real opening response rather than merely connecting an idle session.
      this.send({
        realtimeInput: {
          text: "Please greet me briefly as AYRA and ask how you can help. This is a live voice test.",
        },
      });
      this.complete = false;
      this.publish({ phase: "Streaming" });
    } catch {
      if (mine === this.revision)
        this.fail(
          "This browser cannot capture live audio safely. Use a browser with AudioWorklet support.",
        );
    }
  }
  private captureFrame(samples: Float32Array, rate: number) {
    const level = this.enabled()
      ? Math.sqrt(samples.reduce((s, x) => s + x * x, 0) / samples.length)
      : 0;
    this.publish({ level });
    if (!this.enabled()) return;
    const pcm = encodePcm(samples, rate);
    const now = performance.now();
    if (this.state.continuous) {
      this.prebuffer.push(pcm);
      if (this.prebuffer.length > 10) this.prebuffer.shift();
      if (level >= 0.035) {
        this.speechAt ??= now;
        this.quietAt = null;
        if (!this.activity && now - this.speechAt >= 120) {
          this.beginActivity();
          for (const bytes of this.prebuffer) this.sendPcm(bytes);
          this.prebuffer = [];
          return;
        }
      } else {
        this.speechAt = null;
        if (this.activity) {
          this.quietAt ??= now;
          if (now - this.quietAt >= 450) {
            this.endActivity();
            return;
          }
        }
      }
    }
    if (this.activity) this.sendPcm(pcm);
  }
  private sendPcm(bytes: Uint8Array) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    this.send({
      realtimeInput: { audio: { data: btoa(binary), mimeType: "audio/pcm;rate=16000" } },
    });
  }
  private beginActivity() {
    if (this.activity) return;
    this.activity = true;
    this.suppress = this.sources.size > 0 || !this.complete;
    this.clearOutput();
    this.send({ realtimeInput: { activityStart: {} } });
    this.replyNew = true;
    this.transcriptNew = true;
    this.publish({ phase: "Interrupted" });
  }
  private endActivity() {
    if (!this.activity) return;
    this.activity = false;
    this.prebuffer = [];
    this.send({ realtimeInput: { activityEnd: {} } });
    this.suppress = false;
    this.complete = false;
    this.publish({ phase: "Streaming" });
  }
  private enqueue(encoded: string) {
    const context = this.context,
      analyser = this.analyser;
    if (!context || !analyser) return;
    const binary = atob(encoded),
      bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    const samples = decodePcm(bytes);
    if (!samples.length) return;
    const at = Math.max(context.currentTime, this.nextTime);
    if (at - context.currentTime > 10) {
      this.fail("Live audio buffering exceeded ten seconds. Test ended safely.");
      return;
    }
    const buffer = context.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(new Float32Array(samples), 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);
    analyser.connect(context.destination);
    this.sources.add(source);
    this.nextTime = at + buffer.duration;
    this.complete = false;
    source.onended = () => {
      source.disconnect();
      this.sources.delete(source);
      if (!this.sources.size) {
        useAyra.setState({ mouth: "closed" });
        if (this.complete) this.settle();
        else this.publish({ phase: "Streaming" });
      }
    };
    source.start(at);
    this.publish({ phase: "Speaking (Live)" });
  }
  private clearOutput() {
    for (const source of this.sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    this.sources.clear();
    this.nextTime = this.context?.currentTime ?? 0;
    hush();
  }
  private settle() {
    this.publish({ phase: this.enabled() ? "Listening" : "Muted" });
    useAyra.setState({ mouth: "closed", mode: this.enabled() ? "listening" : "idle" });
  }
  setContinuous(value: boolean) {
    if (this.activity) this.endActivity();
    this.held = false;
    this.publish({ continuous: value });
    this.stream?.getAudioTracks().forEach((t) => {
      t.enabled = this.enabled();
    });
    if (this.complete && !this.sources.size) this.settle();
  }
  hold(value: boolean) {
    if (this.state.continuous || !this.state.connected || this.muted) return;
    this.held = value;
    this.stream?.getAudioTracks().forEach((t) => {
      t.enabled = this.enabled();
    });
    if (value) this.beginActivity();
    else this.endActivity();
  }
  mute(value: boolean) {
    this.muted = value;
    if (value) {
      if (this.activity) this.endActivity();
      this.send({ realtimeInput: { audioStreamEnd: true } });
    }
    this.stream?.getAudioTracks().forEach((t) => {
      t.enabled = this.enabled();
    });
    if (!this.sources.size) this.settle();
  }
  interrupt() {
    if (!this.state.connected) return;
    this.beginActivity();
    this.endActivity();
    this.publish({ phase: "Interrupted" });
  }
  text(value: string) {
    if (!value.trim() || !this.state.connected) return;
    this.interrupt();
    this.replyNew = true;
    this.transcriptNew = true;
    this.publish({ transcript: value.trim(), phase: "Streaming" });
    this.send({ realtimeInput: { text: value.trim() } });
  }
  private fail(notice: string) {
    this.stop();
    this.publish({ notice });
  }
  stop() {
    this.revision++;
    this.clearOutput();
    cancelAnimationFrame(this.frame);
    if (this.capture) {
      this.capture.port.onmessage = null;
      this.capture.disconnect();
    }
    this.input?.disconnect();
    this.silence?.disconnect();
    this.analyser?.disconnect();
    this.capture = null;
    this.input = null;
    this.silence = null;
    this.analyser = null;
    this.stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.stream = null;
    if (this.socket) {
      this.socket.onclose = null;
      this.socket.onerror = null;
      this.socket.onmessage = null;
      this.socket.onopen = null;
      this.socket.close(1000);
    }
    this.socket = null;
    if (this.context) void this.context.close();
    this.context = null;
    this.activity = false;
    this.held = false;
    this.speechAt = null;
    this.quietAt = null;
    this.prebuffer = [];
    this.suppress = false;
    this.complete = true;
    this.replyNew = true;
    this.transcriptNew = true;
    this.publish({ active: false, starting: false, connected: false, phase: "Muted", level: 0 });
  }
}
