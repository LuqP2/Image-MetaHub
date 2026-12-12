import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ComparisonPane from '../components/ComparisonPane';
import ComparisonSurface from '../components/ComparisonSurface';
import { mediaSourceCache } from '../services/mediaSourceCache';
import { useImageStore } from '../store/useImageStore';
import { defaultComparisonUI, useComparisonUIStore } from '../store/useComparisonUIStore';
import { boardDirectory, boardImage } from './helpers/boardIntegrationFixtures';

vi.mock('../hooks/useGenerateWithA1111', () => ({
  useGenerateWithA1111: () => ({ generateWithA1111: vi.fn(), isGenerating: false }),
}));

it('uses the resolved video source and renders the timeline and audio controls inside the pane', async () => {
  const sourceUrl = 'blob:synthetic-video';
  const loadSource = vi.spyOn(mediaSourceCache, 'getOrLoad').mockResolvedValue(sourceUrl);
  const image = boardImage('clip.webm', { fileType: 'video/webm', thumbnailUrl: 'blob:synthetic-poster' });
  const remove = vi.fn();
  try {
    const view = render(<ComparisonPane image={image} directoryPath="C:/synthetic" syncEnabled={false}
      className="test-pane" onRemove={remove} />);
    expect(view.container.querySelector('video')).toBeNull();
    const video = await screen.findByLabelText('clip.webm') as HTMLVideoElement;
    expect(video.localName).toBe('video');
    expect(video.getAttribute('src')).toBe(sourceUrl);
    expect(screen.getByRole('slider', { name: 'Seek clip.webm' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mute video' })).toBeTruthy();
    expect(video.closest('.test-pane')).not.toBeNull();
    expect(loadSource).toHaveBeenCalledWith(image, 'C:/synthetic');
    fireEvent.error(video);
    expect(screen.getByText('Video playback unavailable')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /remove.*clip.webm/i }));
    expect(remove).toHaveBeenCalledOnce();
  } finally { loadSource.mockRestore(); }
});

async function renderComparisonVideos(durations: number[]) {
  const videos = durations.map((_, index) => boardImage(`clip-${index}.webm`));
  const loadSource = vi.spyOn(mediaSourceCache, 'getOrLoad').mockImplementation(async image => `blob:synthetic-${image.id}`);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const { comparisonImages, directories } = useImageStore.getState();
  const previousUI = useComparisonUIStore.getState().ui;
  useComparisonUIStore.setState({ ui: defaultComparisonUI() });
  useImageStore.setState({ comparisonImages: videos, directories: [boardDirectory] });
  const view = render(<ComparisonSurface isOpen onClose={vi.fn()} />);
  const elements = await Promise.all(videos.map(async (video, index) => {
    const element = await screen.findByLabelText<HTMLVideoElement>(video.name);
    let paused = true;
    Object.defineProperties(element, {
      duration: { value: durations[index] },
      paused: { get: () => paused },
    });
    const play = vi.spyOn(element, 'play').mockImplementation(async () => {
      paused = false;
      fireEvent.play(element);
    });
    const pause = vi.spyOn(element, 'pause').mockImplementation(() => {
      paused = true;
      fireEvent.pause(element);
    });
    const finishPlayback = () => {
      element.currentTime = element.duration;
      paused = true;
      fireEvent.ended(element);
    };
    fireEvent.loadedMetadata(element);
    return { element, play, pause, finishPlayback, name: video.name };
  }));
  return {
    elements,
    cleanup() {
      view.unmount();
      useComparisonUIStore.setState({ ui: previousUI });
      useImageStore.setState({ comparisonImages, directories });
      loadSource.mockRestore();
      vi.unstubAllGlobals();
    },
  };
}

it('aligns from the selected pane and coordinates transport until Lock Sync is off', async () => {
  const { elements: [first, second], cleanup } = await renderComparisonVideos([8, 12]);
  try {
    const lock = screen.getByRole('button', { name: 'Lock Sync' });
    const secondTimeline = screen.getByRole('slider', { name: `Seek ${second.name}` });
    fireEvent.focus(secondTimeline);
    fireEvent.change(secondTimeline, { target: { value: '3.25' } });
    const secondSpeed = screen.getByRole('combobox', { name: `Playback speed for ${second.name}` });
    fireEvent.change(secondSpeed, { target: { value: '1.5' } });
    expect(first.element.currentTime).toBe(0);
    expect(first.element.playbackRate).toBe(1);

    fireEvent.click(lock);
    expect(lock.getAttribute('aria-pressed')).toBe('true');
    expect(first.element.currentTime).toBe(3.25);
    expect(first.element.playbackRate).toBe(1.5);
    fireEvent.keyDown(secondTimeline, { key: 'ArrowLeft', shiftKey: true });
    expect([first.element.currentTime, second.element.currentTime]).toEqual([2.25, 2.25]);
    fireEvent.change(secondSpeed, { target: { value: '0.5' } });
    expect([first.element.playbackRate, second.element.playbackRate]).toEqual([0.5, 0.5]);

    fireEvent.click(screen.getByRole('button', { name: 'Play All' }));
    expect(first.play).toHaveBeenCalledOnce();
    expect(second.play).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Pause All' }));
    expect(first.pause).toHaveBeenCalledOnce();
    expect(second.pause).toHaveBeenCalledOnce();

    fireEvent.click(lock);
    fireEvent.change(secondTimeline, { target: { value: '4.75' } });
    expect(first.element.currentTime).toBe(2.25);
    expect(second.element.currentTime).toBe(4.75);
  } finally { cleanup(); }
});

it('pauses at the common end and rejoins eligible videos on backward seeks', async () => {
  const { elements: [short, middle, long], cleanup } = await renderComparisonVideos([5, 8, 12]);
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Lock Sync' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play All' }));
    short.finishPlayback();
    expect([short.element, middle.element, long.element].map(video => video.currentTime)).toEqual([5, 5, 5]);
    expect([short.element, middle.element, long.element].every(video => video.paused)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Continue longer videos' }));
    expect(short.play).toHaveBeenCalledOnce();
    expect(middle.play).toHaveBeenCalledTimes(2);
    expect(long.play).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Continue longer videos' })).toBeNull();

    const timeline = screen.getByRole('slider', { name: `Seek ${long.name}` });
    fireEvent.change(timeline, { target: { value: '9' } });
    middle.finishPlayback();
    expect(middle.element.paused).toBe(true);
    expect(long.element.paused).toBe(false);

    fireEvent.change(timeline, { target: { value: '6' } });
    expect([short.element, middle.element, long.element].map(video => video.currentTime)).toEqual([5, 6, 6]);
    expect(middle.play).toHaveBeenCalledTimes(3);
    expect(middle.element.paused).toBe(false);
    expect(short.play).toHaveBeenCalledOnce();
    expect(short.element.paused).toBe(true);
    expect(long.play).toHaveBeenCalledTimes(2);
    expect(long.element.paused).toBe(false);
    expect(timeline.getAttribute('max')).toBe('12');

    fireEvent.change(timeline, { target: { value: '4' } });
    expect([short.element, middle.element, long.element].map(video => video.currentTime)).toEqual([4, 4, 4]);
    expect(short.play).toHaveBeenCalledTimes(2);
    expect(timeline.getAttribute('max')).toBe('5');
  } finally { cleanup(); }
});

