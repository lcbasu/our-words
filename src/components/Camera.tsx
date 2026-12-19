import { useEffect, useRef, useState } from "preact/hooks";
import { openCamera, posterFrom, recordClip, stopCamera } from "../lib/recorder";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Take {
  blob: Blob;
  poster?: string;
}

/**
 * Camera with a countdown and a fixed-length take. Used for practice (3 s)
 * and for recording a family's sign (4 s). Video only, no microphone.
 */
export function useCamera() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);

  async function start() {
    setError("");
    try {
      if (!stream.current) stream.current = await openCamera();
      if (video.current) {
        video.current.srcObject = stream.current;
        await video.current.play().catch(() => undefined);
      }
      setLive(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function stop() {
    stopCamera(stream.current);
    stream.current = null;
    setLive(false);
  }

  useEffect(() => stop, []);

  return { video, stream, error, live, start, stop, setError };
}

export function CameraFrame({
  cam,
  label,
  phase,
  count,
  seconds,
}: {
  cam: ReturnType<typeof useCamera>;
  label: string;
  phase: "idle" | "countdown" | "recording";
  count: number;
  seconds: number;
}) {
  return (
    <div class="frame">
      <span class="label">{label}</span>
      <video ref={cam.video} class="mirror" autoPlay playsInline muted aria-label="Your camera, mirrored" />
      {phase === "countdown" && (
        <div class="count" aria-hidden="true">
          {count}
        </div>
      )}
      {phase === "recording" && (
        <div class="rec" aria-hidden="true">
          <i style={{ animationDuration: `${seconds}s` }} />
        </div>
      )}
      {cam.error && (
        <div class="placeholder-art" role="alert" style={{ background: "var(--paper-deep)" }}>
          <p class="note-hand">{cam.error}</p>
        </div>
      )}
    </div>
  );
}

/** Runs countdown then a take. Announces each step for screen readers through `announce`. */
export async function countdownAndRecord(
  cam: ReturnType<typeof useCamera>,
  seconds: number,
  setPhase: (p: "idle" | "countdown" | "recording") => void,
  setCount: (n: number) => void,
  announce: (s: string) => void,
): Promise<Take> {
  if (!cam.stream.current) throw new Error("The camera isn't on yet.");
  setPhase("countdown");
  for (let n = 3; n > 0; n--) {
    setCount(n);
    announce(String(n));
    await wait(800);
  }
  setPhase("recording");
  announce(`Sign now. Recording for ${seconds} seconds.`);
  const poster = new Promise<string | undefined>((resolve) =>
    setTimeout(() => resolve(cam.video.current ? posterFrom(cam.video.current) : undefined), Math.min(1500, seconds * 500)),
  );
  const blob = await recordClip(cam.stream.current, seconds * 1000);
  setPhase("idle");
  announce("Done recording.");
  return { blob, poster: await poster };
}
