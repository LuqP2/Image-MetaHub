import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import { clampVideoTime, localVideoTransport, useVideoScrub, type VideoTransport } from '../hooks/useVideoScrub';
import { formatVideoTime, useVideoState, videoSeekFromKey } from './VideoControls';

const SECONDS_PER_TURN = 4;
const FULL_TURN = Math.PI * 2;
const buttonClass = 'rounded-md border border-gray-700 bg-gray-800 p-2 text-gray-200 hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50';

function pointerAngle(event: React.PointerEvent<HTMLDivElement>) {
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  return Math.atan2(event.clientY - top - height / 2, event.clientX - left - width / 2);
}

export function VideoScrubWheel({ video, transport, targetLabel, playDisabled = false }: {
  video: HTMLVideoElement;
  transport?: VideoTransport;
  targetLabel: string;
  playDisabled?: boolean;
}) {
  const { t, language } = useTranslation();
  const state = useVideoState(video);
  const controls = transport ?? localVideoTransport(video);
  const { begin, seek, finish, previewTime } = useVideoScrub(controls);
  const gesture = useRef<{ id: number; lastAngle: number; position: number } | null>(null);
  const duration = controls.getDuration();
  const time = clampVideoTime(previewTime ?? (transport ? controls.getTime() : state.time), duration);
  const playing = controls.isPlaying();
  const playLabel = t(playing ? 'imageViewer.media.pauseVideo' : 'imageViewer.media.playVideo');

  function move(event: React.PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    const next = pointerAngle(event);
    const delta = (next - drag.lastAngle + Math.PI * 3) % FULL_TURN - Math.PI;
    drag.lastAngle = next;
    drag.position = clampVideoTime(drag.position + delta / FULL_TURN * SECONDS_PER_TURN, duration);
    seek(drag.position);
  }

  function end(event: React.PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    finish();
  }

  return <section id="comparison-scrub-controls" aria-label={t('comparison.scrubWheel')}
    className="flex shrink-0 flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-gray-700 bg-gray-900 px-4 py-2 sm:gap-x-9"
    onKeyDown={event => { if (event.key === ' ') event.stopPropagation(); }}>
    <div className="flex items-center gap-3 sm:gap-5">
      <button type="button" className={buttonClass} aria-label={t('comparison.scrubBackward')} disabled={!duration}
        onClick={() => seek(clampVideoTime(controls.getTime() - 0.1, duration))}><ChevronLeft size={18} /></button>
      <div className="relative flex h-24 w-24 shrink-0 items-center justify-center sm:h-28 sm:w-28">
        <div role="slider" tabIndex={duration ? 0 : -1} aria-label={t('comparison.scrubPosition')}
          aria-valuemin={0} aria-valuemax={duration} aria-valuenow={Number(time.toFixed(3))}
          aria-valuetext={formatVideoTime(time, language)} aria-disabled={!duration}
          className="absolute inset-0 touch-none rounded-full border-2 border-gray-500 bg-gray-800 shadow-inner focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          onPointerDown={event => {
            if (!duration || gesture.current || event.button !== 0) return;
            gesture.current = { id: event.pointerId, lastAngle: pointerAngle(event), position: controls.getTime() };
            event.currentTarget.setPointerCapture?.(event.pointerId);
            begin();
          }}
          onPointerMove={move} onPointerUp={event => { move(event); end(event); }}
          onPointerCancel={end} onLostPointerCapture={end}
          onKeyDown={event => {
            const position = videoSeekFromKey(event, controls.getTime(), duration);
            if (position === null) return;
            event.preventDefault();
            event.stopPropagation();
            seek(clampVideoTime(position, duration));
          }}>
          <div aria-hidden="true" className="pointer-events-none absolute inset-[9%] rounded-full"
            style={{ backgroundImage: 'repeating-conic-gradient(from 0deg, #6b7280 0deg 1deg, transparent 1deg 10deg)' }} />
          <div aria-hidden="true" className="pointer-events-none absolute inset-[19%] rounded-full bg-gray-800 shadow-inner" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-1"
            style={{ transform: `rotate(${time / SECONDS_PER_TURN * 360}deg)` }}>
            <div className="mx-auto h-3 w-0.5 rounded bg-blue-400" />
          </div>
        </div>
        <button type="button" aria-label={playLabel} title={playLabel} disabled={playDisabled}
          className="relative rounded-full border border-black/70 bg-gray-900 p-3 text-gray-100 hover:bg-gray-800 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50"
          onClick={() => playing ? controls.pause() : controls.play()}>
          {playing ? <Pause size={20} /> : <Play size={20} />}
        </button>
      </div>
      <button type="button" className={buttonClass} aria-label={t('comparison.scrubForward')} disabled={!duration}
        onClick={() => seek(clampVideoTime(controls.getTime() + 0.1, duration))}><ChevronRight size={18} /></button>
    </div>
    <div className="min-w-0 text-gray-400 sm:w-52">
      <div className="truncate text-xs" title={targetLabel}>{targetLabel}</div>
      <div className="whitespace-nowrap font-mono text-lg tabular-nums text-gray-100">
        {formatVideoTime(time, language)} <span className="text-sm text-gray-400">/ {formatVideoTime(duration, language)}</span>
      </div>
    </div>
  </section>;
}
