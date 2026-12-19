import { useEffect, useRef, useState } from "preact/hooks";
import type { Card, Family } from "../lib/types";
import type { Status } from "../lib/api";
import { avatarVideo, FriendlyError } from "../lib/api";
import { getRecording } from "../lib/store";
import { captionTrack } from "../lib/recorder";

export function familyTitle(family: Family) {
  return `the ${family.surname} family`;
}

export function ModeBadge({ status }: { status: Status | null }) {
  if (!status) return null;
  const live = status.adapter === "live";
  return (
    <p class={`mode ${live ? "live" : ""}`} data-testid="mode">
      <span class="dot" aria-hidden="true" />
      {live ? `Iris is connected (${status.recognitionModel})` : "Demo mode: Iris isn't connected, so practice answers are canned"}
    </p>
  );
}

/** The picture on a card in the book. Never pretends a placeholder is a real recording. */
export function CardArt({ card, family, poster }: { card: Card; family: Family | null; poster?: string }) {
  if (card.source === "recording" && card.placeholder) {
    const who = card.signedBy?.name ?? family?.signer.name ?? "your child";
    return (
      <div class="art" style={{ background: card.tint }}>
        <span class="tag">placeholder</span>
        <span class="hand-note">{who}'s own recording goes here</span>
      </div>
    );
  }
  if (card.source === "recording") {
    return (
      <div class="art" style={{ background: card.tint, padding: 0 }}>
        {poster ? <img src={poster} alt="" /> : <span class="hand-note">recorded sign</span>}
        <span class="play" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div class="art" style={{ background: card.tint }}>
      <span class="tag">avatar · practice aid</span>
      <span class="hand-note" aria-hidden="true">{card.word}</span>
      <span class="play" aria-hidden="true" />
    </div>
  );
}

/** Plays a card's reference sign: the family's recording, or the avatar. */
export function SignVideo({ card, family, autoPlay = false }: { card: Card; family: Family | null; autoPlay?: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "placeholder" | "demo" | "error">("loading");
  const [reason, setReason] = useState("");
  const [slow, setSlow] = useState(false);
  const videoEl = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (videoEl.current) videoEl.current.playbackRate = slow ? 0.5 : 1;
  }, [slow, src]);
  const [message, setMessage] = useState("");
  const tracks = useRef<string | null>(null);

  const signer = card.signedBy?.name ?? family?.signer.name ?? "your child";
  const caption = card.source === "avatar" ? `${card.word} · Sign-Speak avatar` : `${card.word} · signed by ${signer}`;

  useEffect(() => {
    const ctrl = new AbortController();
    let url: string | null = null;
    tracks.current = captionTrack(caption);
    (async () => {
      if (card.source === "recording") {
        if (card.placeholder || !card.recordingId) return setState("placeholder");
        const rec = await getRecording(card.recordingId);
        if (!rec) return setState("placeholder");
        url = URL.createObjectURL(rec.blob);
        setSrc(url);
        setState("ready");
        return;
      }
      try {
        const v = await avatarVideo(card.word, ctrl.signal);
        if (v.kind === "video") {
          url = v.url;
          setSrc(v.url);
          setState("ready");
        } else {
          setReason(v.reason);
          setState("demo");
        }
      } catch (err) {
        if ((err as DOMException)?.name === "AbortError") return;
        setMessage(err instanceof FriendlyError ? err.message : "The avatar video didn't load.");
        setState("error");
      }
    })();
    return () => {
      ctrl.abort();
      if (url) URL.revokeObjectURL(url);
      if (tracks.current) URL.revokeObjectURL(tracks.current);
    };
  }, [card.id, card.recordingId, card.placeholder]);

  const label = card.source === "avatar" ? "Sign-Speak avatar · a practice aid" : `Signed by ${signer}`;

  return (
    <div class="frame" style={{ background: card.tint }}>
      {state === "ready" && src && (
        <>
          <span class="label">{label}</span>
          <button type="button" class="slow" aria-pressed={slow} onClick={() => {
              const next = !slow;
              setSlow(next);
              if (videoEl.current) videoEl.current.playbackRate = next ? 0.5 : 1;
            }}>
            {slow ? "Normal speed" : "Slow"}
          </button>
          <video
            ref={videoEl}
            onLoadedMetadata={(e) => (e.currentTarget.playbackRate = slow ? 0.5 : 1)}
            src={src}
            controls
            playsInline
            muted
            loop
            autoPlay={autoPlay && !matchMedia("(prefers-reduced-motion: reduce)").matches}
            aria-label={`${card.word}, ${card.source === "avatar" ? "signed by the Sign-Speak avatar" : `signed by ${signer}`}`}
          >
            {tracks.current && <track kind="captions" srclang="en" label="English" src={tracks.current} default />}
          </video>
        </>
      )}
      {state === "loading" && (
        <div class="placeholder-art" role="status">
          <p class="note-hand">{card.source === "avatar" ? "Getting the avatar ready…" : "Opening the recording…"}</p>
        </div>
      )}
      {state === "placeholder" && (
        <div class="placeholder-art">
          <div>
            <p class="note-hand">{signer}'s own recording goes here.</p>
            <p class="small">Placeholder. This sample has no real signing in it yet; a real family records it themselves.</p>
          </div>
        </div>
      )}
      {state === "demo" && (
        <div class="placeholder-art">
          <div>
            <p class="note-hand">The Sign-Speak avatar signs "{card.word}" here.</p>
            <p class="small">
              {reason === "no_credits"
                ? "Placeholder. The avatar is out of credits right now; this word plays once credits are topped up."
                : "Placeholder. Avatar videos play once the Sign-Speak API key is connected."}
            </p>
          </div>
        </div>
      )}
      {state === "error" && (
        <div class="placeholder-art" role="alert">
          <p class="note-hand">{message}</p>
        </div>
      )}
    </div>
  );
}

export function usePoster(card: Card): string | undefined {
  const [poster, setPoster] = useState<string>();
  useEffect(() => {
    if (card.recordingId && !card.placeholder) getRecording(card.recordingId).then((r) => setPoster(r?.poster));
  }, [card.recordingId, card.placeholder]);
  return poster;
}
