import { useTranslation } from '../i18n/useTranslation';
import { useImageStore } from '../store/useImageStore';
import { useLibraryActivityStore } from '../store/useLibraryActivityStore';
import type { Directory } from '../types';

const phases = {
  'loading-cache': 'libraryFolders.loadingCacheShort',
  checking: 'libraryFolders.checkingShort',
  repairing: 'libraryFolders.repairingShort',
  updating: 'libraryFolders.updatingShort',
  saving: 'libraryFolders.savingShort',
} as const;

export function LibraryActivity({
  directories,
  onRetry,
}: {
  directories: Pick<Directory, 'id' | 'name'>[];
  onRetry: (id: string) => void;
}) {
  const { t } = useTranslation();
  const progressById = useImageStore(state => state.directoryProgress);
  const paused = useImageStore(state => state.backgroundIndexingPaused);
  const queued = useLibraryActivityStore(state => state.queuedDirectories);
  const activeDirectory = useLibraryActivityStore(state => state.activeDirectory);
  const failures = useLibraryActivityStore(state => state.failures);
  const order = new Map(queued.map((id, index) => [id, index]));
  const rows = directories.map(directory => ({
    directory,
    progress: progressById[directory.id],
    waiting: order.has(directory.id) || activeDirectory === directory.id,
    failure: failures[directory.id],
  })).filter(row => row.progress || row.waiting || row.failure)
    .sort((a, b) =>
      Number(Boolean(b.progress)) - Number(Boolean(a.progress)) ||
      (order.get(a.directory.id) ?? queued.length) - (order.get(b.directory.id) ?? queued.length));
  if (rows.length === 0) return null;

  const shortStatus = (row: typeof rows[number]) => {
    const { progress, waiting, failure } = row;
    if (failure && !waiting && !progress) return t('libraryFolders.activityFailed');
    if (paused && waiting && progress?.phase !== 'saving') return t('libraryFolders.activityPaused');
    if (progress?.phase) return t(phases[progress.phase]);
    if (progress) {
      return progress.source === 'watcher' && progress.total > 0 && progress.current >= progress.total
        ? t('libraryFolders.savingShort')
        : t('libraryFolders.activityIndexing');
    }
    return t('libraryFolders.activityQueued');
  };
  const current = rows.find(row => row.progress) ?? rows[0];
  const failedCount = rows.filter(row => row.failure && !row.waiting && !row.progress).length;

  return (
    <section aria-label={t('libraryFolders.activity')} className="shrink-0 border-b border-blue-500/20 bg-blue-500/10 px-4 py-2 text-sm">
      <div className="flex items-start gap-3">
        <details className="min-w-0 flex-1">
          <summary className="cursor-pointer text-blue-200">
            <span className="font-medium">{t('libraryFolders.activity')}</span>
            <span role="status" className="ml-2">
              {current.directory.name} · {shortStatus(current)}
              {current.progress && current.progress.total > 0 &&
                <span> · {current.progress.current.toLocaleString()} / {current.progress.total.toLocaleString()}</span>}
              {queued.length > 0 && <span> · {t('libraryFolders.activityQueueCount', { count: queued.length })}</span>}
              {failedCount > 0 && <span className="text-amber-300"> · {t('libraryFolders.activityFailureCount', { count: failedCount })}</span>}
            </span>
          </summary>
          <ul className="mt-2 max-h-56 space-y-2 overflow-y-auto pl-4">
            {rows.map(row => (
              <li key={row.directory.id} className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="break-words">
                    {row.directory.name} · {shortStatus(row)}
                    {row.progress && row.progress.total > 0 &&
                      <span> · {row.progress.current.toLocaleString()} / {row.progress.total.toLocaleString()}</span>}
                  </div>
                  {row.failure && <p className="break-words text-amber-200">{row.failure}</p>}
                </div>
                {row.failure && !row.waiting && !row.progress && (
                  <button
                    type="button"
                    className="ui-btn"
                    onClick={() => onRetry(row.directory.id)}
                    aria-label={t('libraryFolders.retryDirectory', { name: row.directory.name })}
                  >
                    {t('libraryFolders.retryDataLoad')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
        {(queued.length > 0 || activeDirectory) && (
          <button type="button" className="ui-btn" onClick={() => useImageStore.setState({ backgroundIndexingPaused: !paused })}>
            {t(paused ? 'libraryFolders.resumeBackground' : 'libraryFolders.pauseBackground')}
          </button>
        )}
      </div>
    </section>
  );
}
