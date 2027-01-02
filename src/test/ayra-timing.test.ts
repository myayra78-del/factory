import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hush, speak, useAyra } from "@/lib/boss/voice";
import { useBoss } from "@/lib/boss/store";

class Utterance {
  voice = null;
  pitch = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onpause: (() => void) | null = null;
  onresume: (() => void) | null = null;
  onboundary: ((e: { charIndex: number }) => void) | null = null;
  constructor(public text: string) {}
}

describe("AYRA local speech timing", () => {
  let utterances: Utterance[];
  beforeEach(() => {
    vi.useFakeTimers();
    utterances = [];
    vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [],
      cancel: vi.fn(),
      speak: (u: Utterance) => utterances.push(u),
    });
    useBoss.getState().quiet((s) => {
      s.prefs.voice = true;
    });
    hush();
  });
  afterEach(() => {
    hush();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const current = () => {
    const u = utterances.at(-1);
    if (!u) throw new Error("Missing utterance");
    return u;
  };
  it("waits for actual speech start even when voices are not loaded", () => {
    speak("apple");
    vi.advanceTimersByTime(1000);
    expect(useAyra.getState().mode).toBe("idle");
    expect(useAyra.getState().mouth).toBe("closed");
    current().onstart?.();
    expect(useAyra.getState().mode).toBe("speaking");
    expect(useAyra.getState().mouth).toBe("ah");
  });
  it.each(["onend", "onerror"] as const)("closes mouth and stops body cues on %s", (event) => {
    speak("apple");
    current().onstart?.();
    current()[event]?.();
    current().onboundary?.({ charIndex: 0 });
    current().onstart?.();
    vi.advanceTimersByTime(500);
    expect(useAyra.getState().mode).toBe("idle");
    expect(useAyra.getState().mouth).toBe("closed");
  });
  it("ignores late events from replaced speech", () => {
    speak("apple");
    const old = current();
    old.onstart?.();
    speak("orange");
    current().onstart?.();
    old.onboundary?.({ charIndex: 0 });
    old.onerror?.();
    old.onstart?.();
    expect(useAyra.getState().mode).toBe("speaking");
    expect(useAyra.getState().mouth).toBe("oh");
  });
  it("hush prevents late events reopening the mouth", () => {
    speak("apple");
    const old = current();
    old.onstart?.();
    hush();
    old.onstart?.();
    old.onboundary?.({ charIndex: 0 });
    expect(useAyra.getState().mouth).toBe("closed");
    expect(useAyra.getState().mode).toBe("idle");
  });
  it("does not simulate speech when voice is off", () => {
    useBoss.getState().quiet((s) => {
      s.prefs.voice = false;
    });
    speak("apple");
    vi.advanceTimersByTime(1000);
    expect(utterances).toHaveLength(0);
    expect(useAyra.getState().mode).toBe("idle");
    expect(useAyra.getState().mouth).toBe("closed");
  });
  it("pauses cues, resumes them and follows word boundaries", () => {
    speak("apple orange");
    const u = current();
    u.onstart?.();
    u.onpause?.();
    expect(useAyra.getState().mouth).toBe("closed");
    u.onresume?.();
    u.onboundary?.({ charIndex: 6 });
    expect(useAyra.getState().mode).toBe("speaking");
    expect(useAyra.getState().mouth).toBe("oh");
  });
  it("closes between words until the next spoken word boundary", () => {
    speak("a orange");
    const u = current();
    u.onstart?.();
    u.onboundary?.({ charIndex: 0 });
    vi.advanceTimersByTime(1000);
    expect(useAyra.getState().mouth).toBe("closed");
    expect(useAyra.getState().mode).toBe("speaking");
    u.onboundary?.({ charIndex: 2 });
    expect(useAyra.getState().mouth).toBe("oh");
  });
  it("ignores boundaries before start and during pause", () => {
    speak("apple orange");
    const u = current();
    u.onboundary?.({ charIndex: 6 });
    expect(useAyra.getState().mouth).toBe("closed");
    u.onstart?.();
    u.onpause?.();
    u.onboundary?.({ charIndex: 6 });
    expect(useAyra.getState().mouth).toBe("closed");
    u.onresume?.();
    expect(useAyra.getState().mouth).toBe("ah");
  });
  it("resumes from the last cue rather than replaying the start of the word", () => {
    speak("aop");
    const u = current();
    u.onstart?.();
    vi.advanceTimersByTime(80);
    expect(useAyra.getState().mouth).toBe("oh");
    u.onpause?.();
    u.onresume?.();
    expect(useAyra.getState().mouth).toBe("oh");
  });
});
