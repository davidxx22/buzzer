"use client";

import { useEffect, useRef, useState } from "react";
import type { TicketStatus } from "./model";

const vibrationDurationMs = 4000;
const vibrationRefreshMs = 3500;
const returnToTicketDelayMs = 2500;
const audioEnableTimeoutMs = 1200;

async function waitForAudio(resumed: Promise<void>, isRunning?: () => boolean) {
  let timeout: number | undefined;
  try {
    const started = await Promise.race([
      resumed.then(() => isRunning?.() ?? true),
      new Promise<boolean>((resolve) => {
        timeout = window.setTimeout(() => resolve(isRunning?.() ?? false), audioEnableTimeoutMs);
      }),
    ]);
    if (!started) throw new Error("Audio did not start.");
  } finally {
    window.clearTimeout(timeout);
  }
}

function beginMediaPlayback() {
  if (!navigator.userAgent.includes("iPhone")) return;
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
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

const pagerDuration = 0.62;

function fillPagerSamples(samples: Float32Array, sampleRate: number) {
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
}

function wavMediaUrl(samples: Float32Array, sampleRate: number) {
  const buffer = new ArrayBuffer(44 + 2 * samples.length);
  const wav = new DataView(buffer);

  // PCM WAV header for a single channel of 16-bit samples.
  wav.setUint32(0, 0x52494646); // RIFF
  wav.setUint32(4, wav.byteLength - 8, true);
  wav.setUint32(8, 0x57415645); // WAVE
  wav.setUint32(12, 0x666d7420); // fmt
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, sampleRate, true);
  wav.setUint32(28, 2 * sampleRate, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  wav.setUint32(36, 0x64617461); // data
  wav.setUint32(40, 2 * samples.length, true);
  samples.forEach((sample, index) => wav.setInt16(44 + 2 * index, Math.round(sample * 32767), true));
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

function pagerMediaUrl() {
  const sampleRate = 16000;
  const samples = new Float32Array(Math.round(pagerDuration * sampleRate));
  fillPagerSamples(samples, sampleRate);
  return wavMediaUrl(samples, sampleRate);
}

function playPagerBuzz(audio: AudioContext) {
  const { sampleRate } = audio;
  const pattern = audio.createBuffer(1, Math.round(pagerDuration * sampleRate), sampleRate);
  fillPagerSamples(pattern.getChannelData(0), sampleRate);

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
  const media = useRef<HTMLAudioElement | null>(null);
  const mediaUrl = useRef<string | null>(null);
  const [permission, setPermission] = useState<"idle" | "enabling" | "enabled" | "unavailable">("idle");

  async function enableAlert() {
    if (!isQrTicket || status !== "waiting" || permission === "enabling" || permission === "enabled") return;
    const canVibrate = typeof navigator.vibrate === "function";
    setPermission("enabling");

    try {
      if (navigator.userAgent.includes("iPhone")) {
        // Start the same media element from the tap, using a silent clip to keep Waiting quiet.
        const silentUrl = wavMediaUrl(new Float32Array(1600), 16000);
        const player = media.current = new Audio(silentUrl);
        try {
          await waitForAudio(player.play());
        } finally {
          player.pause();
          URL.revokeObjectURL(silentUrl);
        }
        if (media.current !== player) return;
        player.src = mediaUrl.current ??= pagerMediaUrl();
        player.loop = true;
        setPermission("enabled");
        return;
      }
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
          else await waitForAudio(resumed, () => context.state === "running");
        }
        setPermission("enabled");
        return;
      }
    } catch {
      // Discard a stalled context so the next tap can try a fresh one.
      media.current = null;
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
      const player = media.current;
      if (player) {
        if (!alerting || document.hidden || stopSound) return;
        const pause = () => {
          player.pause();
          player.currentTime = 0;
        };
        stopSound = pause;
        restoreAudioSession = beginMediaPlayback();
        try {
          await player.play();
        } catch {
          if (stopSound !== pause) return;
          stopSound = undefined;
          restoreAudioSession?.();
          restoreAudioSession = undefined;
        }
        return;
      }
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
    media.current?.pause();
    media.current = null;
    if (mediaUrl.current) URL.revokeObjectURL(mediaUrl.current);
    mediaUrl.current = null;
    const context = audio.current;
    audio.current = null;
    if (context) void context.close().catch(() => {});
  }, []);

  return { permission, enableAlert };
}
