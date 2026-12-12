import { useCallback, useEffect, useRef, useState } from 'react';
import { createLockedVideoPlayback, type LockedPlaybackState } from '../services/lockedVideoPlayback';
import { videoDuration } from './useVideoScrub';

const unlockedState: LockedPlaybackState = { playing: false, canContinue: false };

export function useComparisonVideoPlayback(
  ids: string[],
  open: boolean,
  lockEnabled: boolean,
  unlock: () => void,
) {
  const [elements, setElements] = useState(() => new Map<string, HTMLVideoElement>());
  const [selectedId, select] = useState<string | null>(null);
  const [lock, setLock] = useState<ReturnType<typeof createLockedVideoPlayback> | null>(null);
  const [state, setState] = useState(unlockedState);
  const [, refreshDurations] = useState(0);
  const selected = selectedId && ids.includes(selectedId) && elements.has(selectedId)
    ? selectedId : ids.find(id => elements.has(id)) ?? null;
  const readyKey = ids.length >= 2 && ids.every(id => videoDuration(elements.get(id) ?? null))
    ? ids.map(id => JSON.stringify([id, elements.get(id)?.duration])).sort().join('|') : '';
  const current = useRef({ ids, selected, lockEnabled });
  current.current = { ids, selected, lockEnabled };

  const register = useCallback((id: string, video: HTMLVideoElement | null) => {
    setElements(previous => {
      if (previous.get(id) === (video ?? undefined)) return previous;
      const next = new Map(previous);
      if (video) next.set(id, video);
      else next.delete(id);
      return next;
    });
  }, []);

  useEffect(() => {
    const update = () => refreshDurations(revision => revision + 1);
    const events = ['loadedmetadata', 'durationchange', 'emptied'];
    for (const video of elements.values()) for (const event of events) video.addEventListener(event, update);
    if (elements.size) update();
    return () => {
      for (const video of elements.values()) for (const event of events) video.removeEventListener(event, update);
    };
  }, [elements]);

  useEffect(() => {
    if (!open || !lockEnabled || !readyKey) {
      setLock(null);
      setState(unlockedState);
      return;
    }
    const videos = current.current.ids.map(id => elements.get(id)!);
    const reference = elements.get(current.current.selected ?? '') ?? videos[0];
    const playback = createLockedVideoPlayback(videos, reference, next => {
      setState(previous => previous.playing === next.playing && previous.canContinue === next.canContinue ? previous : next);
    }, unlock);
    setLock(playback);
    playback.start();
    return () => {
      if (current.current.lockEnabled) playback.transport.pause();
      playback.dispose();
    };
  }, [elements, lockEnabled, open, readyKey, unlock]);

  useEffect(() => {
    if (!open) select(null);
    if (open && ids.length < 2 && lockEnabled) unlock();
  }, [ids.length, lockEnabled, open, unlock]);

  return { elements, register, select, selected, ready: Boolean(readyKey), lock, state };
}
