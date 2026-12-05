import { useEffect, useRef } from 'react';
import ImageModal from '../ImageModal';
import type { Model3DCameraState } from '../../services/model3DCamera';
import type { IndexedImage } from '../../types';

/** External Canvas files have no entry in the library's id-only viewer sessions. */
export default function BoardExternalViewer({ image, directoryPath, close, modelCamera, onUseModelCamera }: {
  image: IndexedImage;
  directoryPath?: string;
  close(): void;
  modelCamera?: Model3DCameraState;
  onUseModelCamera?: (camera: Model3DCameraState) => void;
}) {
  const restoreFocus = useRef(document.activeElement as HTMLElement | null);
  useEffect(() => () => { restoreFocus.current?.focus({ preventScroll: true }); }, []);
  return <ImageModal image={image} directoryPath={directoryPath} onClose={close} modelCamera={modelCamera} onUseModelCamera={onUseModelCamera} isActive zIndex={160} />;
}
