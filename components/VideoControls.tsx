import React, { useEffect, useRef, useState } from 'react';
import { Maximize, Pause, PictureInPicture2, Play, Volume2, VolumeX } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import { clampVideoTime, localVideoTransport, useVideoScrub, videoDuration, type VideoTransport } from '../hooks/useVideoScrub';

const mediaEvents = ['loadedmetadata', 'durationchange', 'timeupdate', 'seeking', 'seeked', 'emptied',
  'play', 'pause', 'ended', 'ratechange', 'volumechange'] as const;

export function useVideoState(video: HTMLVideoElement | null) {
  const [, render] = useState(0);
  useEffect(() => {
    if (!video) return;
    const update = () => render(revision => revision + 1);
    for (const event of mediaEvents) video.addEventListener(event, update);
    return () => { for (const event of mediaEvents) video.removeEventListener(event, update); };
  }, [video]);
  return { time: video?.currentTime ?? 0, duration: videoDuration(video), rate: video?.playbackRate ?? 1,
    playing: Boolean(video && !video.paused && !video.ended), volume: video?.volume ?? 1, muted: video?.muted ?? false };
}

export function formatVideoTime(time: number, language: string) {
  const centiseconds = Math.floor(Math.max(0, time) * 100 + 1e-7);
  const minutes = Math.floor(centiseconds / 6000);
  const seconds = new Intl.NumberFormat(language, { minimumIntegerDigits: 2, minimumFractionDigits: 2,
    maximumFractionDigits: 2, useGrouping: false }).format((centiseconds % 6000) / 100);
  return `${minutes}:${seconds}`;
}

export function videoSeekFromKey(event: React.KeyboardEvent, time: number, duration: number) {
  if (event.altKey || event.metaKey || event.ctrlKey) return null;
  switch (event.key) {
    case 'Home': return 0;
    case 'End': return duration;
    case 'ArrowLeft':
    case 'ArrowDown': return time - (event.shiftKey ? 1 : 0.1);
    case 'ArrowRight':
    case 'ArrowUp': return time + (event.shiftKey ? 1 : 0.1);
    default: return null;
  }
}

