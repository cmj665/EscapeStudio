import { create } from "zustand";
import type { Project } from "../domain/types";
import { useWorkspace } from "./useWorkspace";
type History = {
  past: Project[];
  future: Project[];
  projectId?: string;
  commit: (id: string, change: (p: Project) => Project) => void;
  undo: (id: string) => void;
  redo: (id: string) => void;
  canUndo: (id: string) => boolean;
  canRedo: (id: string) => boolean;
};
export const useHistory = create<History>((set, get) => ({
  past: [],
  future: [],
  commit: (id, change) => {
    const old = useWorkspace.getState().projects.find((p) => p.id === id);
    if (!old) return;
    const next = change(old);
    if (JSON.stringify(next) === JSON.stringify(old)) return;
    const active = get().projectId === id;
    set({
      projectId: id,
      past: [...(active ? get().past : []), structuredClone(old)].slice(-60),
      future: [],
    });
    useWorkspace
      .getState()
      .put({ ...next, updatedAt: new Date().toISOString() });
  },
  undo: (id) => {
    const s = get(),
      old = useWorkspace.getState().projects.find((p) => p.id === id);
    if (s.projectId !== id || !old || !s.past.length) return;
    const previous = s.past.at(-1)!;
    set({
      past: s.past.slice(0, -1),
      future: [structuredClone(old), ...s.future],
    });
    useWorkspace
      .getState()
      .put({ ...previous, updatedAt: new Date().toISOString() });
  },
  redo: (id) => {
    const s = get(),
      old = useWorkspace.getState().projects.find((p) => p.id === id);
    if (s.projectId !== id || !old || !s.future.length) return;
    const [next, ...future] = s.future;
    set({ past: [...s.past, structuredClone(old)], future });
    useWorkspace
      .getState()
      .put({ ...next, updatedAt: new Date().toISOString() });
  },
  canUndo: (id) => get().projectId === id && get().past.length > 0,
  canRedo: (id) => get().projectId === id && get().future.length > 0,
}));
export function editableTarget(target: EventTarget | null) {
  const e = target as HTMLElement | null;
  return (
    !!e &&
    (!!e.closest('input,textarea,select,[contenteditable="true"]') ||
      e.isContentEditable)
  );
}
