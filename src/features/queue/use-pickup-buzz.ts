"use client";

import { useEffect, useRef } from "react";
import type { TicketStatus } from "./model";

const buzzIntervalMs = 4000;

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
  function silence() {
    if (!tone.onended) return;
    tone.onended = null;
    tone.disconnect();
    gain.disconnect();
  }
  tone.onended = silence;
  tone.start(start);
  tone.stop(start + 0.44);
  return silence;
}

export function usePickupBuzz(status: TicketStatus | null, isQrTicket: boolean) {
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => () => {
    const context = audio.current;
    audio.current = null;
    if (context) void context.close().catch(() => {});
  }, []);

  useEffect(() => {
    if (!isQrTicket || status === "collected") return;
    let interval: number | undefined;
    let silence: (() => void) | undefined;
    let vibrated = false;

    function resumeAudio() {
      if (typeof window.AudioContext !== "function") return;
      try {
        const context = audio.current ??= new AudioContext();
        if (context.state !== "running") void context.resume().catch(() => {});
      } catch {
        // The visual Ready ticket still works when device playback is blocked.
      }
    }

    function handleInteraction(event: Event) {
      // Resume directly from the touch gesture. Safari may skip a click on plain ticket text.
      if (event.isTrusted && !document.hidden) resumeAudio();
    }

    function pulse() {
      if (document.hidden) return;
      if (navigator.userActivation?.hasBeenActive !== false) {
        vibrated = navigator.vibrate?.([150, 85, 150]) || vibrated;
      }
      const context = audio.current;
      if (context?.state === "running") {
        silence?.();
        silence = playChime(context);
      }
    }

    function start(immediately: boolean) {
      if (status !== "ready" || document.hidden || interval !== undefined) return;
      resumeAudio();
      if (immediately) pulse();
      interval = window.setInterval(pulse, buzzIntervalMs);
    }

    function stop() {
      window.clearInterval(interval);
      interval = undefined;
      silence?.();
      silence = undefined;
      if (vibrated) navigator.vibrate?.(0);
      vibrated = false;
    }

    function handleVisibility() {
      if (document.hidden) stop();
      // Give the pickup status check a chance to refresh before the next alert.
      else start(false);
    }

    start(true);
    document.addEventListener("touchend", handleInteraction, { capture: true, passive: true });
    document.addEventListener("click", handleInteraction);
    document.addEventListener("keydown", handleInteraction);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", stop);
    return () => {
      stop();
      document.removeEventListener("touchend", handleInteraction, true);
      document.removeEventListener("click", handleInteraction);
      document.removeEventListener("keydown", handleInteraction);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", stop);
    };
  }, [isQrTicket, status]);
}
