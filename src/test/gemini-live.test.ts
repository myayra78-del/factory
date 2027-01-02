import { afterEach, describe, expect, it, vi } from "vitest";
import { encodePcm, decodePcm, liveConsent, tokenRequest } from "@/lib/boss/gemini-contract";
import { GeminiLiveCall } from "@/lib/boss/gemini-live";
import { useAyra } from "@/lib/boss/voice";
let call: GeminiLiveCall;
let socket: Socket;
let ended: (() => void) | null = null;
const stop = vi.fn(),
  close = vi.fn(),
  track = { enabled: true, onended: null, stop: vi.fn() };
class Socket {
  static OPEN = 1;
  readyState = 1;
  bufferedAmount = 0;
  binaryType = "";
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  send = vi.fn();
  close = close;
  constructor(_url: URL) {
    socket = this;
  }
}
function setup() {
  stop.mockClear();
  close.mockClear();
  track.stop.mockClear();
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fixture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.stubGlobal(
    "AudioWorkletNode",
    class {
      port = { onmessage: null };
      connect = vi.fn(function () {
        return { connect: vi.fn() };
      });
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal("navigator", {
    mediaDevices: {
      getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }),
    },
  });
  vi.stubGlobal(
    "AudioContext",
    class {
      currentTime = 0;
      sampleRate = 48000;
      destination = {};
      audioWorklet = { addModule: async () => {} };
      resume = async () => {};
      close = async () => {};
      createMediaStreamSource = () => ({ connect: vi.fn(), disconnect: vi.fn() });
      createGain = () => ({ gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() });
      createAnalyser = () => ({
        fftSize: 256,
        smoothingTimeConstant: 0,
        connect: vi.fn(),
        disconnect: vi.fn(),
        getFloatTimeDomainData: (x: Float32Array) => x.fill(0),
      });
      createBuffer = (_channel: number, length: number, rate: number) => ({
        duration: length / rate,
        copyToChannel: vi.fn(),
      });
      createBufferSource = () => ({
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop,
        get onended() {
          return ended;
        },
        set onended(value: (() => void) | null) {
          ended = value;
        },
      });
    },
  );
  call = new GeminiLiveCall(vi.fn());
}
afterEach(() => {
  call?.stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const deliver = (data: object) => socket.onmessage?.({ data: JSON.stringify(data) });
async function connected() {
  await call.start(async () => ({ token: "fixture-not-a-real-token" }));
  socket.onopen?.();
  deliver({ setupComplete: {} });
  await Promise.resolve();
  await Promise.resolve();
}
describe("Gemini live consent and session contract", () => {
  it("rejects calls without explicit consent", () => {
    expect(() => liveConsent.parse({ consent: false })).toThrow();
    expect(liveConsent.parse({ consent: true })).toEqual({ consent: true });
  });
  it("locks single-use sessions, five-minute expiry, audio-only and no tools", () => {
    const body = tokenRequest(0);
    expect(body.uses).toBe(1);
    expect(Date.parse(body.expireTime)).toBe(300000);
    expect(Date.parse(body.newSessionExpireTime)).toBe(60000);
    expect(body.bidiGenerateContentSetup.tools).toEqual([]);
    expect(body.bidiGenerateContentSetup.generationConfig.responseModalities).toEqual(["AUDIO"]);
  });
  it("encodes silence and full-scale PCM in little-endian format and rejects corrupt output", () => {
    expect([...encodePcm(new Float32Array([0, 1, -1]), 16000)]).toEqual([0, 0, 255, 127, 0, 128]);
    expect([...decodePcm(new Uint8Array([0, 0, 0, 128]))]).toEqual([0, -1]);
    expect(() => decodePcm(new Uint8Array([0]))).toThrow();
    expect(encodePcm(new Float32Array(480), 48000).length).toBe(320);
  });
  it("stops before a late token resolves without creating a new socket", async () => {
    setup();
    let resolve!: (value: { token: string }) => void;
    const pending = call.start(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    await Promise.resolve();
    await Promise.resolve();
    call.stop();
    resolve({ token: "fixture" });
    await pending;
    expect(call.state.connected).toBe(false);
    expect(track.stop).toHaveBeenCalled();
  });
  it("streams genuine server transcript events and clears queued output on interrupt", async () => {
    setup();
    await connected();
    expect(call.state.connected).toBe(true);
    deliver({
      serverContent: {
        outputTranscription: { text: "Hello from Gemini" },
        modelTurn: {
          parts: [
            {
              inlineData: {
                mimeType: "audio/pcm;rate=24000",
                data: btoa(String.fromCharCode(0, 0, 0, 0)),
              },
            },
          ],
        },
      },
    });
    expect(call.state.reply).toBe("Hello from Gemini");
    expect(call.state.phase).toBe("Speaking (Live)");
    call.interrupt();
    expect(stop).toHaveBeenCalledOnce();
    expect(call.state.phase).toBe("Interrupted");
    expect(useAyra.getState().mouth).toBe("closed");
  });
  it("closes sockets and media on error without any automatic reconnect", async () => {
    setup();
    await connected();
    socket.onerror?.();
    expect(close).toHaveBeenCalledOnce();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(call.state.active).toBe(false);
    expect(call.state.notice).toContain("restart manually");
  });
  it("waits for both audio completion and turn completion before listening", async () => {
    setup();
    await connected();
    deliver({
      serverContent: {
        modelTurn: {
          parts: [
            {
              inlineData: {
                mimeType: "audio/pcm;rate=24000",
                data: btoa(String.fromCharCode(0, 0)),
              },
            },
          ],
        },
        turnComplete: true,
      },
    });
    expect(call.state.phase).toBe("Speaking (Live)");
    ended?.();
    expect(call.state.phase).toBe("Listening");
    expect(useAyra.getState().mouth).toBe("closed");
  });
  it("keeps server failures distinct from local rehearsal text", async () => {
    setup();
    await call.start(async () => {
      throw new Error("Gemini quota is exhausted (HTTP 429).");
    });
    expect(call.state.active).toBe(false);
    expect(call.state.reply).toBe("");
    expect(call.state.notice).toContain("429");
  });
});
