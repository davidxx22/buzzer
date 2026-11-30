"use client";

import { useEffect, useRef, useState } from "react";
import type { TicketStatus } from "./model";

const vibrationDurationMs = 4000;
const vibrationRefreshMs = 3500;
const returnToTicketDelayMs = 2500;

function playPagerBuzz(audio: AudioContext) {
  const start = audio.currentTime;
  const tone = audio.createOscillator();
  const wobble = audio.createOscillator();
  const pitchRange = audio.createGain();
  const volume = audio.createGain();

  tone.type = "triangle";
  tone.frequency.value = 740;
  wobble.frequency.value = 8;
  pitchRange.gain.value = 85;
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(0.08, start + 0.015);
  wobble.connect(pitchRange).connect(tone.frequency);
  tone.connect(volume).connect(audio.destination);

  tone.onended = () => {
    wobble.disconnect();
    pitchRange.disconnect();
    tone.disconnect();
    volume.disconnect();
  };
  wobble.start(start);
  tone.start(start);

  return () => {
    const end = audio.currentTime;
    volume.gain.cancelScheduledValues(end);
    volume.gain.setTargetAtTime(0, end, 0.005);
    wobble.stop(end + 0.025);
    tone.stop(end + 0.025);
  };
}

export function usePickupBuzz(status: TicketStatus | null, isQrTicket: boolean, muted: boolean) {
  const audio = useRef<AudioContext | null>(null);
  const [permission, setPermission] = useState<"idle" | "enabling" | "enabled" | "unavailable">("idle");

  async function enableAlert() {
    if (!isQrTicket || status !== "waiting" || permission === "enabling" || permission === "enabled") return;
    setPermission("enabling");
    const canVibrate = typeof navigator.vibrate === "function";

    try {
      if (typeof window.AudioContext === "function") {
        // Resume inside the button's click so the browser can authorize later playback.
        const context = audio.current ??= new AudioContext();
        if (context.state !== "running") {
          const resumed = context.resume();
          if (canVibrate) void resumed.catch(() => {});
          else await resumed;
        }
        setPermission("enabled");
        return;
      }
    } catch {
      // Vibration can still work when the browser cannot prepare audio.
    }
    setPermission(canVibrate ? "enabled" : "unavailable");
  }

  useEffect(() => {
    if (!isQrTicket || permission !== "enabled" || status !== "ready" || muted) return;
    let alerting = false;
    let returnTimer: number | undefined;
    let vibrationTimer: number | undefined;
    let stopSound: (() => void) | undefined;

    function startSound() {
      const context = audio.current;
      if (!alerting || document.hidden || stopSound || context?.state !== "running") return;
      stopSound = playPagerBuzz(context);
    }

    function resumeAudio() {
      const context = audio.current;
      if (!context) return;
      try {
        if (context.state === "running") startSound();
        else void context.resume().then(startSound).catch(() => {});
      } catch {
        // The visual Ready ticket still works when device playback is blocked.
      }
    }

    function startVibration() {
      if (!alerting || vibrationTimer !== undefined || navigator.userActivation?.hasBeenActive === false) return;
      if (!navigator.vibrate?.(vibrationDurationMs)) return;
      // Refresh before the preceding vibration request expires on supported devices.
      vibrationTimer = window.setInterval(() => {
        if (!document.hidden) navigator.vibrate?.(vibrationDurationMs);
      }, vibrationRefreshMs);
    }

    function handleInteraction(event: Event) {
      // Resume directly from the touch gesture. Safari may skip a click on plain ticket text.
      if (!event.isTrusted || document.hidden) return;
      resumeAudio();
      startVibration();
    }

    function start() {
      if (document.hidden || alerting) return;
      alerting = true;
      resumeAudio();
      startVibration();
    }

    function stop() {
      alerting = false;
      window.clearTimeout(returnTimer);
      if (vibrationTimer !== undefined) {
        window.clearInterval(vibrationTimer);
        vibrationTimer = undefined;
        navigator.vibrate?.(0);
      }
      stopSound?.();
      stopSound = undefined;
    }

    function handleVisibility() {
      if (document.hidden) stop();
      // Check for a collection that might have happened while the ticket was hidden.
      else returnTimer = window.setTimeout(start, returnToTicketDelayMs);
    }

    start();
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
  }, [isQrTicket, muted, permission, status]);

  useEffect(() => () => {
    const context = audio.current;
    audio.current = null;
    if (context) void context.close().catch(() => {});
  }, []);

  return { permission, enableAlert };
}
