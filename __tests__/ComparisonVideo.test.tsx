import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ComparisonPane from '../components/ComparisonPane';
import { mediaSourceCache } from '../services/mediaSourceCache';
import { boardImage } from './helpers/boardIntegrationFixtures';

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
