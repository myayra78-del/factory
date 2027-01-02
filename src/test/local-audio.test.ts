import { afterEach, describe, expect, it, vi } from "vitest";
import { mouthFromLevel, playLocalAudio, stopLocalAudio } from "@/lib/boss/local-audio";
import { useAyra } from "@/lib/boss/voice";

afterEach(() => {
  stopLocalAudio();
  vi.unstubAllGlobals();
});
describe("local audio cues", () => {
  it("keeps silence closed and maps amplitude to image mouth cues", () => {
    expect(mouthFromLevel(0)).toBe("closed");
    expect(mouthFromLevel(0.05)).toBe("oh");
    expect(mouthFromLevel(0.2)).toBe("ah");
  });
  it("closes immediately on audio end and explicit stop", async () => {
    const source = {
      buffer: null,
      onended: null as (() => void) | null,
      connect: vi.fn(() => ({ connect: vi.fn() })),
      start: vi.fn(),
      stop: vi.fn(),
    };
    vi.stubGlobal(
      "AudioContext",
      class {
        destination = {};
        resume = async () => {};
        close = async () => {};
        decodeAudioData = async () => ({});
        createBufferSource = () => source;
        createAnalyser = () => ({
          fftSize: 256,
          smoothingTimeConstant: 0,
          getFloatTimeDomainData: (data: Float32Array) => data.fill(0.2),
        });
      },
    );
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    await playLocalAudio({ arrayBuffer: async () => new ArrayBuffer(1) } as File);
    expect(useAyra.getState().mouth).toBe("ah");
    source.onended?.();
    expect(useAyra.getState().mouth).toBe("closed");
    expect(useAyra.getState().mode).toBe("idle");
    await playLocalAudio({ arrayBuffer: async () => new ArrayBuffer(1) } as File);
    stopLocalAudio();
    expect(useAyra.getState().mouth).toBe("closed");
  });
});
