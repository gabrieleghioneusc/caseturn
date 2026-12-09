"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Turn-by-turn recording. The browser records in its own format (webm/opus in Chrome, mp4 in Safari); we decode it
 * and re-encode as 16 kHz mono WAV, which Gemini accepts everywhere and keeps uploads small.
 */
export function useRecorder() {
  const [recording, setRecording] = useState(false);
  const [level, setLevel] = useState(0);
  /** What the browser's own speech recognition hears while recording, shown live. The server transcript replaces it. */
  const [live, setLive] = useState("");
  const recog = useRef<{ stop: () => void } | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stopLevel = useRef<() => void>(() => {});
  /** Loudest moment of the current recording (0-128). Silence stays under ~3 even with noise suppression on. */
  const loudest = useRef(0);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mr = new MediaRecorder(stream);
    chunks.current = [];
    mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    mr.start();
    rec.current = mr;
    loudest.current = 0;
    setRecording(true);
    setLive("");
    recog.current = startLive(setLive);

    // Input level for the meter.
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    let raf = 0;
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      loudest.current = Math.max(loudest.current, peak);
      setLevel(Math.min(1, peak / 64));
      raf = requestAnimationFrame(tick);
    };
    tick();
    stopLevel.current = () => {
      cancelAnimationFrame(raf);
      ctx.close();
      setLevel(0);
    };
  }, []);

  /** Stops and returns the recording as WAV, or null if nothing (or only silence) was recorded. A silent clip is never
   *  sent: speech models given silence can invent a whole sentence. */
  const stop = useCallback(async (): Promise<Blob | null> => {
    const mr = rec.current;
    if (!mr) return null;
    rec.current = null;
    stopLevel.current();
    recog.current?.stop();
    recog.current = null;
    setRecording(false);
    await new Promise<void>((resolve) => {
      mr.onstop = () => resolve();
      mr.stop();
    });
    mr.stream.getTracks().forEach((t) => t.stop());
    const blob = new Blob(chunks.current, { type: mr.mimeType });
    if (blob.size < 1000 || loudest.current < 8) return null;
    return toWav(blob);
  }, []);

  const cancel = useCallback(() => {
    const mr = rec.current;
    rec.current = null;
    stopLevel.current();
    recog.current?.stop();
    recog.current = null;
    setLive("");
    setRecording(false);
    if (mr && mr.state !== "inactive") mr.stop();
    mr?.stream.getTracks().forEach((t) => t.stop());
  }, []);

  useEffect(() => cancel, [cancel]);

  return { recording, level, live, start, stop, cancel };
}

/** Speech to text for short inputs (the custom case box): the browser's own recognition, live. */
export function useDictation() {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const live = useRef<{ stop: () => void } | null>(null);
  // Known only in the browser, so it's set after the page loads (the server render has no mic button).
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    setSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);
  const stop = useCallback(() => {
    live.current?.stop();
    live.current = null;
    setListening(false);
  }, []);
  const start = useCallback(() => {
    setHeard("");
    live.current = startLive(setHeard);
    setListening(!!live.current);
  }, []);
  useEffect(() => stop, [stop]);
  return { listening, heard, start, stop, supported };
}

/** Live captions from the browser (Chrome, Edge, Safari). Chrome ends a session after a pause, so it restarts until stopped. */
function startLive(onText: (t: string) => void): { stop: () => void } | null {
  const w = window as unknown as Record<string, unknown>;
  const SR = (w.SpeechRecognition || w.webkitSpeechRecognition) as (new () => any) | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!SR) return null;
  let done = false;
  let before = ""; // text from earlier sessions after a restart
  let r: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const run = () => {
    r = new SR();
    r.lang = "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      let now = "";
      for (const res of e.results) now += res[0].transcript;
      onText(`${before} ${now}`.trim());
      if (e.results[e.results.length - 1]?.isFinal) r.lastFinal = now;
    };
    r.onend = () => {
      if (done) return;
      before = `${before} ${r.lastFinal ?? ""}`.trim();
      try {
        run();
      } catch {}
    };
    r.onerror = () => {};
    r.start();
  };
  try {
    run();
  } catch {
    return null;
  }
  return {
    stop: () => {
      done = true;
      try {
        r.stop();
      } catch {}
    },
  };
}

async function toWav(blob: Blob): Promise<Blob> {
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  ctx.close();
  const rate = 16000;
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const pcm = (await off.startRendering()).getChannelData(0);

  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  out.setUint32(4, 36 + pcm.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); // PCM
  out.setUint16(22, 1, true); // mono
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  str(36, "data");
  out.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
  return new Blob([out], { type: "audio/wav" });
}

/** The interviewer's voice: ElevenLabs through /api/speak when configured, else the browser's own voice. */
export function useVoice() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const stop = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    async (text: string) => {
      stop();
      setSpeaking(true);
      // Streamed: playback starts as the first audio arrives. If the server has no voice (204) or it fails, the
      // browser's own voice reads it instead.
      const ok = await new Promise<boolean>((resolve) => {
        const a = new Audio(`/api/speak?text=${encodeURIComponent(text.slice(0, 1200))}`);
        audio.current = a;
        a.onended = () => setSpeaking(false);
        a.onerror = () => resolve(false);
        a.play().then(() => resolve(true), () => resolve(false));
      });
      if (ok) return;
      if (audio.current === null) return; // stopped meanwhile
      if (typeof speechSynthesis === "undefined") return setSpeaking(false);
      const u = new SpeechSynthesisUtterance(text);
      const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
      // A female voice, natural ones first (Samantha is the macOS default female voice).
      u.voice =
        voices.find((v) => /(samantha|ava|allison|zoe|google us english|female).*(premium|enhanced|natural)?/i.test(v.name) && /premium|enhanced|natural/i.test(v.name)) ??
        voices.find((v) => /samantha|ava|allison|zoe|victoria|karen|google us english|female/i.test(v.name)) ??
        voices[0] ??
        null;
      u.rate = 1.12;
      u.onend = u.onerror = () => setSpeaking(false);
      speechSynthesis.speak(u);
    },
    [stop],
  );

  useEffect(() => stop, [stop]);
  return { speak, stop, speaking };
}
