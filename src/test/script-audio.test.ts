import { describe, expect, it } from "vitest";
import {
  analyzeWave,
  calibrationAudio,
  waveLevelAt,
  runScriptAudio,
} from "@/lib/boss/script-audio";
import { mouthFromLevel } from "@/lib/boss/local-audio";

describe("decoded local waveform timing", () => {
  it("generates real local PCM calibration with a one-second gap, labeled not speech", async () => {
    const file = calibrationAudio();
    expect(file.name).toBe("CALIBRATION-NOT-SPEECH.wav");
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(file);
    });
    const view = new DataView(bytes);
    const pcm = new Float32Array((bytes.byteLength - 44) / 2);
    for (let i = 0; i < pcm.length; i++) pcm[i] = view.getInt16(44 + i * 2, true) / 32768;
    const wave = analyzeWave([pcm], view.getUint32(24, true));
    expect(wave.duration).toBe(3);
    expect(wave.first).toBe(0.3);
    expect(wave.last).toBe(2.3);
    expect(wave.silentSeconds).toBeCloseTo(2);
    expect(mouthFromLevel(waveLevelAt(wave, 1.25))).toBe("closed");
  });
  it("finds sound onset, end and silence from real PCM rather than speech events", () => {
    const pcm = new Float32Array(1000);
    pcm.fill(0.2, 100, 300);
    pcm.fill(0.1, 600, 800);
    const wave = analyzeWave([pcm], 1000);
    expect(wave.first).toBe(0.1);
    expect(wave.last).toBe(0.8);
    expect(wave.duration).toBe(1);
    expect(wave.silentSeconds).toBeCloseTo(0.6);
    expect(wave.peak).toBeCloseTo(0.2);
    expect(mouthFromLevel(waveLevelAt(wave, 0.15))).toBe("ah");
    expect(mouthFromLevel(waveLevelAt(wave, 0.45))).toBe("closed");
    expect(waveLevelAt(wave, -0.1)).toBe(0);
    expect(waveLevelAt(wave, 1)).toBe(0);
  });
  it("does not invent onset or tail for completely silent audio", () => {
    const wave = analyzeWave([new Float32Array(1000)], 1000);
    expect(wave.first).toBeNull();
    expect(wave.last).toBeNull();
    expect(wave.silentSeconds).toBeCloseTo(1);
    expect(wave.peak).toBe(0);
  });
  it("measures every channel without canceling opposing stereo signals", () => {
    const wave = analyzeWave(
      [new Float32Array(100).fill(0.2), new Float32Array(100).fill(-0.2)],
      1000,
    );
    expect(wave.peak).toBeCloseTo(0.2);
    expect(wave.first).toBe(0);
  });
  it("requires one local file for every answer", () => {
    expect(() =>
      runScriptAudio(
        [{ title: "Test", question: "Q", answer: "A" }],
        [],
        document.createElement("div"),
        () => {},
      ),
    ).toThrow("every answer");
  });
  it("rejects empty audio", () => {
    expect(() => analyzeWave([], 1000)).toThrow();
    expect(() => analyzeWave([new Float32Array()], 1000)).toThrow();
  });
});
