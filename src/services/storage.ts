import { openDB } from "idb";
import type { Project } from "../domain/types";
import { normalizeProject } from '../domain/scene';
const database = () =>
  openDB("escape-studio-v2", 1, {
    upgrade(db) {
      db.createObjectStore("workspace");
    },
  });
export async function loadProjects(): Promise<Project[]> {
  const db = await database();
  const data = (await db.get("workspace", "projects")) ?? [];
  if (
    !Array.isArray(data) ||
    data.some(
      (p) => p.schemaVersion !== 2 || !p.settings || !Array.isArray(p.rooms),
    )
  )
    throw new Error("本地数据版本或结构不受支持，未覆盖原始数据");
  return data.map(normalizeProject);
}
export async function saveProjects(projects: Project[]) {
  const db = await database();
  await db.put("workspace", projects, "projects");
}
export function downloadProjects(projects: Project[]) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(projects, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "escape-studio-backup.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
