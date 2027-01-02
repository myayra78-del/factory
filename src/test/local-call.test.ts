import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalVoiceCall, speechDetected } from "@/lib/boss/local-call";
import { useAyra } from "@/lib/boss/voice";

let call: LocalVoiceCall;
let source: {
  buffer: unknown;
  onended: (() => void) | null;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
};
const track = { stop: vi.fn(), enabled: true, onended: null };
function setup() {
  vi.useFakeTimers();
  vi.stubGlobal(
    "File",
    class {
      name: string;
      size = 96044;
      constructor(_bytes: unknown, name: string) {
        this.name = name;
      }
      arrayBuffer = async () => new ArrayBuffer(96044);
    },
  );
  source = {
    buffer: null,
    onended: null,
    connect: vi.fn(() => ({ connect: vi.fn() })),
    start: vi.fn(),
    stop: vi.fn(),
    disconnect: vi.fn(),
  };
  vi.stubGlobal(
    "AudioContext",
    class {
      destination = {};
      resume = async () => {};
      close = async () => {};
      decodeAudioData = async () => ({ duration: 3 });
      createBufferSource = () => source;
      createMediaStreamSource = () => ({ connect: vi.fn() });
      createAnalyser = () => ({
        fftSize: 256,
        smoothingTimeConstant: 0,
        getFloatTimeDomainData: (samples: Float32Array) => samples.fill(0.2),
      });
    },
  );
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("navigator", {
    language: "en-US",
    mediaDevices: {
      getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }),
    },
  });
  call = new LocalVoiceCall(vi.fn());
}
afterEach(() => {
  call?.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe("local call guard and turn-taking", () => {
  it("requires sustained audible input, not silence or a short click, for barge-in", () => {
    expect(speechDetected(0, 500)).toBe(false);
    expect(speechDetected(0.2, 119)).toBe(false);
    expect(speechDetected(0.035, 120)).toBe(true);
  });
  it("starts local capture and never falls back to default remote recognition", async () => {
    setup();
    const remote = vi.fn();
    Object.assign(window, { SpeechRecognition: remote });
    await call.start();
    expect(remote).not.toHaveBeenCalled();
    expect(call.state.phase).toBe("Listening");
    expect(call.state.notice).toContain("remote recognition is never used");
    delete (window as unknown as Record<string, unknown>)["SpeechRecognition"];
  });
  it("stops playback and closes mouth immediately when interrupted, rejecting pending output", async () => {
    setup();
    await call.start();
    await call.reply("Hello");
    await vi.advanceTimersByTimeAsync(500);
    expect(call.state.phase).toBe("Speaking (Live)");
    expect(useAyra.getState().mouth).toBe("ah");
    call.interrupt();
    expect(source.stop).toHaveBeenCalledOnce();
    expect(useAyra.getState().mouth).toBe("closed");
    expect(call.state.phase).toBe("Interrupted");
    await call.reply("Another turn");
    call.interrupt();
    await vi.advanceTimersByTimeAsync(500);
    expect(source.start).toHaveBeenCalledOnce();
  });
  it("releases tracks on stop and discards late microphone permission", async () => {
    setup();
    let grant!: (stream: unknown) => void;
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getUserMedia: () =>
          new Promise((resolve) => {
            grant = resolve;
          }),
      },
    });
    const pending = call.start();
    call.stop();
    track.stop.mockClear();
    grant({ getTracks: () => [track] });
    await pending;
    expect(track.stop).toHaveBeenCalledOnce();
    expect(call.state.active).toBe(false);
    expect(useAyra.getState().mouth).toBe("closed");
  });
  it("gates PTT and mute without dropping call state", async () => {
    setup();
    await call.start();
    call.setContinuous(false);
    expect(track.enabled).toBe(false);
    expect(call.state.phase).toBe("Muted");
    call.hold(true);
    expect(track.enabled).toBe(true);
    call.hold(false);
    expect(track.enabled).toBe(false);
    call.setContinuous(true);
    call.mute(true);
    expect(track.enabled).toBe(false);
    expect(call.state.phase).toBe("Muted");
    call.mute(false);
    expect(track.enabled).toBe(true);
    expect(call.state.phase).toBe("Listening");
  });
  it("returns to closed-mouth listening on natural audio completion", async () => {
    setup();
    await call.start();
    await call.testVoice();
    await vi.advanceTimersByTimeAsync(500);
    expect(source.start).toHaveBeenCalledOnce();
    source.onended?.();
    expect(call.state.phase).toBe("Listening");
    expect(useAyra.getState().mouth).toBe("closed");
  });
  it("retains text fallback when microphone or audio decoding fails", async () => {
    setup();
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getUserMedia: async () => {
          throw new Error();
        },
      },
    });
    await call.start();
    expect(call.state.notice).toContain("Microphone unavailable");
    expect(call.state.active).toBe(true);
    expect(call.state.phase).toBe("Muted");
  });
  it("mutes a streaming turn without leaving a stuck Streaming phase", async () => {
    setup();
    await call.start();
    await call.reply("Hello");
    call.mute(true);
    expect(call.state.phase).toBe("Muted");
    await vi.advanceTimersByTimeAsync(500);
    expect(source.start).not.toHaveBeenCalled();
    expect(useAyra.getState().mouth).toBe("closed");
  });
  it("uses only explicitly local recognition and streams after the final transcript", async () => {
    setup();
    class Recognition {
      static current: Recognition;
      get processLocally() {
        return true;
      }
      set processLocally(_value: boolean) {}
      continuous = false;
      interimResults = false;
      lang = "";
      onresult:
        | ((event: {
            resultIndex: number;
            results: { isFinal: boolean; 0: { transcript: string } }[];
          }) => void)
        | null = null;
      onerror = null;
      onend = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        Recognition.current = this;
      }
    }
    Object.assign(window, { SpeechRecognition: Recognition });
    await call.start();
    const instance = Recognition.current;
    expect(instance.interimResults).toBe(true);
    instance.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: false, 0: { transcript: "Hello" } }],
    });
    expect(call.state.transcript).toBe("Hello");
    expect(call.state.phase).toBe("Listening");
    instance.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "Hello AYRA" } }],
    });
    expect(call.state.phase).toBe("Streaming");
    call.stop();
    expect(instance.abort).toHaveBeenCalled();
    delete (window as unknown as Record<string, unknown>)["SpeechRecognition"];
  });
});
