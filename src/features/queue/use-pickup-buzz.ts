"use client";

import { useEffect, useRef, useState } from "react";
import type { TicketStatus } from "./model";

const vibrationDurationMs = 4000;
const vibrationRefreshMs = 3500;
const returnToTicketDelayMs = 2500;
const audioEnableTimeoutMs = 1200;

async function waitForAudio(audio: AudioContext, resumed: Promise<void>) {
  let timeout: number | undefined;
  try {
    const started = await Promise.race([
      resumed.then(() => audio.state === "running"),
      new Promise<boolean>((resolve) => {
        timeout = window.setTimeout(() => resolve(audio.state === "running"), audioEnableTimeoutMs);
      }),
    ]);
    if (!started) throw new Error("Audio did not start.");
  } finally {
    window.clearTimeout(timeout);
  }
}

function getIPhoneAudioSession() {
  if (!navigator.userAgent.includes("iPhone")) return undefined;
  return (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
}

function beginMediaPlayback() {
  const session = getIPhoneAudioSession();
  if (!session || session.type === "playback") return;
  const previousType = session.type;
  try {
    session.type = "playback";
  } catch {
    return;
  }
  return () => {
    if (session.type === "playback") session.type = previousType;
  };
}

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

  async function enableAlert() {
    if (!isQrTicket || status !== "waiting" || permission === "enabling" || permission === "enabled") return;
    const canVibrate = typeof navigator.vibrate === "function";
    setPermission("enabling");

    try {
      const AudioContext = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof window.AudioContext }).webkitAudioContext;
      if (AudioContext) {
        const context = audio.current ??= new AudioContext();
        // Start a silent source inside the tap so WebKit can authorize the later buzzer.
        const unlock = context.createBufferSource();
        unlock.buffer = context.createBuffer(1, 1, context.sampleRate);
        unlock.connect(context.destination);
        unlock.onended = () => unlock.disconnect();
        unlock.start();
        if (context.state !== "running") {
          const resumed = context.resume();
          if (canVibrate) void resumed.catch(() => {});
          else await waitForAudio(context, resumed);
        }
        setPermission("enabled");
        return;
      }
    } catch {
      // Discard a stalled context so the next tap can try a fresh one.
      const context = audio.current;
      audio.current = null;
      if (context) void context.close().catch(() => {});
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
    let restoreAudioSession: (() => void) | undefined;

    function startSound() {
      const context = audio.current;
      if (!alerting || document.hidden || stopSound || context?.state !== "running") return;
      restoreAudioSession = beginMediaPlayback();
      try {
        stopSound = playPagerBuzz(context);
      } finally {
        if (!stopSound) {
          restoreAudioSession?.();
          restoreAudioSession = undefined;
        }
      }
    }

    async function resumeAudio() {
      const context = audio.current;
      if (!context) return;
      try {
        // Safari can leave Web Audio interrupted after a tab switch or screen lock.
        if (context.state === "interrupted") await context.suspend();
        if (!alerting || document.hidden) return;
        if (context.state !== "running") await context.resume();
        startSound();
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
      void resumeAudio();
      startVibration();
    }

    function start() {
      if (document.hidden || alerting) return;
      alerting = true;
      void resumeAudio();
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
      restoreAudioSession?.();
      restoreAudioSession = undefined;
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
