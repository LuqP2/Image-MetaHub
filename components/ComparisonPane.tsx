import { useTranslation } from '../i18n/useTranslation';
import Model3DViewer from './Model3DViewer';
import ExrViewer from './ExrViewer';
import { isExrFileName, isModel3DFileName, isVideoFileName } from '../utils/mediaTypes.js';
import React, { useCallback, useEffect, useState, FC } from 'react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import { ZoomIn, ZoomOut, RotateCcw, AlertCircle, Sparkles, X } from 'lucide-react';
import { ComparisonPaneProps, BaseMetadata } from '../types';
import { useGenerateWithA1111 } from '../hooks/useGenerateWithA1111';
import { A1111GenerateModal, type GenerationParams as A1111GenerationParams } from './A1111GenerateModal';
import { InlineVideoPlayer } from './VideoControls';
import useComparisonImageSource from '../hooks/useComparisonImageSource';
import { useComparisonZoom } from '../hooks/useComparisonZoom';

const ComparisonPane: FC<ComparisonPaneProps> = ({
  image,
  onGenerate,
  onVideoElementChange,
  onVideoSelect,
  onVideoUnavailable,
  videoTransport,
  videoPlaying,
  videoSelected,
  externalCamera,
  onCameraChange,
  directoryPath,
  externalZoom,
  onZoomChange,
  onHoverChange,
  onRemove,
  className,
  imageLabel,
}) => {
  const { t } = useTranslation();
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const { generateWithA1111, isGenerating } = useGenerateWithA1111();
  const isModel3D = isModel3DFileName(image.name);
  const isExr = isExrFileName(image.name);
  const isVideo = isVideoFileName(image.name, image.fileType);
  const registerVideoElement = useCallback((element: HTMLVideoElement | null) => {
    onVideoElementChange?.(image.id, element);
  }, [image.id, onVideoElementChange]);
  const [failedVideoUrl, setFailedVideoUrl] = useState<string | null>(null);
  const { imageUrl, loadError } = useComparisonImageSource(image, directoryPath, isExr || isModel3D);
  const playbackFailed = isVideo && Boolean(loadError || (imageUrl && imageUrl === failedVideoUrl));
  useEffect(() => {
    if (playbackFailed) onVideoUnavailable?.();
  }, [playbackFailed, onVideoUnavailable]);
  const { transformRef, applyExternalZoom, isApplyingExternalZoom } =
    useComparisonZoom(externalZoom, 0.5, !isExr && !isModel3D && !isVideo && !loadError);

  if (isModel3D) return <div className={`relative min-h-0 ${className ?? ''}`} onMouseEnter={() => onHoverChange?.(true)} onMouseLeave={() => onHoverChange?.(false)}><Model3DViewer image={image} directoryPath={directoryPath} externalCamera={externalCamera} onCameraChange={onCameraChange} className="h-full" />{onRemove && <button aria-label={t('comparisonPane.removeFile', { name: image.name })} className="absolute bottom-2 right-2 rounded bg-black/75 px-2 py-1 text-xs text-white" onClick={onRemove}>{t('comparisonPane.remove')}</button>}</div>;
  if (isExr) return <div className={`relative min-h-0 ${className ?? ''}`} onMouseEnter={() => onHoverChange?.(true)} onMouseLeave={() => onHoverChange?.(false)}><ExrViewer image={image} directoryPath={directoryPath} externalZoom={externalZoom} onZoomChange={onZoomChange} />{onRemove && <button className="absolute bottom-8 right-2 rounded bg-black/75 px-2 py-1 text-xs text-white" onClick={onRemove}>{t('comparisonPane.remove')}</button>}</div>;
  if (isVideo) {
    return (
      <div className={`relative flex min-h-0 flex-col bg-black ${className ?? ''}`}
        onMouseEnter={() => onHoverChange?.(true)} onMouseLeave={() => onHoverChange?.(false)}>
        {playbackFailed ? (
          <div role="status" className="flex flex-1 flex-col items-center justify-center gap-2 p-4 text-center">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <p className="text-red-300">{t('comparisonPane.videoUnavailable')}</p>
            {loadError && <p className="text-sm text-gray-400">{loadError}</p>}
          </div>
        ) : imageUrl ? (
          <InlineVideoPlayer key={imageUrl} label={image.name} onElement={registerVideoElement}
            onSelect={() => onVideoSelect?.(image.id)} transport={videoTransport} groupPlaying={videoPlaying} selected={videoSelected} videoProps={{
              src: imageUrl,
              className: 'min-h-0 w-full flex-1 object-contain',
              onError: () => setFailedVideoUrl(imageUrl),
            }} />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-700 border-t-blue-500" />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 bg-gray-950 px-3 py-2">
          <p className="truncate text-sm text-white" title={image.name}>
            {imageLabel && <span className="mr-2 text-xs uppercase text-gray-300">{imageLabel}</span>}
            {image.name}
          </p>
          {onRemove && <button type="button" aria-label={t('comparisonPane.removeFromComparison', { name: image.name })}
            className="rounded p-1 text-white hover:bg-red-600" onClick={onRemove}><X size={16} /></button>}
        </div>
      </div>
    );
  }
  if (loadError) {
    return (
      <div className={`flex items-center justify-center bg-gray-900/50 ${className ?? ''}`}>
        <div className="text-center p-8">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <p className="text-red-300 font-semibold">{t('comparisonPane.loadFailed')}</p>
          <p className="text-gray-400 text-sm mt-2">{image.name}</p>
          <p className="text-gray-500 text-xs mt-1">{loadError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative group bg-black min-h-0 ${className ?? ''}`}
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
    >
      <TransformWrapper
        ref={transformRef}
        minScale={0.5}
        maxScale={5}
        centerZoomedOut
        disablePadding
        panning={{ velocityDisabled: true }}
        onInit={applyExternalZoom}
        wheel={{ step: 0.1 }}
        onTransformed={(ref) => {
          const { positionX, positionY, scale } = ref.state;
          onZoomChange?.(scale, positionX, positionY, isApplyingExternalZoom.current);
        }}
      >
        {({ zoomIn, zoomOut, resetTransform }) => (
          <>
            <TransformComponent
              wrapperStyle={{ width: '100%', height: '100%' }}
              contentStyle={{ width: '100%', height: '100%' }}
            >
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={image.name}
                  draggable={false}
                  className="block h-full w-full select-none object-contain"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="w-16 h-16 rounded-full border-4 border-gray-700 border-t-blue-500 animate-spin" />
                </div>
              )}
            </TransformComponent>

            {/* Zoom Controls - Always visible on mobile, hover on desktop */}
            <div className="absolute top-4 right-4 flex flex-col gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10">
              <button
                onClick={() => zoomIn(0.1, 0)}
                className="p-2 bg-black/60 hover:bg-black/80 rounded-lg backdrop-blur-sm transition-colors"
                title={t('comparisonPane.zoomIn')}
                aria-label={t('comparisonPane.zoomIn')}
              >
                <ZoomIn className="w-5 h-5 text-white" />
              </button>
              <button
                onClick={() => zoomOut(0.1, 0)}
                className="p-2 bg-black/60 hover:bg-black/80 rounded-lg backdrop-blur-sm transition-colors"
                title={t('comparisonPane.zoomOut')}
                aria-label={t('comparisonPane.zoomOut')}
              >
                <ZoomOut className="w-5 h-5 text-white" />
              </button>
              <button
                onClick={() => resetTransform(0)}
                className="p-2 bg-black/60 hover:bg-black/80 rounded-lg backdrop-blur-sm transition-colors"
                title={t('comparisonPane.resetZoom')}
                aria-label={t('comparisonPane.resetZoom')}
              >
                <RotateCcw className="w-5 h-5 text-white" />
              </button>

              {/* Separator */}
              <div className="h-px bg-white/20 my-1"></div>

              {/* Generate Variation Button */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsGenerateModalOpen(true);
                }}
                className="p-2 bg-purple-600/80 hover:bg-purple-700/90 rounded-lg backdrop-blur-sm transition-colors"
                title={t('comparisonPane.generateVariation')}
                aria-label={t('comparisonPane.generateVariation')}
                disabled={!image.metadata?.normalizedMetadata?.prompt}
              >
                <Sparkles className="w-5 h-5 text-white" />
              </button>
            </div>

            {onRemove && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onRemove();
                }}
                className="absolute left-4 top-4 z-10 rounded-lg border border-white/10 bg-black/65 p-2 text-white shadow-lg backdrop-blur-sm transition-colors hover:bg-red-600/90"
                title={t('comparisonPane.removeFromComparison', { name: image.name })}
                aria-label={t('comparisonPane.removeFromComparison', { name: image.name })}
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {/* Image Name Label */}
            <div className="absolute bottom-4 left-4 right-4 bg-black/60 backdrop-blur-sm rounded-lg p-2">
              <p className="text-white text-sm font-medium truncate" title={image.name}>
                {imageLabel ? <span className="mr-2 text-xs uppercase tracking-wide text-gray-300">{imageLabel}</span> : null}
                {image.name}
              </p>
            </div>
          </>
        )}
      </TransformWrapper>

      {/* Generate Variation Modal */}
      {isGenerateModalOpen && (
        <A1111GenerateModal
          isOpen={isGenerateModalOpen}
          onClose={() => setIsGenerateModalOpen(false)}
          image={image}
            onGenerate={async (params: A1111GenerationParams) => {
              const customMetadata: Partial<BaseMetadata> = {
                prompt: params.prompt,
                negativePrompt: params.negativePrompt,
                cfg_scale: params.cfgScale,
                steps: params.steps,
                seed: params.randomSeed ? -1 : params.seed,
                width: params.width,
                height: params.height,
                model: params.model || image.metadata?.normalizedMetadata?.model,
                ...(params.sampler ? { sampler: params.sampler } : {}),
              };
            if (onGenerate) await onGenerate({ imageId: image.id, metadata: customMetadata, numberOfImages: params.numberOfImages });
            else await generateWithA1111(image, customMetadata, params.numberOfImages);
            setIsGenerateModalOpen(false);
          }}
          isGenerating={isGenerating}
        />
      )}
    </div>
  );
};

export default React.memo(ComparisonPane, (prev, next) => {
  return (
    prev.image.id === next.image.id &&
    prev.directoryPath === next.directoryPath &&
    prev.syncEnabled === next.syncEnabled &&
    prev.className === next.className &&
    prev.imageLabel === next.imageLabel &&
    prev.onRemove === next.onRemove &&
    prev.onGenerate === next.onGenerate &&
    prev.onVideoElementChange === next.onVideoElementChange &&
    prev.onVideoSelect === next.onVideoSelect &&
    prev.onVideoUnavailable === next.onVideoUnavailable &&
    prev.videoTransport === next.videoTransport &&
    prev.videoPlaying === next.videoPlaying &&
    prev.videoSelected === next.videoSelected &&
    prev.externalCamera === next.externalCamera &&
    prev.onCameraChange === next.onCameraChange &&
    prev.externalZoom?.zoom === next.externalZoom?.zoom &&
    prev.externalZoom?.x === next.externalZoom?.x &&
    prev.externalZoom?.y === next.externalZoom?.y
  );
});
