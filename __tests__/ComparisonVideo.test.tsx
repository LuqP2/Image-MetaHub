import React from 'react';
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

async function renderComparisonVideos(durations: number[], frameRates?: number[]) {
  const videos = durations.map((_, index) => boardImage(`clip-${index}.webm`, frameRates && {
    metadata: { normalizedMetadata: { video: { frame_rate: frameRates[index] } } },
  }));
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
    fireEvent.click(screen.getByRole('button', { name: 'Play All' }));
    fireEvent.pointerDown(lockedWheel, { button: 0, pointerId: 1, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(lockedWheel, { pointerId: 1, clientX: 100, clientY: 50 });
    expect(lockedWheel.getAttribute('aria-valuenow')).toBe('1.1');
    fireEvent.pointerUp(lockedWheel, { pointerId: 1, clientX: 100, clientY: 50 });
    expect(first.element.currentTime).toBeCloseTo(1.1);
    expect(second.element.currentTime).toBeCloseTo(1.1);
    expect(first.play).toHaveBeenCalledTimes(2);
    expect(second.play).toHaveBeenCalledTimes(2);

    fireEvent.pointerDown(lockedWheel, { button: 0, pointerId: 1, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(lockedWheel, { pointerId: 1, clientX: 25, clientY: 100, ctrlKey: true });
    fireEvent.pointerUp(lockedWheel, { pointerId: 1, clientX: 25, clientY: 100, ctrlKey: true });
    expect(first.element.currentTime).toBeCloseTo(1);
    expect(second.element.currentTime).toBeCloseTo(1);

    fireEvent.click(toggle);
    expect(screen.queryByRole('slider', { name: 'Scrub position' })).toBeNull();
    expect(first.element.paused).toBe(false);
    expect(second.element.paused).toBe(false);
  } finally { cleanup(); }
});

it('steps the selected video or synced group by one frame without opening the wheel', async () => {
  const { elements: [first, second], cleanup } = await renderComparisonVideos([8, 12], [24, 60]);
  try {
    const timeline = screen.getByRole('slider', { name: `Seek ${second.name}` });
    fireEvent.focus(timeline);
    fireEvent.keyDown(timeline, { key: '>', shiftKey: true });
    expect(first.element.currentTime).toBe(0);
    expect(Math.floor(second.element.currentTime * 60)).toBe(1);
    fireEvent.keyDown(timeline, { key: '<', shiftKey: true });
    expect(second.element.currentTime).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Lock Sync' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play All' }));
    fireEvent.keyDown(window, { key: '>', shiftKey: true });
    expect(first.element.currentTime).toBe(second.element.currentTime);
    expect(Math.floor(second.element.currentTime * 60)).toBe(1);
    expect(first.element.paused).toBe(true);
    expect(second.element.paused).toBe(true);
    fireEvent.keyDown(window, { key: '>', shiftKey: true, repeat: true });
    expect(Math.floor(second.element.currentTime * 60)).toBe(2);
    fireEvent.keyDown(window, { key: '<', shiftKey: true });
    expect(Math.floor(second.element.currentTime * 60)).toBe(1);
  } finally { cleanup(); }
});

it('scrubs with mouse-wheel and trackpad deltas over the shared wheel, including with Lock Sync', async () => {
  const { elements: [first, second], cleanup } = await renderComparisonVideos([8, 12]);
  vi.useFakeTimers();
  try {
    fireEvent.focus(screen.getByRole('slider', { name: `Seek ${second.name}` }));
    fireEvent.click(screen.getByRole('button', { name: 'Scrub Wheel' }));
    const wheel = screen.getByRole('slider', { name: 'Scrub position' });
    expect(fireEvent.wheel(wheel, { deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE })).toBe(false);
    fireEvent.wheel(wheel, { deltaY: 20 });
    act(() => { vi.advanceTimersToNextFrame(); });
    expect(first.element.currentTime).toBe(0);
    expect(second.element.currentTime).toBeCloseTo(0.35);

    fireEvent.click(screen.getByRole('button', { name: 'Lock Sync' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play All' }));
    const lockedWheel = screen.getByRole('slider', { name: 'Scrub position' });
    const panel = screen.getByRole('region', { name: 'Scrub Wheel' });
    expect(lockedWheel.contains(within(panel).getByRole('button', { name: 'Pause video' }))).toBe(false);
    expect(fireEvent.wheel(lockedWheel, { deltaY: -100, ctrlKey: true })).toBe(false);
    act(() => { vi.advanceTimersToNextFrame(); });
    expect(second.element.currentTime).toBeCloseTo(0.3);
    fireEvent.wheel(lockedWheel, { deltaY: -80 });
    act(() => { vi.advanceTimersToNextFrame(); });
    expect(first.element.currentTime).toBeCloseTo(0.1);
    expect(second.element.currentTime).toBeCloseTo(0.1);
    expect(first.element.paused).toBe(false);
    expect(second.element.paused).toBe(false);

    fireEvent.wheel(lockedWheel, { deltaY: -100 });
    fireEvent.wheel(lockedWheel, { deltaY: -100 });
    act(() => { vi.advanceTimersToNextFrame(); });
    expect([first.element.currentTime, second.element.currentTime]).toEqual([0, 0]);
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it('uses relative movement under pointer lock and releases the mouse when the drag ends', async () => {
  const { elements: [first], cleanup } = await renderComparisonVideos([8, 12]);
  const lockProperty = Object.getOwnPropertyDescriptor(document, 'pointerLockElement');
  const exitProperty = Object.getOwnPropertyDescriptor(document, 'exitPointerLock');
  let lock: Element | null = null;
  const release = vi.fn(() => { lock = null; });
  Object.defineProperties(document, {
    pointerLockElement: { configurable: true, get: () => lock },
    exitPointerLock: { configurable: true, value: release },
  });
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Scrub Wheel' }));
    const wheel = screen.getByRole('slider', { name: 'Scrub position' });
    const request = vi.fn(async () => { lock = wheel; });
    Object.defineProperty(wheel, 'requestPointerLock', { value: request });
    fireEvent.pointerDown(wheel, { button: 0, pointerId: 1, pointerType: 'mouse', clientY: 50 });
    expect(request).toHaveBeenCalledOnce();
    fireEvent(document, new Event('pointerlockchange'));
    fireEvent.lostPointerCapture(wheel, { pointerId: 1 });
    const motion = createEvent.mouseMove(wheel, { clientX: 50 });
    Object.defineProperty(motion, 'movementX', { value: 50 });
    fireEvent(wheel, motion);
    fireEvent.mouseUp(wheel, { button: 0 });
    expect(first.element.currentTime).toBeCloseTo(1);
    expect(release).toHaveBeenCalledOnce();

    fireEvent.pointerDown(wheel, { button: 0, pointerId: 1, pointerType: 'mouse', clientY: 50 });
    fireEvent(document, new Event('pointerlockchange'));
    lock = null;
    fireEvent(document, new Event('pointerlockchange'));
    fireEvent.pointerDown(wheel, { button: 0, pointerId: 1, pointerType: 'mouse', clientY: 50 });
    expect(request).toHaveBeenCalledTimes(3);
    fireEvent.mouseUp(wheel, { button: 0 });
  } finally {
    cleanup();
    if (lockProperty) Object.defineProperty(document, 'pointerLockElement', lockProperty);
    else Reflect.deleteProperty(document, 'pointerLockElement');
    if (exitProperty) Object.defineProperty(document, 'exitPointerLock', exitProperty);
    else Reflect.deleteProperty(document, 'exitPointerLock');
  }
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
