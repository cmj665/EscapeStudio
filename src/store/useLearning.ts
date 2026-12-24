import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { LessonEvidence } from "../domain/tutorial";

export type TourKind =
  "basic" | "space" | "logic" | "mechanism" | "check" | "test";
interface Tour {
  kind: TourKind;
  projectId: string;
  index: number;
  paused: boolean;
}
export interface Walkthrough {
  step: string;
  status: "active" | "paused" | "closed" | "finished";
  skipped: string[];
  evidence: Record<string, string>;
  review?: boolean;
}
interface LearningState {
  welcomed: boolean;
  disabled: boolean;
  learned: TourKind[];
  tour?: Tour;
  lessons: Record<string, LessonEvidence>;
  currentLesson?: string;
  firstWalkthroughStarted: boolean;
  activeWalkthrough?: string;
  walkthroughs: Record<string, Walkthrough>;
  startWalkthrough: (id: string, first?: boolean) => void;
  updateWalkthrough: (id: string, patch: Partial<Walkthrough>) => void;
  recordWalkthrough: (id: string, key: string, value?: string) => void;
  welcome: () => void;
  startTour: (kind: TourKind, projectId: string) => void;
  setStep: (index: number) => void;
  pause: () => void;
  resume: () => void;
  close: () => void;
  complete: () => void;
  startLesson: (id: string) => void;
  skipTask: (id: string, index: number) => void;
  check: (id: string, version: string) => void;
  play: (id: string) => void;
}
const updateLesson = (
  s: LearningState,
  id: string,
  patch: Partial<LessonEvidence>,
) =>
  s.lessons[id]
    ? { lessons: { ...s.lessons, [id]: { ...s.lessons[id], ...patch } } }
    : {};
export const useLearning = create<LearningState>()(
  persist(
    (set) => ({
      welcomed: false,
      disabled: false,
      learned: [],
      lessons: {},
      firstWalkthroughStarted: false,
      walkthroughs: {},
      startWalkthrough: (id, first) =>
        set((s) => ({
          firstWalkthroughStarted: s.firstWalkthroughStarted || !!first,
          welcomed: true,
          activeWalkthrough: id,
          tour: undefined,
          walkthroughs: {
            ...s.walkthroughs,
            [id]: { step: "name", status: "active", skipped: [], evidence: {} },
          },
          lessons: { ...s.lessons, [id]: s.lessons[id] ?? { skipped: [] } },
        })),
      updateWalkthrough: (id, patch) =>
        set((s) => {
          const current = s.walkthroughs[id];
          if (!current) return {};
          return {
            ...(patch.status === "active"
              ? { activeWalkthrough: id, tour: undefined }
              : {}),
            walkthroughs: { ...s.walkthroughs, [id]: { ...current, ...patch } },
          };
        }),
      recordWalkthrough: (id, key, value = "yes") =>
        set((s) => {
          const current = s.walkthroughs[id];
          if (
            s.activeWalkthrough !== id ||
            current?.status !== "active" ||
            current.evidence[key] === value
          )
            return {};
          return {
            walkthroughs: {
              ...s.walkthroughs,
              [id]: {
                ...current,
                evidence: { ...current.evidence, [key]: value },
              },
            },
          };
        }),
      welcome: () => set({ welcomed: true }),
      startTour: (kind, projectId) =>
        set((s) => ({
          tour: { kind, projectId, index: 0, paused: false },
          disabled: false,
          welcomed: true,
          walkthroughs:
            s.activeWalkthrough &&
            s.walkthroughs[s.activeWalkthrough]?.status === "active"
              ? {
                  ...s.walkthroughs,
                  [s.activeWalkthrough]: {
                    ...s.walkthroughs[s.activeWalkthrough],
                    status: "paused",
                  },
                }
              : s.walkthroughs,
        })),
      setStep: (index) =>
        set((s) => (s.tour ? { tour: { ...s.tour, index } } : {})),
      pause: () =>
        set((s) => (s.tour ? { tour: { ...s.tour, paused: true } } : {})),
      resume: () =>
        set((s) => (s.tour ? { tour: { ...s.tour, paused: false } } : {})),
      close: () => set({ tour: undefined, disabled: true }),
      complete: () =>
        set((s) => ({
          learned: s.tour
            ? [...new Set([...s.learned, s.tour.kind])]
            : s.learned,
          tour: undefined,
        })),
      startLesson: (id) =>
        set((s) => ({
          welcomed: true,
          currentLesson: id,
          lessons: { ...s.lessons, [id]: s.lessons[id] ?? { skipped: [] } },
        })),
      skipTask: (id, index) =>
        set((s) =>
          updateLesson(s, id, {
            skipped: [...new Set([...(s.lessons[id]?.skipped ?? []), index])],
          }),
        ),
      check: (id, version) =>
        set((s) => updateLesson(s, id, { checked: version })),
      play: (id) => set((s) => updateLesson(s, id, { played: true })),
    }),
    { name: "escape-studio-learning-v1" },
  ),
);
