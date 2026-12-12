import { useEffect, useRef, useState } from 'react';

export interface VideoTransport {
  getTime: () => number;
  getDuration: () => number;
  isPlaying: () => boolean;
  seek: (time: number) => void;
  play: () => void;
  pause: () => void;
  setRate: (rate: number) => void;
}

export function videoDuration(video: HTMLVideoElement | null) {
  return video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
}

export function clampVideoTime(time: number, duration: number) {
  return Math.max(0, Math.min(duration, time));
}

export function seekVideo(video: HTMLVideoElement, time: number) {
  const duration = videoDuration(video);
  if (!duration || !Number.isFinite(time)) return;
  const target = clampVideoTime(time, duration);
  if (video.currentTime !== target) video.currentTime = target;
}

export function localVideoTransport(video: HTMLVideoElement): VideoTransport {
  return {
    getTime: () => video.currentTime,
    getDuration: () => videoDuration(video),
    isPlaying: () => !video.paused && !video.ended,
    seek: time => seekVideo(video, time),
    play: () => { void video.play().catch(() => {}); },
    pause: () => video.pause(),
    setRate: rate => { video.playbackRate = rate; },
  };
}

export function useVideoScrub(transport: VideoTransport | null) {
  const drag = useRef<{ transport: VideoTransport; resume: boolean; time: number; frame: number | null } | null>(null);
  const [previewTime, setPreviewTime] = useState<number | null>(null);

  useEffect(() => () => {
    if (drag.current?.frame != null) cancelAnimationFrame(drag.current.frame);
    drag.current = null;
  }, []);

  function begin() {
    if (drag.current || !transport?.getDuration()) return;
    const resume = transport.isPlaying();
    drag.current = { transport, resume, time: transport.getTime(), frame: null };
    if (resume) transport.pause();
  }

  function seek(time: number) {
    const pending = drag.current;
    if (!pending) {
      transport?.seek(time);
      return;
    }
    pending.time = clampVideoTime(time, pending.transport.getDuration());
    setPreviewTime(pending.time);
    if (pending.frame === null) pending.frame = requestAnimationFrame(() => {
      pending.frame = null;
      pending.transport.seek(pending.time);
    });
  }

  function finish() {
    const pending = drag.current;
    if (!pending) return;
    drag.current = null;
    if (pending.frame !== null) cancelAnimationFrame(pending.frame);
    pending.transport.seek(pending.time);
    setPreviewTime(null);
    if (pending.resume) pending.transport.play();
  }

  return { begin, seek, finish, previewTime };
}