it('corrects sustained drift and releases the lock when a source fails', async () => {
  const { elements: [first, second], cleanup } = await renderComparisonVideos([8, 12]);
  vi.useFakeTimers();
  try {
    const lock = screen.getByRole('button', { name: 'Lock Sync' });
    fireEvent.click(lock);
    fireEvent.click(screen.getByRole('button', { name: 'Play All' }));
    first.element.currentTime = 2;
    second.element.currentTime = 1.5;
    act(() => { vi.advanceTimersByTime(250); });
    expect(second.element.currentTime).toBe(1.5);
    act(() => { vi.advanceTimersByTime(250); });
    expect(second.element.currentTime).toBe(2);

    fireEvent.error(second.element);
    expect(first.element.paused).toBe(true);
    expect(lock.getAttribute('aria-pressed')).toBe('false');
    fireEvent.change(screen.getByRole('slider', { name: `Seek ${first.name}` }), { target: { value: '7.25' } });
    expect(first.element.currentTime).toBe(7.25);
  } finally {
    vi.useRealTimers();
    cleanup();
  }
});

it('shows a single shared wheel, targets the last selected pane, and keeps playing when hidden', async () => {
  const { elements: [first, second], cleanup } = await renderComparisonVideos([8, 12]);
  try {
    const toggle = screen.getByRole('button', { name: 'Scrub Wheel' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    const wheel = screen.getByRole('slider', { name: 'Scrub position' });
    expect(wheel.closest('[aria-label="Scrub Wheel"]')?.querySelector('video')).toBeNull();
    fireEvent.keyDown(wheel, { key: 'ArrowRight' });
    expect(first.element.currentTime).toBe(0.1);
    expect(second.element.currentTime).toBe(0);

    fireEvent.focus(screen.getByRole('slider', { name: `Seek ${second.name}` }));
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(first.element.currentTime).toBe(0.1);
    expect(second.element.currentTime).toBe(0.1);

    fireEvent.click(screen.getByRole('button', { name: 'Lock Sync' }));
    const lockedWheel = screen.getByRole('slider', { name: 'Scrub position' });
    vi.spyOn(lockedWheel, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 100, height: 100 } as DOMRect);
    fireEvent.click(screen.getByRole('button', { name: 'Play All' }));
    fireEvent.pointerDown(lockedWheel, { button: 0, pointerId: 1, clientX: 100, clientY: 50 });
    fireEvent.pointerMove(lockedWheel, { pointerId: 1, clientX: 50, clientY: 100 });
    fireEvent.pointerUp(lockedWheel, { pointerId: 1, clientX: 50, clientY: 100 });
    expect(first.element.currentTime).toBeCloseTo(1.1);
    expect(second.element.currentTime).toBeCloseTo(1.1);
    expect(first.play).toHaveBeenCalledTimes(2);
    expect(second.play).toHaveBeenCalledTimes(2);

    fireEvent.click(toggle);
    expect(screen.queryByRole('slider', { name: 'Scrub position' })).toBeNull();
    expect(first.element.paused).toBe(false);
    expect(second.element.paused).toBe(false);
  } finally { cleanup(); }
});

it('starts the compared videos in one click once all video sources are available', async () => {
  const first = boardImage('first.webm');
  const second = boardImage('second.webm');
  const still = boardImage('still.png');
  let resolveSecondSource!: (source: string) => void;
  const secondSource = new Promise<string>(resolve => { resolveSecondSource = resolve; });
  const loadSource = vi.spyOn(mediaSourceCache, 'getOrLoad').mockImplementation(image =>
    image.id === second.id ? secondSource : Promise.resolve('blob:synthetic-source'));
  vi.stubGlobal('ResizeObserver', class {
    observe = vi.fn();
    disconnect = vi.fn();
  });
  const { comparisonImages, directories } = useImageStore.getState();
  useImageStore.setState({ comparisonImages: [first, second, still], directories: [boardDirectory] });
  const view = render(<ComparisonSurface isOpen onClose={vi.fn()} />);

  try {
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Play All' });
    const firstVideo = await screen.findByLabelText<HTMLVideoElement>(first.name);
    expect(button.disabled).toBe(true);
    await act(async () => { resolveSecondSource('blob:synthetic-second'); });
    const secondVideo = await screen.findByLabelText<HTMLVideoElement>(second.name);
    await waitFor(() => expect(button.disabled).toBe(false));

    let resolveFirstPlay!: () => void;
    const firstPlay = vi.spyOn(firstVideo, 'play').mockReturnValue(new Promise<void>(resolve => { resolveFirstPlay = resolve; }));
    const secondPlay = vi.spyOn(secondVideo, 'play').mockRejectedValue(new DOMException('Playback interrupted', 'AbortError'));
    fireEvent.click(button);
    expect(firstPlay).toHaveBeenCalledOnce();
    expect(secondPlay).toHaveBeenCalledOnce();
    await act(async () => { resolveFirstPlay(); });

    act(() => { useImageStore.setState({ comparisonImages: [first, still] }); });
    expect(screen.queryByRole('button', { name: 'Play All' })).toBeNull();
  } finally {
    view.unmount();
    useImageStore.setState({ comparisonImages, directories });
    loadSource.mockRestore();
    vi.unstubAllGlobals();
  }
});
