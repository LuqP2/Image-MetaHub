import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import { clampVideoTime, localVideoTransport, useVideoScrub, type VideoTransport } from '../hooks/useVideoScrub';
import { formatVideoTime, useVideoState, videoSeekFromKey } from './VideoControls';

const SECONDS_PER_TURN = 4;
const SECONDS_PER_DRAG_PIXEL = SECONDS_PER_TURN / 200;
const SECONDS_PER_SCROLL_PIXEL = 0.0025;
const FINE_MOVEMENT_SCALE = 0.2;
const buttonClass = 'rounded-md border border-gray-700 bg-gray-800 p-2 text-gray-200 hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50';

export function VideoScrubWheel({ video, transport, targetLabel, playDisabled = false }: {
  video: HTMLVideoElement;
  transport?: VideoTransport;
  targetLabel: string;
  playDisabled?: boolean;
}) {
  const { t, language } = useTranslation();
  const state = useVideoState(video);
  const controls = useMemo(() => transport ?? localVideoTransport(video), [transport, video]);
  const { begin, seek, finish, previewTime } = useVideoScrub(controls);
  const wheelRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    target: HTMLDivElement;
    id: number;
    lastX: number;
    position: number;
    locked: boolean;
  } | null>(null);
  const duration = controls.getDuration();
  const time = clampVideoTime(previewTime ?? (transport ? controls.getTime() : state.time), duration);
  const rotation = `rotate(${time / SECONDS_PER_TURN * 360}deg)`;
  const playing = controls.isPlaying();
  const playLabel = t(playing ? 'imageViewer.media.pauseVideo' : 'imageViewer.media.playVideo');

  const endDrag = useCallback(() => {
    const drag = gesture.current;
    if (!drag) return;
    gesture.current = null;
    if (drag.target.hasPointerCapture?.(drag.id)) drag.target.releasePointerCapture(drag.id);
    if (document.pointerLockElement === drag.target) document.exitPointerLock();
    finish();
  }, [finish]);

  useEffect(() => {
    const wheel = wheelRef.current;
    if (!wheel) return;
    let frame: number | null = null;
    let position = 0;

    function handleWheel(event: WheelEvent) {
      const duration = controls.getDuration();
      const mode = event.deltaMode;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!duration || !delta || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (gesture.current) return;

      const pixelsPerUnit = mode === WheelEvent.DOM_DELTA_LINE ? 40
        : mode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight : 1;
      const start = frame === null ? controls.getTime() : position;
      const scale = event.ctrlKey || event.shiftKey ? FINE_MOVEMENT_SCALE : 1;
      position = clampVideoTime(start + delta * pixelsPerUnit * SECONDS_PER_SCROLL_PIXEL * scale, duration);
      if (frame === null && position !== start) frame = requestAnimationFrame(() => {
        frame = null;
        if (!gesture.current) controls.seek(position);
      });
    }

    wheel.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      wheel.removeEventListener('wheel', handleWheel);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [controls]);

  useEffect(() => {
    const wheel = wheelRef.current;
    if (!wheel) return;
    function handleLockChange() {
      const drag = gesture.current;
      if (document.pointerLockElement === wheel) {
        if (drag) drag.locked = true;
        else document.exitPointerLock();
      } else if (drag?.locked) {
        endDrag();
      }
    }
    document.addEventListener('pointerlockchange', handleLockChange);
    window.addEventListener('blur', endDrag);
    return () => {
      document.removeEventListener('pointerlockchange', handleLockChange);
      window.removeEventListener('blur', endDrag);
      gesture.current = null;
      if (document.pointerLockElement === wheel) document.exitPointerLock();
    };
  }, [endDrag]);

  function scrubByPixels(deltaX: number, fine: boolean) {
    const drag = gesture.current;
    if (!drag || !deltaX) return;
    const scale = fine ? FINE_MOVEMENT_SCALE : 1;
    const position = clampVideoTime(drag.position + deltaX * SECONDS_PER_DRAG_PIXEL * scale, duration);
    if (position === drag.position) return;
    drag.position = position;
    seek(position);
  }

  function moveCapturedPointer(event: React.PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId || document.pointerLockElement === drag.target) return;
    const deltaX = event.clientX - drag.lastX;
    drag.lastX = event.clientX;
    scrubByPixels(deltaX, event.ctrlKey || event.shiftKey);
  }

  return <section id="comparison-scrub-controls" aria-label={t('comparison.scrubWheel')}
    className="flex shrink-0 flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-gray-700 bg-gray-900 px-4 py-2 sm:gap-x-9"
    onKeyDown={event => { if (event.key === ' ') event.stopPropagation(); }}>
    <div className="flex items-center gap-3 sm:gap-5">
      <div ref={wheelRef} role="slider" tabIndex={duration ? 0 : -1} aria-label={t('comparison.scrubPosition')}
        aria-valuemin={0} aria-valuemax={duration} aria-valuenow={Number(time.toFixed(3))}
        aria-valuetext={formatVideoTime(time, language)} aria-disabled={!duration}
        className="relative h-24 w-24 shrink-0 cursor-ew-resize touch-none select-none rounded-full border-2 border-gray-500 bg-gray-800 shadow-inner focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:cursor-none sm:h-28 sm:w-28"
        onDragStart={event => event.preventDefault()}
        onContextMenu={event => { if (event.ctrlKey) event.preventDefault(); }}
        onPointerDown={event => {
          if (!duration || gesture.current || event.button !== 0) return;
          event.preventDefault();
          const target = event.currentTarget;
          target.focus({ preventScroll: true });
          const drag = { target, id: event.pointerId, lastX: event.clientX, position: controls.getTime(), locked: false };
          gesture.current = drag;
          target.setPointerCapture?.(drag.id);
          begin();
          if (event.pointerType === 'mouse' && !document.pointerLockElement) {
            // A released button may end the drag before the asynchronous lock is granted.
            void target.requestPointerLock?.()?.then(() => {
              if (!gesture.current && document.pointerLockElement === target) document.exitPointerLock();
            }, () => {}); // Pointer capture still handles the drag if lock is denied.
          }
        }}
        onPointerMove={moveCapturedPointer}
        onPointerUp={event => {
          if (gesture.current?.id !== event.pointerId) return;
          moveCapturedPointer(event);
          endDrag();
        }}
        onPointerCancel={event => { if (gesture.current?.id === event.pointerId) endDrag(); }}
        onLostPointerCapture={event => {
          if (gesture.current?.id === event.pointerId && document.pointerLockElement !== event.currentTarget) endDrag();
        }}
        onMouseMove={event => {
          if (document.pointerLockElement === event.currentTarget) {
            scrubByPixels(event.nativeEvent.movementX, event.ctrlKey || event.shiftKey);
          }
        }}
        onMouseUp={event => {
          if (event.button === 0 && document.pointerLockElement === event.currentTarget) endDrag();
        }}
        onKeyDown={event => {
          if (event.key === 'Escape' && gesture.current) {
            event.stopPropagation();
            endDrag();
            return;
          }
          const position = videoSeekFromKey(event, controls.getTime(), duration);
          if (position === null) return;
          event.preventDefault();
          event.stopPropagation();
          seek(clampVideoTime(position, duration));
        }}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-[9%] rounded-full"
          style={{
            backgroundImage: 'repeating-conic-gradient(from 0deg, #6b7280 0deg 1deg, transparent 1deg 10deg)',
            transform: rotation,
          }} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-[19%] rounded-full bg-gray-800 shadow-inner" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-1"
          style={{ transform: rotation }}>
          <div className="mx-auto h-3 w-0.5 rounded bg-blue-400" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" className={buttonClass} aria-label={t('comparison.scrubBackward')} disabled={!duration}
          onClick={() => seek(clampVideoTime(controls.getTime() - 0.1, duration))}><ChevronLeft size={18} /></button>
        <button type="button" className={buttonClass} aria-label={playLabel} title={playLabel} disabled={playDisabled}
          onClick={() => playing ? controls.pause() : controls.play()}>
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" className={buttonClass} aria-label={t('comparison.scrubForward')} disabled={!duration}
          onClick={() => seek(clampVideoTime(controls.getTime() + 0.1, duration))}><ChevronRight size={18} /></button>
      </div>
    </div>
    <div className="min-w-0 text-gray-400 sm:w-52">
      <div className="truncate text-xs" title={targetLabel}>{targetLabel}</div>
      <div className="whitespace-nowrap font-mono text-lg tabular-nums text-gray-100">
        {formatVideoTime(time, language)} <span className="text-sm text-gray-400">/ {formatVideoTime(duration, language)}</span>
      </div>
    </div>
  </section>;
}
