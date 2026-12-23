import { create } from 'zustand';

type LibraryActivityState = {
  queuedDirectories: string[];
  activeDirectory: string | null;
  failures: Record<string, string>;
  enqueue: (ids: string[]) => void;
  takeNext: () => string | undefined;
  finish: () => void;
  recordFailure: (id: string, error: unknown) => void;
  clearFailure: (id: string) => void;
  removeDirectory: (id: string) => void;
};

export const useLibraryActivityStore = create<LibraryActivityState>((set, get) => ({
  queuedDirectories: [],
  activeDirectory: null,
  failures: {},
  enqueue: ids => set(state => ({
    queuedDirectories: [...new Set([...state.queuedDirectories, ...ids])]
      .filter(id => id !== state.activeDirectory),
  })),
  takeNext: () => {
    const [id, ...remaining] = get().queuedDirectories;
    if (id !== undefined) set({ queuedDirectories: remaining, activeDirectory: id });
    return id;
  },
  finish: () => set({ activeDirectory: null }),
  recordFailure: (id, error) => set(state => ({
    failures: { ...state.failures, [id]: error instanceof Error ? error.message : String(error) },
  })),
  clearFailure: id => set(state => {
    if (!Object.hasOwn(state.failures, id)) return state;
    const failures = { ...state.failures };
    delete failures[id];
    return { failures };
  }),
  removeDirectory: id => {
    set(state => ({ queuedDirectories: state.queuedDirectories.filter(entry => entry !== id) }));
    get().clearFailure(id);
  },
}));
