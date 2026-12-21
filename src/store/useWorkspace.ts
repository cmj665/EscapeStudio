import { create } from "zustand";
import type { Project } from "../domain/types";
import { loadProjects, saveProjects } from "../services/storage";
interface State {
  projects: Project[];
  ready: boolean;
  status: string;
  error: string;
  init: () => Promise<void>;
  put: (p: Project) => void;
  remove: (id: string) => void;
  flush: () => Promise<boolean>;
}
let timer: ReturnType<typeof setTimeout>;
let revision = 0;
let queue = Promise.resolve();
export const useWorkspace = create<State>((set, get) => ({
  projects: [],
  ready: false,
  status: "正在读取",
  error: "",
  init: async () => {
    try {
      set({
        projects: await loadProjects(),
        ready: true,
        status: "已保存到本机",
      });
    } catch (e) {
      set({ error: String(e), status: "读取失败" });
    }
  },
  put: (p) => {
    revision++;
    set({
      projects: [p, ...get().projects.filter((x) => x.id !== p.id)],
      status: "等待保存",
    });
    clearTimeout(timer);
    timer = setTimeout(() => void get().flush(), 500);
  },
  remove: (id) => {
    revision++;
    set({
      projects: get().projects.filter((p) => p.id !== id),
      status: "等待保存",
    });
    clearTimeout(timer);
    void get().flush();
  },
  flush: async () => {
    clearTimeout(timer);
    const version = revision;
    const snapshot = get().projects;
    set({ status: "保存中…" });
    let ok = true;
    queue = queue
      .catch(() => {})
      .then(async () => {
        try {
          await saveProjects(snapshot);
          if (version === revision) set({ status: "已保存到本机", error: "" });
        } catch (e) {
          ok = false;
          set({ status: "保存失败", error: String(e) });
        }
      });
    await queue;
    return ok;
  },
}));
