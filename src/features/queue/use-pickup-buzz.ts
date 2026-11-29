"use client";

import { useEffect, useRef, useState } from "react";
import type { TicketStatus } from "./model";

function playChime(audio: AudioContext) {
  const start = audio.currentTime;
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  tone.frequency.setValueAtTime(660, start);
  tone.frequency.setValueAtTime(880, start + 0.21);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
  gain.gain.linearRampToValueAtTime(0, start + 0.18);
  gain.gain.setValueAtTime(0, start + 0.21);
  gain.gain.linearRampToValueAtTime(0.12, start + 0.23);
  gain.gain.linearRampToValueAtTime(0, start + 0.43);
  tone.connect(gain).connect(audio.destination);
  tone.onended = () => {
    tone.disconnect();
    gain.disconnect();
  };
  tone.start(start);
  tone.stop(start + 0.44);
}

export function usePickupBuzz(status: TicketStatus | null) {
  const [state, setState] = useState<"off" | "enabling" | "enabled" | "unavailable">("off");
  const audio = useRef<AudioContext | null>(null);
  const played = useRef(false);

  useEffect(() => () => {
    const context = audio.current;
    audio.current = null;
    if (context) void context.close().catch(() => {});
  }, []);

  async function enable() {
    setState("enabling");
    const canVibrate = typeof navigator.vibrate === "function";

    try {
      if (typeof window.AudioContext === "function") {
        const context = audio.current ?? new AudioContext();
        audio.current = context;
        // Resume inside the tap so the browser can authorize the later chime.
        const resumed = context.resume();
        if (!canVibrate) await resumed;
        else void resumed.catch(() => {});
      } else if (!canVibrate) {
        setState("unavailable");
        return;
      }
      setState("enabled");
    } catch {
      setState(canVibrate ? "enabled" : "unavailable");
    }
  }

  useEffect(() => {
    if (status !== "ready" || state !== "enabled" || played.current) return;
    let active = true;

    async function notify() {
      if (document.hidden || played.current) return;
      played.current = true;
      navigator.vibrate?.([150, 85, 150]);
      const context = audio.current;
      if (!context) return;
      try {
        if (context.state !== "running") await context.resume();
        if (active && !document.hidden && context.state === "running") playChime(context);
      } catch {
        // The visual Ready ticket still works when device playback is blocked.
      }
    }

    void notify();
    document.addEventListener("visibilitychange", notify);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", notify);
    };
  }, [state, status]);

  return { state, enable };
}
