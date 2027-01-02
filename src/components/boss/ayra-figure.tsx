import { useEffect, useRef, useState } from "react";

import eyesClosed from "@/assets/ayra-eyes-closed.webp.asset.json";
import listening from "@/assets/ayra-listening.webp.asset.json";
import mouthAh from "@/assets/ayra-mouth-ah.webp.asset.json";
import mouthOh from "@/assets/ayra-mouth-oh.webp.asset.json";
import portrait from "@/assets/ayra-portrait.webp.asset.json";
import { useAyra } from "@/lib/boss/voice";
import { useBoss } from "@/lib/boss/store";
import { cn } from "@/lib/utils";

// Where each expression sits on the portrait, as a share of its width and height.
const EYES = { left: "30.816%", top: "33.691%", width: "38.628%", height: "7.812%" };
const MOUTH = { left: "38.194%", top: "45.166%", width: "23.438%", height: "10.01%" };

export function AyraFigure({ className }: { className?: string }) {
  const mode = useAyra((s) => s.mode);
  const mouth = useAyra((s) => s.mouth);
  const motion = useBoss((s) => s.prefs.motion);
  const [blink, setBlink] = useState(false);
  const figure = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let t = 0;
    const next = (delay: number) => {
      t = window.setTimeout(() => {
        setBlink(true);
        t = window.setTimeout(() => {
          setBlink(false);
          next(2800 + Math.random() * 3200);
        }, 110);
      }, delay);
    };
    const sync = () => {
      window.clearTimeout(t);
      setBlink(false);
      if (motion && !media.matches && !document.hidden) next(1800 + Math.random() * 1200);
    };
    sync();
    media.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearTimeout(t);
      media.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [motion]);

  useEffect(() => {
    // She leans a few pixels towards the pointer.
    const lean = (e: PointerEvent) => {
      const el = figure.current;
      if (
        !el ||
        !motion ||
        e.pointerType === "touch" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        el.closest(".still")
      )
        return;
      el.style.setProperty("--px", `${((e.clientX / window.innerWidth - 0.5) * 4).toFixed(1)}px`);
      el.style.setProperty("--py", `${((e.clientY / window.innerHeight - 0.5) * 2).toFixed(1)}px`);
    };
    const reset = () => {
      figure.current?.style.setProperty("--px", "0px");
      figure.current?.style.setProperty("--py", "0px");
    };
    reset();
    window.addEventListener("pointermove", lean, { passive: true });
    window.addEventListener("blur", reset);
    document.addEventListener("pointerleave", reset);
    return () => {
      window.removeEventListener("pointermove", lean);
      window.removeEventListener("blur", reset);
      document.removeEventListener("pointerleave", reset);
    };
  }, [motion]);

  return (
    <div className={cn("ayra-frame", className)}>
      <div
        ref={figure}
        data-mode={mode}
        data-mouth={mode === "speaking" ? mouth : "closed"}
        data-blink={blink}
        data-motion={motion}
        className={cn(
          "ayra-figure",
          mode === "listening" && "ayra-listen",
          mode === "thinking" && "ayra-think",
          mode === "speaking" && "ayra-talk",
        )}
      >
        <div className="ayra-breath">
          <img
            src={portrait.url}
            alt="AYRA, the AI CEO"
            fetchPriority="high"
            style={{ objectFit: "cover", objectPosition: "50% 4%" }}
            className="inset-0 size-full"
            draggable={false}
          />
          <img
            src={mouthOh.url}
            data-cue="oh"
            alt=""
            style={MOUTH}
            className={cn(
              "transition-opacity duration-0",
              mode === "speaking" && mouth === "oh" ? "opacity-100" : "opacity-0",
            )}
          />
          <img
            src={mouthAh.url}
            data-cue="ah"
            alt=""
            style={MOUTH}
            className={cn(
              "transition-opacity duration-0",
              mode === "speaking" && mouth === "ah" ? "opacity-100" : "opacity-0",
            )}
          />
          <img
            src={listening.url}
            alt=""
            className={cn(
              "inset-0 size-full transition-opacity duration-500",
              mode === "listening" ? "opacity-100" : "opacity-0",
            )}
          />
          <img
            src={eyesClosed.url}
            alt=""
            style={EYES}
            className={cn("transition-opacity duration-75", blink ? "opacity-100" : "opacity-0")}
          />
        </div>
      </div>
    </div>
  );
}
