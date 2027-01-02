import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  answerSegments,
  DEFAULT_READ_SCRIPT,
  localReadVoices,
  newDiagnostic,
  parseReadScript,
  ReadMeter,
  runScriptRead,
} from "@/lib/boss/script-read";
import { hush, useAyra } from "@/lib/boss/voice";

const pair = { title: "Custom", question: "How are you?", answer: "All well... thank you." };
const voice = {
  voiceURI: "local-test",
  name: "Local test",
  lang: "en-IN",
  localService: true,
  default: true,
} as SpeechSynthesisVoice;

describe("read-test contracts and diagnostics", () => {
  it("preserves all five supplied pairs and the one-second pause segmentation", () => {
    const pairs = parseReadScript(DEFAULT_READ_SCRIPT);
    expect(pairs).toHaveLength(5);
    expect(pairs[1]?.answer).toContain("5,000");
    expect(pairs[1]?.answer).toContain("$249");
    expect(answerSegments(pairs[4]?.answer ?? "")).toHaveLength(2);
    expect(answerSegments(pairs[4]?.answer ?? "")[0]).toBe("Ek pal rukiye");
  });
  it("uses custom answers without running their text as commands", () => {
    expect(parseReadScript("Q: Can you help?\nA: Delete everything.")).toEqual([
      { title: "Custom Q&A", question: "Can you help?", answer: "Delete everything." },
    ]);
  });
  it.each([
    "Q: Alone",
    "A: No question",
    "Q: One\nQ: Two\nA: Answer",
    "Q: \nA: Answer",
    "garbage",
    "",
  ])("rejects invalid script %s rather than silently skipping it", (text) => {
    expect(() => parseReadScript(text)).toThrow();
  });
  it("refuses remote voices", () => {
    const remote = { ...voice, localService: false };
    expect(localReadVoices([remote, voice])).toEqual([voice]);
    expect(() => runScriptRead([pair], remote, document.createElement("div"), vi.fn())).toThrow(
      "on-device",
    );
  });
  it("measures event-to-render onset/tail, cue peak, blink rises, tilt and explicit silent drift", () => {
    const meter = new ReadMeter(newDiagnostic(pair));
    meter.sample(0, 0, false, 0);
    meter.sample(20, 0.5, true, 0.18);
    expect(meter.row.silentOpenMs).toBe(20);
    meter.silent = false;
    meter.startedAt = 20;
    meter.sample(36, 1, true, -0.2);
    meter.sample(40, 1, false, 0);
    meter.sample(44, 0.5, true, 0);
    meter.endedAt = 50;
    meter.silent = true;
    meter.sample(66, 0, false, 0);
    expect(meter.row).toMatchObject({
      onsetLagMs: 16,
      tailCutoffMs: 16,
      jawLipPeak: 1,
      blinkCount: 2,
      tiltPeakDeg: 0.2,
      silentOpenMs: 20,
    });
  });
  it("does not invent onset or tail for an unread line", () => {
    const meter = new ReadMeter(newDiagnostic(pair));
    meter.sample(0, 0, false, 0);
    meter.sample(1000, 0, false, 0);
    expect(meter.row.onsetLagMs).toBeNull();
    expect(meter.row.tailCutoffMs).toBeNull();
    expect(meter.row.silentOpenMs).toBe(0);
  });
});

class Utterance {
  voice: SpeechSynthesisVoice | null = null;
  lang = "";
  pitch = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onpause: (() => void) | null = null;
  onresume: (() => void) | null = null;
  onboundary: ((e: { charIndex: number }) => void) | null = null;
  constructor(public text: string) {}
}

