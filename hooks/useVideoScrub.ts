import { useCallback, useEffect, useRef, useState } from 'react';
import type { VideoInfo } from '../types';
import { isTypingElement } from '../utils/hotkeyUtils';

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

export function stepVideoFrameFromKey(
  event: KeyboardEvent,
  video: HTMLVideoElement | null | undefined,
  info?: VideoInfo | null,
  transport?: VideoTransport,
) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
      (event.key !== '<' && event.key !== '>') || !video) return false;
  const target = event.target;
  if (isTypingElement(target) && !(target instanceof HTMLInputElement && target.type === 'range')) return false;

  const controls = transport ?? localVideoTransport(video);
  const duration = controls.getDuration();
  if (!duration) return false;

  const rate = Number(info?.frame_rate);
  const measuredRate = Number(info?.frame_count) / (info?.duration_seconds || video.duration);
  const fps = Number.isFinite(rate) && rate > 0 ? rate
    : Number.isFinite(measuredRate) && measuredRate > 0 ? measuredRate : 30;
  event.preventDefault();
  event.stopPropagation();
  if (controls.isPlaying()) controls.pause();

  const lastFrame = Math.max(0, Math.ceil(duration * fps - 1e-6) - 1);
  const currentFrame = Math.min(lastFrame, Math.floor(controls.getTime() * fps + 1e-6));
  const nextFrame = Math.max(0, Math.min(lastFrame, currentFrame + (event.key === '>' ? 1 : -1)));
  if (nextFrame !== currentFrame) {
    // Aim inside the frame so container timestamp rounding does not show the previous one.
    const start = nextFrame / fps;
    const span = Math.min(1 / fps, duration - start);
    controls.seek(nextFrame === 0 ? 0 : start + span / 2);
  }
  return true;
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

  const finish = useCallback(() => {
    const pending = drag.current;
    if (!pending) return;
    drag.current = null;
    if (pending.frame !== null) cancelAnimationFrame(pending.frame);
    pending.transport.seek(pending.time);
    setPreviewTime(null);
    if (pending.resume) pending.transport.play();
  }, []);

  return { begin, seek, finish, previewTime };
}
