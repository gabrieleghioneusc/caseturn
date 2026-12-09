"use client";

import { ArrowUp, Check, Lightbulb, Mic, Square, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PublicSession } from "@/lib/store";
import { Header, Label } from "./brand";
import { DebriefView } from "./debrief";
import { ExhibitTable } from "./exhibit";
import { remember } from "./past-cases";
import { useRecorder, useVoice } from "./voice";

type Phase = "idle" | "recording" | "transcribing" | "sending" | "ending";

export function Interview({ initial }: { initial: PublicSession }) {
  const [s, setS] = useState(initial);
  const [draft, setDraft] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  /** The answer just sent, shown at once while the interviewer replies. */
  const [pending, setPending] = useState("");
  const [hintsOpen, setHintsOpen] = useState(false);
  const rec = useRecorder();
  const voice = useVoice();
  const box = useRef<HTMLTextAreaElement>(null);
  // What the box shows: the draft, plus the live captions while recording.
  const shown = phase === "recording" || phase === "transcribing" ? [draft.trim(), rec.live].filter(Boolean).join(" ") : draft;
  // Grow with the text (up to about 8 lines, then scroll), and keep the newest words in view while speaking.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 220)}px`;
    el.scrollTop = el.scrollHeight;
  }, [shown]);
  const log = useRef<HTMLDivElement>(null);

  // Speak interviewer lines that arrive while the page is open (not ones already there on load).
  const spoken = useRef(initial.turns.filter((t) => t.role === "interviewer").length);
  useEffect(() => {
    const said = s.turns.filter((t) => t.role === "interviewer");
    if (said.length > spoken.current) {
      spoken.current = said.length;
      if (voiceOn && !s.ended) voice.speak(said[said.length - 1].text);
    }
  }, [s.turns, s.ended, voiceOn, voice]);

  useEffect(() => remember(initial.id), [initial.id]);

  useEffect(() => {
    try {
      setVoiceOn(localStorage.getItem("caseturn.voice") !== "off");
    } catch {}
  }, []);
  const toggleVoice = () => {
    const on = !voiceOn;
    setVoiceOn(on);
    if (!on) voice.stop();
    try {
      localStorage.setItem("caseturn.voice", on ? "on" : "off");
    } catch {}
  };

  // Poll while the case is being built.
  const building = !["ready", "failed"].includes(s.stage);
  useEffect(() => {
    if (!building) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/sessions/${s.id}`);
      if (r.ok) setS(await r.json());
    }, 1200);
    return () => clearInterval(t);
  }, [building, s.id]);

  useLayoutEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [s.turns.length, phase, pending]);

  // A newly revealed exhibit scrolls into view on the left and flashes once.
  const [fresh, setFresh] = useState("");
  const seen = useRef(new Set(initial.case?.exhibits.map((e) => e.id) ?? []));
  useEffect(() => {
    const ids = s.case?.exhibits.map((e) => e.id) ?? [];
    const added = ids.find((id) => !seen.current.has(id));
    ids.forEach((id) => seen.current.add(id));
    if (!added || s.ended) return;
    setFresh(added);
    document.getElementById(`ex-${added}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const t = setTimeout(() => setFresh(""), 1600);
    return () => clearTimeout(t);
  }, [s.case?.exhibits, s.ended]);

  // The Hint button opens the hints so far (getting the first one if none yet); "Another hint" gets the next.
  function toggleHints() {
    if (hintsOpen) return setHintsOpen(false);
    setHintsOpen(true);
    if (!s.case?.hints.length) nextHint();
  }
  async function nextHint() {
    if (!s.case || s.ended) return;
    const r = await fetch(`/api/sessions/${s.id}/hint`, { method: "POST" });
    const j = await r.json().catch(() => ({}));
    if (j.session) setS(j.session);
  }

  const end = useCallback(async () => {
    voice.stop();
    rec.cancel();
    setPhase("ending");
    setError("");
    const r = await fetch(`/api/sessions/${s.id}/end`, { method: "POST" });
    const j = await r.json().catch(() => ({}));
    if (j.session) setS(j.session);
    if (!r.ok) setError(j.error || "The debrief failed. Try again.");
    setPhase("idle");
  }, [s.id, voice, rec]);

  async function send(override?: string) {
    const text = (override ?? draft).trim();
    if (!text || (override === undefined && phase !== "idle")) return;
    setPhase("sending");
    setError("");
    setPending(text);
    setDraft("");
    const r = await fetch(`/api/sessions/${s.id}/turn`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setPending("");
    if (!r?.ok) {
      // Put the answer back in the box so nothing is lost; the session itself is unchanged.
      setDraft(text);
      setError(j.error || "Something went wrong. Try again.");
      setPhase("idle");
      return;
    }
    setS(j.session);
    setPhase("idle");
    if (j.ended) return end();
    // Back to the box, so the next answer can be typed straight away (and a space types a space, not the mic).
    requestAnimationFrame(() => box.current?.focus());
  }

  async function mic() {
    setError("");
    if (rec.recording) {
      // Stopping the mic puts the answer in the box at once (the live captions), to edit or send. Only when the browser
      // has no speech recognition (or it heard nothing) does the recording go to the server's speech-to-text model.
      const heard = rec.live.trim();
      let text = heard;
      if (heard) rec.cancel();
      else {
        setPhase("transcribing");
        const wav = await rec.stop().catch(() => null);
        if (wav) {
          const r = await fetch(`/api/sessions/${s.id}/transcribe`, { method: "POST", headers: { "content-type": "audio/wav" }, body: wav }).catch(() => null);
          const j = r ? await r.json().catch(() => ({})) : {};
          text = (r?.ok && j.text) || "";
        }
      }
      setPhase("idle");
      if (!text) return setError("Didn't catch any speech. Try again or type your answer.");
      setDraft((d) => (d.trim() ? `${d.trim()} ${text}` : text));
      requestAnimationFrame(() => {
        const el = box.current;
        if (el) (el.focus(), el.setSelectionRange(el.value.length, el.value.length));
      });
      return;
    }
    voice.stop();
    try {
      await rec.start();
      setPhase("recording");
    } catch {
      setError("Microphone blocked. Allow it in the browser, or type your answer.");
    }
  }

  // Space toggles recording when you're not typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName);
      if (e.code === "Space" && !typing && s.stage === "ready" && !s.ended && (phase === "idle" || phase === "recording")) {
        e.preventDefault();
        mic();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (building || s.stage === "failed") return <Building s={s} />;
  const c = s.case!;

  return (
    <>
      <Header>
        <span className="hidden h-4 w-px bg-line-strong sm:block" />
        <span className="hidden min-w-0 truncate text-muted sm:block">{c.title}</span>
        <div className="relative ml-auto flex items-center gap-1">
          {!s.ended && (
            <button onClick={toggleHints} className="flex h-9 items-center gap-1.5 px-3 text-[13px] text-muted hover:bg-panel-2 hover:text-fg">
              <Lightbulb size={15} />
              Hint
            </button>
          )}
          {hintsOpen && <HintsPopover hints={c.hints} canMore={!s.ended} onMore={nextHint} onClose={() => setHintsOpen(false)} />}
          {!s.ended && (
            <button onClick={toggleVoice} className="grid size-9 place-items-center text-muted hover:bg-panel-2 hover:text-fg" aria-label={voiceOn ? "Mute interviewer" : "Unmute interviewer"}>
              {voiceOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>
          )}
          {s.ended ? (
            <Link href={`/s/${s.id}/trace`} className="h-9 px-3 leading-9 text-muted hover:bg-panel-2 hover:text-fg">
              Trace
            </Link>
          ) : (
            <button onClick={end} disabled={phase !== "idle" || s.turns.length < 2} className="h-9 border border-line-strong px-3 text-[13px] hover:border-fg disabled:opacity-40">
              {phase === "ending" ? "Wrapping up…" : "End interview"}
            </button>
          )}
        </div>
      </Header>

      <main className="grid grid-cols-[minmax(0,1fr)] lg:h-[calc(100vh-56px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {/* The case: what the candidate has been given so far. */}
        <section className="space-y-6 border-line px-5 py-7 lg:overflow-y-auto lg:border-r lg:px-8">
          <div>
            <Label>{c.company}</Label>
            <p className="mt-2 text-[15px] leading-relaxed">{c.situation}</p>
            <p className="mt-3 text-[15px] font-medium leading-relaxed">{c.question}</p>
          </div>
          {c.exhibits.map((e) => (
            <div key={e.id} id={`ex-${e.id}`} className={`scroll-mt-6 transition-shadow duration-700 ${fresh === e.id ? "shadow-[0_0_0_2px_var(--fg)]" : ""}`}>
              <ExhibitTable e={e} />
            </div>
          ))}
          {c.realWorld.length > 0 && (
            <div>
              <Label className="mb-2">Real-world context</Label>
              <ul className="space-y-1.5 text-muted">
                {c.realWorld.map((f) => (
                  <li key={f.url + f.fact}>
                    {f.fact}{" "}
                    <a href={f.url} target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-2 hover:decoration-fg">
                      source
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* The conversation, or the debrief once it's over. */}
        <section className="flex min-h-[60vh] flex-col lg:min-h-0">
          {s.ended && s.debrief ? (
            <div className="flex-1 overflow-y-auto px-5 py-7 lg:px-8">
              <DebriefView d={s.debrief} />
              <Transcript turns={s.turns} opening={c.situation} className="mt-12" />
            </div>
          ) : (
            <>
              <div ref={log} className="flex-1 overflow-y-auto px-5 py-7 lg:px-8">
                <Transcript turns={s.turns} opening={c.situation} />
                {pending && (
                  <div className="mt-6 animate-rise">
                    <Label className="mb-1">You</Label>
                    <p className="text-[14px] leading-relaxed text-muted">{pending}</p>
                  </div>
                )}
                {phase === "sending" && <Thinking />}
                {phase === "ending" && <p className="mt-6 animate-breathe font-mono text-[12px] text-faint">Scoring your interview…</p>}
                {s.ended && !s.debrief && phase === "idle" && (
                  <button onClick={end} className="mt-6 h-9 border border-line-strong px-3 text-[13px] hover:border-fg">
                    Retry the debrief
                  </button>
                )}
              </div>

              {!s.ended && (
                <div className="border-t border-line px-5 py-4 lg:px-8">
                  <div className="flex items-end gap-3">
                    <button
                      onClick={mic}
                      disabled={phase !== "idle" && phase !== "recording"}
                      aria-label={rec.recording ? "Stop recording" : "Record your answer"}
                      className={`relative grid size-12 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-40 ${rec.recording ? "bg-pastel-red text-fg" : "bg-accent text-on-accent hover:opacity-85"}`}
                    >
                      {rec.recording && <span className="absolute inset-0 rounded-full border border-pastel-red" style={{ transform: `scale(${1 + rec.level * 0.45})`, transition: "transform 80ms" }} />}
                      {rec.recording ? <Square size={15} fill="currentColor" /> : <Mic size={19} />}
                    </button>
                    <textarea
                      ref={box}
                      value={shown}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), send());
                      }}
                      rows={1}
                      placeholder={phase === "recording" ? "Listening…" : phase === "transcribing" ? "Transcribing…" : "Speak (space) or type your answer"}
                      disabled={phase === "recording" || phase === "transcribing"}
                      className="min-h-12 flex-1 resize-none border border-line-strong bg-transparent px-3 py-[11px] text-[14px] leading-relaxed outline-none placeholder:text-faint focus:border-fg disabled:bg-panel-2"
                    />
                    <button
                      onClick={() => send()}
                      disabled={!draft.trim() || phase !== "idle"}
                      aria-label="Send"
                      className="grid size-12 shrink-0 place-items-center border border-line-strong hover:border-fg disabled:opacity-40"
                    >
                      <ArrowUp size={18} />
                    </button>
                  </div>
                  {rec.recording && <p className="mt-2 font-mono text-[11px] text-faint">Recording · tap the mic or press space to stop, then Enter to send</p>}
                  {error && <p className="mt-2 text-[13px] text-muted">{error}</p>}
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}

function Transcript({ turns, opening, className = "" }: { turns: PublicSession["turns"]; opening: string; className?: string }) {
  return (
    <ol className={`space-y-6 ${className}`}>
      {turns.map((t, i) => (
        <li key={i} className="animate-rise">
          <Label className="mb-1">{t.role === "interviewer" ? "Interviewer" : "You"}</Label>
          {i === 0 && t.role === "interviewer" && t.text.startsWith(opening.slice(0, 40)) ? (
            <p className="text-[14px] text-faint">The case is on the left.</p>
          ) : t.role === "interviewer" ? (
            <p className="font-logo text-[19px] font-light leading-snug tracking-[-0.01em]">{t.text}</p>
          ) : (
            <p className="text-[14px] leading-relaxed text-muted">{t.text}</p>
          )}
          {(t.exhibits?.length || t.hint) && (
            <div className="mt-1.5 flex gap-2 font-mono text-[11px] text-faint">
              {t.exhibits?.map((e) => <span key={e}>→ {e} on the left</span>)}
              {t.hint && <span>→ hint</span>}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

function HintsPopover({ hints, canMore, onMore, onClose }: { hints: { id: string; text: string }[]; canMore: boolean; onMore: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest("button")?.textContent?.includes("Hint")) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => (document.removeEventListener("mousedown", away), document.removeEventListener("keydown", esc));
  }, [onClose]);
  return (
    <div ref={ref} className="absolute right-0 top-11 z-30 w-80 animate-rise border border-line-strong bg-bg p-4 shadow-lg">
      <Label className="mb-2">Hints</Label>
      {hints.length ? (
        <ol className="space-y-2 text-[14px] leading-relaxed">
          {hints.map((h, i) => (
            <li key={h.id} className={i === hints.length - 1 ? "text-fg" : "text-muted"}>
              {h.text}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-[14px] text-muted">No more hints for this case.</p>
      )}
      {canMore && hints.length > 0 && (
        <button onClick={onMore} className="mt-3 font-mono text-[11px] text-faint hover:text-fg">
          Another hint
        </button>
      )}
    </div>
  );
}

function Thinking() {
  return (
    <div className="mt-6 flex gap-1.5">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 animate-breathe rounded-full bg-faint" style={{ animationDelay: `${i * 180}ms` }} />
      ))}
    </div>
  );
}

const STAGES = [
  { key: "research", label: "Researching the industry" },
  { key: "generate", label: "Writing the case" },
  { key: "validate", label: "Checking the numbers" },
  { key: "repair", label: "Fixing what didn't add up" },
];

function Building({ s }: { s: PublicSession }) {
  const at = STAGES.findIndex((x) => x.key === s.stage);
  const shown = STAGES.filter((x) => x.key !== "repair" || s.stage === "repair");
  return (
    <>
      <Header />
      <main className="bg-dots grid min-h-[calc(100vh-56px)] place-items-center px-5">
        <div className="w-full max-w-sm">
          <Label className="mb-4 line-clamp-2">{s.industry}</Label>
          {s.stage === "failed" ? (
            <>
              <p className="font-logo text-[22px] font-light leading-snug">{s.error || "Couldn't build this case."}</p>
              <Link href="/" className="mt-6 inline-flex h-10 items-center bg-accent px-4 text-on-accent hover:opacity-85">
                Try another case
              </Link>
            </>
          ) : (
            <ol className="space-y-3">
              {shown.map((x) => {
                const i = STAGES.indexOf(x);
                const done = i < at;
                const now = i === at;
                return (
                  <li key={x.key} className={`flex items-center gap-3 text-[15px] ${done ? "text-muted" : now ? "text-fg" : "text-faint"}`}>
                    <span className="grid size-4 place-items-center">
                      {done ? <Check size={14} /> : <span className={`size-1.5 rounded-full ${now ? "animate-breathe bg-fg" : "bg-line-strong"}`} />}
                    </span>
                    {x.label}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </main>
    </>
  );
}
