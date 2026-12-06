import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ImageNotes from '../components/ImageNotes';
import { useShadowMetadata } from '../hooks/useShadowMetadata';
import { getPersistedShadowMetadata, patchShadowMetadata } from '../services/userDataPersistenceAdapter';

function LocalNotes({ imageId, originalNotes }: { imageId: string; originalNotes?: string }) {
  const { metadata, isLoading, saveMetadata } = useShadowMetadata(imageId);
  const [actionsHost, setActionsHost] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <div role="toolbar" aria-label="Annotations">
        <div ref={setActionsHost} />
      </div>
      <ImageNotes
        originalNotes={originalNotes}
        notesOverride={metadata?.notes}
        isLoading={isLoading}
        showOriginal={false}
        actionsHost={actionsHost}
        onSave={(notes) => saveMetadata({ notes })}
        onCopy={vi.fn()}
      />
    </>
  );
}

afterEach(cleanup);

describe('Image Modal notes', () => {
  it('edits, hides across reloads and restores an embedded note while preserving other local metadata', async () => {
    const imageId = 'image-notes-embedded';
    const originalNotes = 'Original workflow note';
    await patchShadowMetadata(imageId, { set: { prompt: 'Keep this edit' } });
    const first = render(<LocalNotes imageId={imageId} originalNotes={originalNotes} />);

    expect(screen.getByText(originalNotes)).toBeTruthy();
    const edit = screen.getByRole('button', { name: 'Edit note' }) as HTMLButtonElement;
    await waitFor(() => expect(edit.disabled).toBe(false));
    fireEvent.click(edit);
    fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), { target: { value: 'Updated workflow note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(await screen.findByText('Updated workflow note', { selector: 'pre' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    await waitFor(() => expect(screen.queryByText('Updated workflow note')).toBeNull());
    first.unmount();
    render(<LocalNotes imageId={imageId} originalNotes={originalNotes} />);

    const toolbar = within(screen.getByRole('toolbar', { name: 'Annotations' }));
    const restore = await toolbar.findByRole('button', { name: 'Restore original note' });
    expect(screen.queryByRole('heading', { name: 'Notes' })).toBeNull();
    expect(screen.queryByText(originalNotes)).toBeNull();
    fireEvent.click(restore);
    expect(await screen.findByText(originalNotes)).toBeTruthy();
    const persisted = await getPersistedShadowMetadata(imageId);
    expect(persisted?.prompt).toBe('Keep this edit');
    expect(persisted?.notes).toBeUndefined();
  });

  it('adds and removes a local note for an image with no embedded note', async () => {
    const imageId = 'image-notes-local';
    render(<LocalNotes imageId={imageId} />);

    const toolbar = within(screen.getByRole('toolbar', { name: 'Annotations' }));
    const add = toolbar.getByRole('button', { name: 'Add note' }) as HTMLButtonElement;
    await waitFor(() => expect(add.disabled).toBe(false));
    expect(screen.queryByRole('heading', { name: 'Notes' })).toBeNull();
    fireEvent.click(add);
    expect(screen.getByRole('textbox', { name: 'Notes' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Notes' })).toBeNull();
    expect(toolbar.getByRole('button', { name: 'Add note' })).toBeTruthy();
    fireEvent.click(toolbar.getByRole('button', { name: 'Add note' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), { target: { value: 'Local note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(await screen.findByText('Local note', { selector: 'pre' })).toBeTruthy();
    expect(toolbar.queryByRole('button', { name: 'Add note' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    await waitFor(() => expect(screen.queryByText('Local note')).toBeNull());
    expect(screen.queryByRole('heading', { name: 'Notes' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restore original note' })).toBeNull();
    expect((await getPersistedShadowMetadata(imageId))?.notes).toBeUndefined();
  });
});
