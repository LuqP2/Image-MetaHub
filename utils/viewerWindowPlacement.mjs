function isBounds(bounds) {
  return bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)
    && bounds.width > 0 && bounds.height > 0;
}

function intersects(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x
    && a.y < b.y + b.height && a.y + a.height > b.y;
}

function cascadePosition(position, minimum, maximum, slot) {
  const base = Math.min(Math.max(position, minimum), maximum);
  const direction = maximum - base >= base - minimum ? 1 : -1;
  return Math.min(Math.max(base + slot * 28 * direction, minimum), maximum);
}

export function resolveViewerPlacement({ screen, saved, mainBounds, slot, minWidth, minHeight }) {
  const bounds = isBounds(saved?.bounds) ? saved.bounds : null;
  const preferred = screen.getAllDisplays().find(display => display.id === saved?.displayId);
  const matching = bounds ? screen.getDisplayMatching(bounds) : null;
  const savedDisplay = preferred ?? (matching && intersects(bounds, matching.bounds) ? matching : null);
  const { workArea } = savedDisplay ?? screen.getDisplayMatching(mainBounds);
  const minimumSize = { width: Math.min(minWidth, workArea.width), height: Math.min(minHeight, workArea.height) };
  const width = Math.round(Math.min(Math.max(minimumSize.width, bounds?.width ?? workArea.width * 0.85), workArea.width));
  const height = Math.round(Math.min(Math.max(minimumSize.height, bounds?.height ?? workArea.height * 0.85), workArea.height));
  const x = savedDisplay && bounds ? Math.round(bounds.x) : workArea.x + Math.round((workArea.width - width) / 2);
  const y = savedDisplay && bounds ? Math.round(bounds.y) : workArea.y + Math.round((workArea.height - height) / 2);
  return {
    bounds: {
      x: cascadePosition(x, workArea.x, workArea.x + workArea.width - width, slot),
      y: cascadePosition(y, workArea.y, workArea.y + workArea.height - height, slot),
      width,
      height,
    },
    minimumSize,
    isMaximized: Boolean(saved?.isMaximized),
  };
}

export function readViewerPlacement(window, screen) {
  if (window.isDestroyed() || window.isMinimized() || window.isFullScreen()) return null;
  const isMaximized = window.isMaximized();
  const bounds = isMaximized ? window.getNormalBounds() : window.getBounds();
  if (!isBounds(bounds)) return null;
  return { bounds, displayId: screen.getDisplayMatching(bounds)?.id ?? null, isMaximized };
}

export function applyViewerPlacement(window, placement) {
  if (window.isMaximized()) window.unmaximize();
  window.setMinimumSize(placement.minimumSize.width, placement.minimumSize.height);
  window.setBounds(placement.bounds);
}

export function sameViewerPlacement(a, b) {
  return a?.displayId === b?.displayId && a?.isMaximized === b?.isMaximized
    && a?.bounds.x === b?.bounds.x && a?.bounds.y === b?.bounds.y
    && a?.bounds.width === b?.bounds.width && a?.bounds.height === b?.bounds.height;
}

/** Keep the newest user move available before the settings queue finishes saving it. */
export function createViewerPlacementPersistence({ write, onError, delayMs = 200 }) {
  let latest = null;
  let lastQueued = null;
  let inFlight = null;
  let timer;

  function flush() {
    clearTimeout(timer);
    if (!latest || latest === lastQueued) return inFlight;
    const next = latest;
    lastQueued = next;
    const saving = write(next).catch(error => {
      if (lastQueued === next) lastQueued = null;
      onError(error);
    }).finally(() => {
      if (inFlight === saving) inFlight = null;
    });
    inFlight = saving;
    return saving;
  }

  return {
    get latest() { return latest; },
    get pending() { return Boolean(inFlight || (latest && latest !== lastQueued)); },
    capture(placement) {
      if (!placement || sameViewerPlacement(latest, placement)) return;
      latest = placement;
      clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    flush,
  };
}
