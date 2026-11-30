"use client";

import { useEffect, useRef, useState } from "react";
import type { TicketStatus } from "./model";

const vibrationDurationMs = 4000;
const vibrationRefreshMs = 3500;
const returnToTicketDelayMs = 2500;

function playPagerBuzz(audio: AudioContext) {
  const { sampleRate } = audio;
  const pattern = audio.createBuffer(1, Math.round(0.62 * sampleRate), sampleRate);
  const samples = pattern.getChannelData(0);
  const beepLength = Math.round(0.09 * sampleRate);
  const fadeLength = Math.round(0.005 * sampleRate);
  const radiansPerSample = 2 * Math.PI * 950 / sampleRate;

  for (const offset of [0, 0.13, 0.26]) {
    const firstSample = Math.round(offset * sampleRate);
    for (let i = 0; i < beepLength; i++) {
      const envelope = Math.min(1, i / fadeLength, (beepLength - 1 - i) / fadeLength);
      const phase = i * radiansPerSample;
      samples[firstSample + i] = 0.08 * envelope * (Math.sin(phase) + 0.18 * Math.sin(2 * phase));
    }
  }

  const buzzer = audio.createBufferSource();
  const volume = audio.createGain();
  buzzer.buffer = pattern;
  buzzer.loop = true;
  buzzer.connect(volume).connect(audio.destination);
  buzzer.onended = () => {
    buzzer.disconnect();
    volume.disconnect();
  };
  buzzer.start();

  return () => {
    const end = audio.currentTime;
    volume.gain.setTargetAtTime(0, end, 0.005);
    buzzer.stop(end + 0.025);
  };
}

export function usePickupBuzz(status: TicketStatus | null, isQrTicket: boolean, muted: boolean) {
  const audio = useRef<AudioContext | null>(null);
  const [permission, setPermission] = useState<"idle" | "enabling" | "enabled" | "unavailable">("idle");
  const [canVibrate, setCanVibrate] = useState(false);
  const [vibrationOnly, setVibrationOnly] = useState(false);

  useEffect(() => {
    setCanVibrate(typeof navigator.vibrate === "function");
  }, []);

  async function enableAlert() {
    if (!isQrTicket || status !== "waiting" || permission === "enabling" || permission === "enabled") return;
    if (vibrationOnly && canVibrate) {
      setPermission("enabled");
      return;
    }
    setPermission("enabling");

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
      if (vibrationOnly) return;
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
  }, [isQrTicket, muted, permission, status, vibrationOnly]);

  useEffect(() => () => {
    const context = audio.current;
    audio.current = null;
    if (context) void context.close().catch(() => {});
  }, []);

  return { permission, enableAlert, canVibrate, vibrationOnly, setVibrationOnly };
}
