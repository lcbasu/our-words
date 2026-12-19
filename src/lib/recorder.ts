// Camera capture for practice and for recording a family sign. Video only:
// the microphone is never requested.

export function pickMimeType(isSupported: (t: string) => boolean = (t) => MediaRecorder.isTypeSupported(t)): string {
  // MP4 first: Sign-Speak read MP4 and refused WebM (unsupported_media) in a live test on 19 Dec 2026.
  const prefs = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return prefs.find((t) => {
    try {
      return isSupported(t);
    } catch {
      return false;
    }
  }) ?? "";
}

/** Sign-Speak accepts MP4 but refused WebM in a live test, so this decides whether live practice can work. */
export function canRecordMp4(): boolean {
  return typeof MediaRecorder !== "undefined" && pickMimeType().startsWith("video/mp4");
}

export async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("This browser can't use the camera. Try Safari or Chrome on your phone.");
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch (err) {
    const name = (err as DOMException)?.name;
    if (name === "NotAllowedError") throw new Error("Camera access is off. Allow the camera for this site, then try again.");
    if (name === "NotFoundError") throw new Error("No camera found on this device.");
    throw new Error("The camera didn't start. Close other apps using it and try again.");
  }
}

export function stopCamera(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((t) => t.stop());
}

/** Records `ms` of video from the stream. */
export function recordClip(stream: MediaStream, ms: number, signal?: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 2_000_000 } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onerror = () => reject(new Error("Recording stopped unexpectedly. Try again."));
    recorder.onstop = () => {
      const type = (recorder.mimeType || mimeType || "video/webm").split(";")[0];
      resolve(new Blob(chunks, { type }));
    };
    const timer = setTimeout(() => recorder.state !== "inactive" && recorder.stop(), ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      if (recorder.state !== "inactive") recorder.stop();
      reject(new DOMException("aborted", "AbortError"));
    });
    recorder.start(250);
  });
}

/** Grabs one frame of a playing <video> as a small JPEG data URL. */
export function posterFrom(video: HTMLVideoElement): string | undefined {
  if (!video.videoWidth) return undefined;
  const canvas = document.createElement("canvas");
  const w = 320;
  canvas.width = w;
  canvas.height = Math.round((video.videoHeight / video.videoWidth) * w);
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

/** A caption track for a sign video: the word, and who signed it. */
export function captionTrack(text: string): string {
  const safe = text.replace(/-->/g, "→").replace(/\n/g, " ");
  return URL.createObjectURL(new Blob([`WEBVTT\n\n00:00:00.000 --> 00:01:00.000\n${safe}\n`], { type: "text/vtt" }));
}
