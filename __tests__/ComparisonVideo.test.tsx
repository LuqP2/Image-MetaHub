import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ComparisonPane from '../components/ComparisonPane';
import ComparisonSurface from '../components/ComparisonSurface';
import { mediaSourceCache } from '../services/mediaSourceCache';
import { useImageStore } from '../store/useImageStore';
import { boardDirectory, boardImage } from './helpers/boardIntegrationFixtures';

vi.mock('../hooks/useGenerateWithA1111', () => ({
  useGenerateWithA1111: () => ({ generateWithA1111: vi.fn(), isGenerating: false }),
}));

it('uses the resolved video source and renders native controls inside the comparison pane', async () => {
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
    expect(video.controls).toBe(true);
    expect(video.closest('.test-pane')).not.toBeNull();
    expect(loadSource).toHaveBeenCalledWith(image, 'C:/synthetic');
    fireEvent.error(video);
    expect(screen.getByText('Video playback unavailable')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /remove.*clip.webm/i }));
    expect(remove).toHaveBeenCalledOnce();
  } finally { loadSource.mockRestore(); }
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
