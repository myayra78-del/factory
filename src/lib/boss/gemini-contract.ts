import { z } from "zod";
export const GEMINI_LIVE_MODEL = "models/gemini-4-live";
export const liveConsent = z.object({ consent: z.literal(true) });
export function geminiSetup() {
  return {
    model: GEMINI_LIVE_MODEL,
    generationConfig: { responseModalities: ["AUDIO"], maxOutputTokens: 1024 },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    realtimeInputConfig: {
      automaticActivityDetection: { disabled: true },
      activityHandling: "START_OF_ACTIVITY_INTERRUPTS",
    },
    systemInstruction: {
      parts: [
        {
          text: "You are AYRA, a calm, polite voice companion. Give concise helpful answers in the language the caller uses. Speak naturally and respectfully. This is a voice test only: you have no tools and cannot change files, tasks, accounts, payments or deployments. Do not claim to have done external actions. Do not request secrets. Do not invent business facts or pricing. Stop speaking when interrupted.",
        },
      ],
    },
    tools: [],
  };
}
export function tokenRequest(now: number) {
  return {
    uses: 1,
    expireTime: new Date(now + 5 * 60 * 1000).toISOString(),
    newSessionExpireTime: new Date(now + 60000).toISOString(),
    bidiGenerateContentSetup: geminiSetup(),
  };
}
/** Mono little-endian PCM16, resampled from the actual device rate. */
export function encodePcm(samples: Float32Array, rate: number): Uint8Array {
  const count = Math.floor((samples.length * 16000) / rate);
  const bytes = new Uint8Array(count * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < count; i++) {
    const from = Math.floor((i * rate) / 16000),
      to = Math.min(samples.length, Math.max(from + 1, Math.floor(((i + 1) * rate) / 16000)));
    let sum = 0;
    for (let j = from; j < to; j++) sum += samples[j] ?? 0;
    const x = Math.max(-1, Math.min(1, sum / (to - from)));
    view.setInt16(i * 2, Math.round(x * (x < 0 ? 32768 : 32767)), true);
  }
  return bytes;
}
export function decodePcm(bytes: Uint8Array): Float32Array {
  if (bytes.length % 2) throw new Error("Invalid PCM chunk");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const samples = new Float32Array(bytes.length / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
  return samples;
}