export function VideoTimeline({ video, transport, label }: {
  video: HTMLVideoElement | null;
  transport?: VideoTransport;
  label?: string;
}) {
  const { t, language } = useTranslation();
  const state = useVideoState(video);
  const controls = transport ?? (video && localVideoTransport(video));
  const { begin, seek, finish, previewTime } = useVideoScrub(controls);
  const pointer = useRef<number | null>(null);
  const finishRef = useRef(finish);
  finishRef.current = finish;

  useEffect(() => {
    const end = (event: PointerEvent) => {
      if (pointer.current !== event.pointerId) return;
      pointer.current = null;
      finishRef.current();
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, []);

  const duration = Math.min(state.duration, controls?.getDuration() ?? 0);
  const time = clampVideoTime(previewTime ?? state.time, duration);

  return <div className="flex w-full min-w-0 items-center gap-2 text-xs tabular-nums text-gray-300">
    <span className="shrink-0">{formatVideoTime(time, language)}</span>
    <input
      type="range"
      aria-label={label ? t('imageViewer.media.seekNamedVideo', { name: label }) : t('imageViewer.media.seekVideo')}
      aria-valuetext={formatVideoTime(time, language)}
      min={0}
      max={duration}
      step="any"
      disabled={!duration}
      value={time}
      className="h-4 min-w-0 flex-1 cursor-pointer accent-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default"
      onPointerDown={event => {
        if (event.button !== 0 || pointer.current !== null) return;
        pointer.current = event.pointerId;
        begin();
      }}
      onChange={event => seek(event.currentTarget.valueAsNumber)}
      onKeyDown={event => {
        const target = videoSeekFromKey(event, previewTime ?? video?.currentTime ?? time, duration);
        if (target === null) return;
        event.preventDefault();
        event.stopPropagation();
        seek(clampVideoTime(target, duration));
      }}
    />
    <span className="shrink-0">{formatVideoTime(duration, language)}</span>
  </div>;
}

export function VideoSpeed({ rate, onChange, label }: { rate: number; onChange: (rate: number) => void; label?: string }) {
  const { t, language } = useTranslation();
  return <select aria-label={label ? t('imageViewer.media.namedVideoSpeed', { name: label }) : t('imageViewer.media.videoSpeed')}
    className="rounded border border-gray-600 bg-gray-900 px-1.5 py-0.5 text-xs text-gray-200 focus-visible:ring-2 focus-visible:ring-blue-500"
    value={rate} onChange={event => onChange(Number(event.currentTarget.value))}>
    {[0.5, 1, 1.5].map(speed => <option key={speed} value={speed}>{new Intl.NumberFormat(language).format(speed)}×</option>)}
  </select>;
}

const controlClass = 'rounded p-1 text-gray-200 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500';

export function InlineVideoPlayer({ videoProps, onElement, transport, label, onSelect, selected, groupPlaying }: {
  videoProps: React.ComponentPropsWithoutRef<'video'>;
  onElement?: (video: HTMLVideoElement | null) => void;
  transport?: VideoTransport;
  label: string;
  onSelect?: () => void;
  selected?: boolean;
  groupPlaying?: boolean;
}) {
  const { t } = useTranslation();
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const register = React.useCallback((element: HTMLVideoElement | null) => {
    setVideo(element);
    onElement?.(element);
  }, [onElement]);
  const state = useVideoState(video);
  const controls = transport ?? (video && localVideoTransport(video));
  const playing = groupPlaying ?? state.playing;
  const togglePlay = () => playing ? controls?.pause() : controls?.play();
  const playLabel = t(playing ? 'imageViewer.media.pauseVideo' : 'imageViewer.media.playVideo');
  const silent = state.muted || state.volume === 0;

  return <div ref={root} className={`flex min-h-0 w-full flex-1 flex-col items-center justify-center bg-black ${selected ? 'ring-1 ring-inset ring-blue-500/70' : ''}`}
    onPointerDown={onSelect} onFocus={onSelect} onKeyDown={event => { if (event.key === ' ') event.stopPropagation(); }}>
    <video {...videoProps} ref={register} aria-label={label} playsInline preload="metadata"
      onClick={togglePlay} tabIndex={0} onKeyDown={event => {
        if (event.key !== ' ') return;
        event.preventDefault();
        togglePlay();
      }} />
    <div className="w-full shrink-0 bg-gray-950 px-2 pb-1">
      <VideoTimeline video={video} transport={transport} label={label} />
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <button type="button" className={controlClass} onClick={togglePlay} aria-label={playLabel} title={playLabel}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button type="button" className={controlClass} aria-label={t(silent ? 'imageViewer.media.unmute' : 'imageViewer.media.mute')}
          onClick={() => {
            if (!video) return;
            if (state.volume === 0) video.volume = 1;
            video.muted = !silent;
          }}>{silent ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
        <input type="range" min={0} max={1} step={0.05} value={silent ? 0 : state.volume}
          aria-label={t('imageViewer.media.volume')} className="h-4 w-12 accent-blue-500"
          onChange={event => {
            if (!video) return;
            video.volume = event.currentTarget.valueAsNumber;
            if (video.volume > 0) video.muted = false;
          }} />
        <VideoSpeed rate={state.rate} onChange={rate => controls?.setRate(rate)} label={label} />
        <div className="ml-auto flex items-center">
          {document.pictureInPictureEnabled && <button type="button" className={controlClass}
            aria-label={t('imageViewer.media.videoPictureInPicture')} onClick={() => {
              const result = document.pictureInPictureElement === video ? document.exitPictureInPicture() : video?.requestPictureInPicture();
              void result?.catch(() => {});
            }}><PictureInPicture2 size={16} /></button>}
          {document.fullscreenEnabled && <button type="button" className={controlClass}
            aria-label={t('imageViewer.media.videoFullscreen')} onClick={() => {
              const result = document.fullscreenElement === root.current ? document.exitFullscreen() : root.current?.requestFullscreen();
              void result?.catch(() => {});
            }}><Maximize size={16} /></button>}
        </div>
      </div>
    </div>
  </div>;
}
