import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AyraFigure } from "@/components/boss/ayra-figure";
import { useBoss } from "@/lib/boss/store";
import { useAyra } from "@/lib/boss/voice";

describe("AYRA blink lifecycle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    useBoss.getState().quiet((s) => {
      s.prefs.motion = true;
    });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const figure = () =>
    screen.getByRole("img", { name: "AYRA, the AI CEO" }).parentElement?.parentElement;
  it("closes briefly then reopens, without an immediate double blink", () => {
    render(<AyraFigure />);
    act(() => {
      vi.advanceTimersByTime(1800);
    });
    expect(figure()).toHaveAttribute("data-blink", "true");
    act(() => {
      vi.advanceTimersByTime(110);
    });
    expect(figure()).toHaveAttribute("data-blink", "false");
    act(() => {
      vi.advanceTimersByTime(180);
    });
    expect(figure()).toHaveAttribute("data-blink", "false");
  });
  it("never displays mouth cues outside speaking, even with a stale cue", () => {
    useAyra.setState({ mode: "idle", mouth: "ah" });
    render(<AyraFigure />);
    expect(figure()).toHaveAttribute("data-mouth", "closed");
    act(() => useAyra.setState({ mode: "listening", mouth: "oh" }));
    expect(figure()).toHaveAttribute("data-mouth", "closed");
    act(() => useAyra.setState({ mode: "idle", mouth: "closed" }));
  });
  it("motion off clears a blink immediately and cancels future blinks", () => {
    render(<AyraFigure />);
    act(() => {
      vi.advanceTimersByTime(1800);
    });
    act(() => {
      useBoss.getState().quiet((s) => {
        s.prefs.motion = false;
      });
    });
    expect(figure()).toHaveAttribute("data-blink", "false");
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(figure()).toHaveAttribute("data-blink", "false");
  });
  it("hidden pages stop blinking and restart gently on return", () => {
    let hidden = false;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    render(<AyraFigure />);
    hidden = true;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(10000);
    });
    expect(figure()).toHaveAttribute("data-blink", "false");
    hidden = false;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(1800);
    });
    expect(figure()).toHaveAttribute("data-blink", "true");
  });
});
