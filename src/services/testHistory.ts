import { openDB } from "idb";
import type { TestRecord } from "../domain/testReport";
const database = () =>
  openDB("escape-studio-test-history", 1, {
    upgrade(db) {
      const store = db.createObjectStore("sessions", { keyPath: "id" });
      store.createIndex("project", "projectId");
    },
  });
export const reportOwner = () => {
  let id = sessionStorage.getItem("escape-report-owner");
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem("escape-report-owner", id);
  }
  return id;
};
let queue = Promise.resolve();
export function saveTestRecord(record: TestRecord) {
  const snapshot = structuredClone(record);
  const work = queue
    .catch(() => {})
    .then(async () => {
      const db = await database();
      const tx = db.transaction("sessions", "readwrite");
      const store = tx.objectStore("sessions");
      await store.put(snapshot);
      const records = (
        (await store
          .index("project")
          .getAll(snapshot.projectId)) as TestRecord[]
      )
        .filter((r) => r.result !== "running")
        .sort((a, b) => b.startedAt - a.startedAt);
      for (const old of records.slice(100)) await store.delete(old.id);
      await tx.done;
      db.close();
    });
  queue = work;
  return work;
}
export async function loadTestRecords(projectId: string) {
  await queue.catch(() => {});
  const db = await database();
  const tx = db.transaction("sessions", "readwrite"),
    store = tx.objectStore("sessions");
  const records = (await store
    .index("project")
    .getAll(projectId)) as TestRecord[];
  for (const r of records)
    if (
      r.result === "running" &&
      (r.owner === reportOwner() || Date.now() - r.updatedAt > 30000)
    ) {
      r.result = "interrupted";
      r.endedAt = r.updatedAt;
      await store.put(r);
    }
  await tx.done;
  db.close();
  return records.sort((a, b) => b.startedAt - a.startedAt);
}
export async function deleteTestRecord(id: string) {
  await queue.catch(() => {});
  const db = await database();
  await db.delete("sessions", id);
  db.close();
}
export async function saveImportedHistory(records: TestRecord[]) {
  if (!records.length) return;
  await queue.catch(() => {});
  const db = await database();
  const tx = db.transaction("sessions", "readwrite");
  try {
    for (const record of records) await tx.objectStore("sessions").add(record);
    await tx.done;
  } catch (error) {
    try { tx.abort(); } catch { /* Already aborted by IndexedDB. */ }
    await tx.done.catch(() => {});
    throw error;
  } finally { db.close(); }
}
export async function deleteProjectTestRecords(projectId: string) {
  await queue.catch(() => {});
  const db = await database();
  const tx = db.transaction("sessions", "readwrite"),
    store = tx.objectStore("sessions");
  for (const id of await store.index("project").getAllKeys(projectId))
    await store.delete(id);
  await tx.done;
  db.close();
}
