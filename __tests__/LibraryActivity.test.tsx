import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LibraryActivity } from '../components/LibraryActivity';
import { useImageStore } from '../store/useImageStore';
import { useLibraryActivityStore } from '../store/useLibraryActivityStore';

const directories = [
  { id: 'repair', name: 'Synthetic repair' },
  { id: 'queued', name: 'Synthetic queued' },
  { id: 'failed', name: 'Synthetic failure' },
];

afterEach(() => {
  cleanup();
  useImageStore.setState({ directoryProgress: {}, backgroundIndexingPaused: false });
  useLibraryActivityStore.setState({ queuedDirectories: [], activeDirectory: null, failures: {} });
});

describe('library activity', () => {
  it('deduplicates queued folders, keeps failures until a retry, and removes forgotten folders', () => {
    const activity = useLibraryActivityStore.getState();
    activity.enqueue(['repair', 'queued', 'repair']);
    expect(activity.takeNext()).toBe('repair');
    activity.enqueue(['repair', 'queued', 'failed']);
    activity.recordFailure('failed', new Error('Synthetic disk error'));
    activity.removeDirectory('queued');
    expect(useLibraryActivityStore.getState().queuedDirectories).toEqual(['failed']);
    expect(useLibraryActivityStore.getState().failures.failed).toBe('Synthetic disk error');
    activity.finish();
    expect(activity.takeNext()).toBe('failed');
    activity.clearFailure('failed');
    expect(useLibraryActivityStore.getState().failures).toEqual({});
  });

  it('shows active, queued and failed work together and exposes retry and pause', () => {
    const activity = useLibraryActivityStore.getState();
    activity.enqueue(['repair', 'queued']);
    activity.takeNext();
    activity.recordFailure('failed', new Error('Synthetic disk error'));
    useImageStore.setState({ directoryProgress: { repair: { phase: 'repairing', current: 1400, total: 29000 } } });
    const retry = vi.fn();
    render(<LibraryActivity directories={directories} onRetry={retry} />);

    const panel = screen.getByRole('region', { name: 'Library activity' });
    expect(within(panel).getByRole('status').textContent).toContain('Synthetic repair');
    fireEvent.click(within(panel).getByText('Library activity'));
    expect(within(panel).getByText('Synthetic queued · Queued')).toBeTruthy();
    expect(within(panel).getByText('Synthetic disk error')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Retry Synthetic failure' }));
    expect(retry).toHaveBeenCalledWith('failed');
    fireEvent.click(within(panel).getByRole('button', { name: 'Pause' }));
    expect(useImageStore.getState().backgroundIndexingPaused).toBe(true);
    expect(within(panel).getByRole('button', { name: 'Resume' })).toBeTruthy();
  });
});
