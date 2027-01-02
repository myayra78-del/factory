import { create } from "zustand";

import { doWork, parseWork } from "@/lib/browser/commands";

import { answer } from "./ayra";
import { nowIso, uid } from "./fmt";
import { play } from "./sound";
import { useBoss } from "./store";

export type Mouth = "closed" | "oh" | "ah";
type AyraState = {
  mode: "idle" | "listening" | "thinking" | "speaking";
  mouth: Mouth;
  heard: string;
  problem: string;
};

export const useAyra = create<AyraState>()(() => ({
  mode: "idle",
  mouth: "closed",
  heard: "",
  problem: "",
}));

/** The part of the browser's speech recognition this app uses; TypeScript ships no types for it. */
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

let recognition: Recognition | null = null;
let ticker = 0;
let thinking = 0;
let turn = 0;

function shape(ch: string): Mouth {
  if (/[aei]/i.test(ch)) return "ah";
  if (/[\sbmp.,?!:;'"]/i.test(ch) || !ch) return "closed";
  return "oh";
}

export function hush() {
  window.clearInterval(ticker);
  window.clearTimeout(thinking);
  turn += 1;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  useAyra.setState({ mode: "idle", mouth: "closed" });
}

export type SpeechCueEvent = "start" | "pause" | "resume" | "end" | "error";
type SpeechCueOptions = {
  voice: SpeechSynthesisVoice;
  onEvent: (event: SpeechCueEvent) => void;
};

/** Approximate image-based mouth cues, timed to browser speech events; not phoneme lip sync. */
export function speak(text: string, options?: SpeechCueOptions) {
  hush();
  if (!text.trim()) return;
  const mine = turn;
  let anchor = { pos: 0, at: performance.now() };
  let position = 0;
  let running = false;
  let boundaries = false;
  const rate = 14;
  const done = (event: "end" | "error") => {
    if (mine !== turn) return;
    window.clearInterval(ticker);
    turn += 1;
    useAyra.setState({ mode: "idle", mouth: "closed" });
    options?.onEvent(event);
  };
  const start = (event: "start" | "resume") => {
    if (mine !== turn) return;
    window.clearInterval(ticker);
    anchor.at = performance.now();
    running = true;
    useAyra.setState({ mode: "speaking", mouth: shape(text.charAt(anchor.pos)) });
    options?.onEvent(event);
    ticker = window.setInterval(() => {
      if (mine !== turn) return;
      position = Math.floor(anchor.pos + ((performance.now() - anchor.at) / 1000) * rate);
      // Once word events are available, never race into the next word during
      // a spoken pause. Without them this remains a text-paced approximation.
      const wordLength = text.slice(anchor.pos).search(/\s|[.,?!;:]/);
      const wordEnd = wordLength < 0 ? text.length : anchor.pos + wordLength;
      if (boundaries) position = Math.min(position, wordEnd);
      const mouth = shape(text.charAt(position));
      if (useAyra.getState().mouth !== mouth) useAyra.setState({ mouth });
    }, 80);
  };
  if ((options || useBoss.getState().prefs.voice) && "speechSynthesis" in window) {
    const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
    const voice =
      voices.find((v) => /female|samantha|zira|heera|aria|jenny|neerja/i.test(v.name)) ??
      voices.find((v) => v.lang === "en-IN") ??
      voices[0];
    if (typeof SpeechSynthesisUtterance !== "undefined") {
      const u = new SpeechSynthesisUtterance(text);
      if (options) {
        u.voice = options.voice;
        u.lang = options.voice.lang;
      } else if (voice) u.voice = voice;
      u.pitch = 1.08;
      u.onstart = () => start("start");
      u.onboundary = (e) => {
        if (mine !== turn || !running || !Number.isFinite(e.charIndex)) return;
        position = Math.max(0, Math.min(text.length, Math.floor(e.charIndex)));
        boundaries = true;
        anchor = { pos: position, at: performance.now() };
        useAyra.setState({ mouth: shape(text.charAt(position)) });
      };
      u.onpause = () => {
        if (mine !== turn) return;
        window.clearInterval(ticker);
        running = false;
        anchor.pos = position;
        useAyra.setState({ mode: "idle", mouth: "closed" });
        options?.onEvent("pause");
      };
      u.onresume = () => start("resume");
      u.onend = () => done("end");
      u.onerror = () => done("error");
      try {
        window.speechSynthesis.speak(u);
      } catch {
        done("error");
      }
      return;
    }
  }
  // No audio means no pretend speaking or mouth movement.
  options?.onEvent("error");
}

/** One sentence from the Boss: AYRA carries it out, replies, and may point at a page. */
export function tellAyra(text: string, open?: (view: string) => void) {
  const said = text.trim();
  if (!said) return;
  hush();
  const partner = useBoss.getState().talkTo;
  const mine = turn;
  const add = (who: "boss" | "ayra", line: string, view?: string) =>
    useBoss.getState().quiet((s) => {
      s.chat.push({
        id: uid(),
        who,
        text: line,
        at: nowIso(),
        with: partner,
        ...(view ? { view } : {}),
      });
      s.chat = s.chat.slice(-200);
    });
  add("boss", said);
  useAyra.setState({ mode: "thinking", heard: "", problem: "" });
  thinking = window.setTimeout(async () => {
    const work = parseWork(said);
    const { reply, view } = work ? await doWork(work, partner) : answer(said, partner);
    add("ayra", reply, view);
    // The Boss moved on while she worked: keep the reply, but don't talk over him.
    if (mine !== turn) return;
    play("good");
    speak(reply);
    if (view) open?.(view);
  }, 420);
}

/** Listens once and hands back the words, without giving them to AYRA as an instruction. */
export function dictate(onText: (text: string) => void, onProblem: (problem: string) => void) {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  const Ctor = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
  if (!Ctor) {
    onProblem("This browser can't listen. Try Chrome or Edge, or type instead.");
    return;
  }
  recognition?.abort();
  const r = new Ctor();
  recognition = r;
  r.lang = navigator.language || "en-IN";
  r.interimResults = false;
  r.onresult = (e) =>
    onText(
      Array.from(e.results)
        .map((x) => x[0]?.transcript ?? "")
        .join(" ")
        .trim(),
    );
  r.onerror = () => onProblem("I couldn't hear that. Try again, or type instead.");
  r.onend = () => {
    if (recognition === r) recognition = null;
  };
  try {
    r.start();
  } catch {
    onProblem("I couldn't start listening. Try again, or type instead.");
  }
}

export function stopListening() {
  recognition?.stop();
}

export function listen(open?: (view: string) => void) {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  const Ctor = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
  hush();
  if (!Ctor) {
    useAyra.setState({
      problem: "This browser can't listen. Try Chrome or Edge, or type instead.",
    });
    return;
  }
  let finalText = "";
  let failed = false;
  recognition?.abort();
  const r = new Ctor();
  recognition = r;
  // The browser listens in the language it is set to; it cannot switch by itself mid-sentence.
  r.lang = navigator.language || "en-IN";
  r.interimResults = true;
  r.onresult = (e) => {
    finalText = Array.from(e.results)
      .map((x) => x[0]?.transcript ?? "")
      .join(" ");
    useAyra.setState({ heard: finalText });
  };
  r.onerror = (e) => {
    failed = true;
    const blocked = e.error === "not-allowed" || e.error === "service-not-allowed";
    useAyra.setState({
      problem: blocked
        ? "The microphone is blocked. Allow it in your browser, or open the panel in its own tab."
        : e.error === "no-speech"
          ? "I didn't hear anything. Tap the microphone and try again."
          : "I couldn't listen just now. Try again, or type instead.",
    });
  };
  r.onend = () => {
    if (recognition === r) recognition = null;
    useAyra.setState({ mode: "idle", heard: "" });
    if (!failed && finalText) tellAyra(finalText, open);
  };
  useAyra.setState({ mode: "listening", heard: "", problem: "" });
  try {
    r.start();
  } catch {
    useAyra.setState({
      mode: "idle",
      problem: "I couldn't start listening. Try again, or type instead.",
    });
  }
}