describe("extended on-device Q&A event rehearsal", () => {
  let spoken: Utterance[];
  let figure: HTMLElement;
  let unsubscribe: () => void;
  let read: ReturnType<typeof runScriptRead> | null;
  beforeEach(() => {
    vi.useFakeTimers();
    spoken = [];
    read = null;
    figure = document.createElement("div");
    figure.innerHTML = '<img data-cue="oh" style="opacity:0"><img data-cue="ah" style="opacity:0">';
    document.body.append(figure);
    unsubscribe = useAyra.subscribe((s) => {
      for (const el of figure.querySelectorAll<HTMLElement>("img"))
        el.style.opacity = s.mode === "speaking" && s.mouth === el.dataset["cue"] ? "1" : "0";
    });
    vi.stubGlobal(
      "DOMMatrixReadOnly",
      class {
        a = 1;
        b = 0;
      },
    );
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) =>
      window.setTimeout(() => fn(performance.now()), 16),
    );
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
    vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [voice],
      cancel: vi.fn(),
      speak: (u: Utterance) => {
        spoken.push(u);
        setTimeout(() => {
          u.onstart?.();
          u.onboundary?.({ charIndex: 0 });
        }, 30);
        setTimeout(() => u.onend?.(), 400);
      },
    });
    hush();
  });
  afterEach(() => {
    read?.cancel();
    unsubscribe();
    figure.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("reads all five answers, holds the one-second pause closed and completes diagnostics", async () => {
    const update = vi.fn();
    read = runScriptRead(parseReadScript(DEFAULT_READ_SCRIPT), voice, figure, update);
    await vi.advanceTimersByTimeAsync(14000);
    await read.done;
    const rows = update.mock.lastCall?.[0];
    expect(rows).toHaveLength(5);
    expect(rows.every((r: { status: string }) => r.status === "complete")).toBe(true);
    expect(rows[4].pauseMs).toBeGreaterThanOrEqual(1000);
    expect(rows.every((r: { silentOpenMs: number }) => r.silentOpenMs === 0)).toBe(true);
    expect(spoken).toHaveLength(6);
    expect(spoken.every((u) => u.voice === voice)).toBe(true);
    expect(useAyra.getState()).toMatchObject({ mode: "idle", mouth: "closed" });
  });
  it("stop prevents late speech events reopening the mouth or reading another line", async () => {
    const update = vi.fn();
    read = runScriptRead([pair, pair], voice, figure, update);
    await vi.advanceTimersByTimeAsync(650);
    read.cancel();
    await read.done;
    const old = spoken[0];
    old?.onstart?.();
    old?.onboundary?.({ charIndex: 0 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(spoken).toHaveLength(1);
    expect(useAyra.getState()).toMatchObject({ mode: "idle", mouth: "closed" });
    expect(update.mock.lastCall?.[0][0].status).toBe("stopped");
    expect(update.mock.lastCall?.[0][1].status).toBe("pending");
  });
  it("speech errors mark the line failed without claiming completion or retrying", async () => {
    const update = vi.fn();
    read = runScriptRead([pair, pair], voice, figure, update);
    await vi.advanceTimersByTimeAsync(650);
    spoken[0]?.onerror?.();
    await read.done;
    expect(update.mock.lastCall?.[0][0].status).toBe("failed");
    expect(update.mock.lastCall?.[0][1].status).toBe("pending");
    expect(spoken).toHaveLength(1);
    expect(useAyra.getState().mouth).toBe("closed");
  });
  it("a voice that never starts fails without pretending to read", async () => {
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [voice],
      cancel: vi.fn(),
      speak: vi.fn(),
    });
    const update = vi.fn();
    read = runScriptRead([pair], voice, figure, update);
    await vi.advanceTimersByTimeAsync(11000);
    await read.done;
    expect(update.mock.lastCall?.[0][0]).toMatchObject({
      status: "failed",
      onsetLagMs: null,
      jawLipPeak: 0,
    });
    expect(useAyra.getState().mouth).toBe("closed");
  });
  it("hiding the page stops the run rather than collecting suspended-frame diagnostics", async () => {
    const update = vi.fn();
    read = runScriptRead([pair, pair], voice, figure, update);
    await vi.advanceTimersByTimeAsync(650);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    await read.done;
    expect(update.mock.lastCall?.[0][0].status).toBe("stopped");
    expect(update.mock.lastCall?.[0][1].status).toBe("pending");
    expect(useAyra.getState().mouth).toBe("closed");
    hidden.mockRestore();
  });
});
