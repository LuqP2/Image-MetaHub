import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyViewerPlacement, createViewerPlacementPersistence, readViewerPlacement, resolveViewerPlacement } from '../utils/viewerWindowPlacement.mjs';

const primary = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 24, width: 1920, height: 1056 },
};
const secondary = {
  id: 2,
  bounds: { x: -1280, y: 160, width: 1280, height: 800 },
  workArea: { x: -1280, y: 184, width: 1280, height: 776 },
};
const secondaryPlacement = { displayId: 2, bounds: { x: -1280, y: 184, width: 1050, height: 690 }, isMaximized: false };

function syntheticScreen(displays = [primary, secondary]) {
  return {
    getAllDisplays: () => displays,
    getDisplayMatching: ({ x }: { x: number }) => (x < 0 && displays.includes(secondary)) ? secondary : primary,
  };
}

const resolve = (saved: unknown, screen = syntheticScreen(), slot = 0) => resolveViewerPlacement({
  screen, saved, slot, mainBounds: primary.bounds, minWidth: 800, minHeight: 600,
});

afterEach(() => { vi.useRealTimers(); });

describe('detached viewer placement', () => {
  it('preserves the exact secondary position and applies the same bounds to a reused window', () => {
    const placement = resolve(secondaryPlacement);
    expect(placement.bounds).toEqual(secondaryPlacement.bounds);
    const reused = { isMaximized: () => true, unmaximize: vi.fn(), setBounds: vi.fn(), setMinimumSize: vi.fn() };
    applyViewerPlacement(reused, placement);
    expect(reused.unmaximize).toHaveBeenCalledBefore(reused.setBounds);
    expect(reused.setBounds).toHaveBeenCalledWith(placement.bounds);
    expect(reused.setMinimumSize).toHaveBeenCalledWith(800, 600);
    expect(resolve(secondaryPlacement, syntheticScreen(), 1).bounds).toMatchObject({ x: -1252, y: 212 });
  });

  it('falls back to the main display when the second monitor is unplugged', () => {
    const placement = resolve(secondaryPlacement, syntheticScreen([primary]));
    expect(placement.bounds).toEqual({ x: 435, y: 207, width: 1050, height: 690 });
    expect(resolve({ ...secondaryPlacement, displayId: 99 }).bounds).toEqual(secondaryPlacement.bounds);
  });

  it('fits into a work area smaller than the usual minimum viewer size', () => {
    const workArea = { x: 0, y: 40, width: 640, height: 480 };
    const display = { ...primary, workArea };
    const screen = { getAllDisplays: () => [display], getDisplayMatching: () => display };
    const placement = resolve(secondaryPlacement, screen);
    expect(placement.bounds).toEqual(workArea);
    expect(placement.minimumSize).toEqual({ width: 640, height: 480 });
  });

  it('reads normal bounds while maximized and skips minimized and fullscreen geometry', () => {
    const window = {
      isDestroyed: () => false, isMinimized: () => false, isFullScreen: () => false, isMaximized: () => true,
      getBounds: () => secondary.workArea, getNormalBounds: () => secondaryPlacement.bounds,
    };
    expect(readViewerPlacement(window, syntheticScreen())).toEqual({ ...secondaryPlacement, isMaximized: true });
    expect(readViewerPlacement({ ...window, isMinimized: () => true }, syntheticScreen())).toBeNull();
    expect(readViewerPlacement({ ...window, isFullScreen: () => true }, syntheticScreen())).toBeNull();
  });

  it('uses the captured position on immediate reopen and flushes it on close before the debounce', async () => {
    vi.useFakeTimers();
    const write = vi.fn(async () => {});
    const state = createViewerPlacementPersistence({ write, onError: vi.fn() });
    state.capture(secondaryPlacement);
    expect(resolve(state.latest).bounds).toEqual(secondaryPlacement.bounds);
    expect(write).not.toHaveBeenCalled();
    await state.flush();
    expect(write).toHaveBeenCalledOnce();
    expect(write).toHaveBeenCalledWith(secondaryPlacement);
    expect(state.pending).toBe(false);
    vi.advanceTimersByTime(500);
    expect(write).toHaveBeenCalledOnce();
  });

  it('keeps the latest move and can retry a failed queued write before quit', async () => {
    vi.useFakeTimers();
    const onError = vi.fn();
    const write = vi.fn(async () => {}).mockRejectedValueOnce(new Error('synthetic write failure'));
    const state = createViewerPlacementPersistence({ write, onError });
    state.capture(secondaryPlacement);
    const latest = { ...secondaryPlacement, bounds: { ...secondaryPlacement.bounds, x: -1210 } };
    state.capture(latest);
    await vi.advanceTimersByTimeAsync(200);
    expect(write).toHaveBeenCalledExactlyOnceWith(latest);
    expect(onError).toHaveBeenCalledOnce();
    expect(state.pending).toBe(true);
    await state.flush();
    expect(write).toHaveBeenCalledTimes(2);
    expect(state.pending).toBe(false);
  });
});
