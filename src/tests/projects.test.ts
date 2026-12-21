import { describe, it, expect } from "vitest";
import {
  createProject,
  duplicateProject,
  validateSettings,
  progress,
} from "../domain/projects";
describe("项目领域约束", () => {
  it("允许草稿，但空名称不能完成", () => {
    const p = createProject();
    expect(validateSettings(p).name).toBeTruthy();
    expect(progress(p)).toBe(0);
  });
  it("人数上下限和隐藏 NPC 校验", () => {
    const p = createProject(true);
    p.settings.minPlayers = 8;
    expect(validateSettings(p).maxPlayers).toBeTruthy();
    p.settings.minPlayers = 4;
    p.settings.npcCount = 0;
    expect(validateSettings(p).npcCount).toBeUndefined();
    p.settings.npc = true;
    expect(validateSettings(p).npcCount).toBeTruthy();
  });
  it("条件主题和预算校验", () => {
    const p = createProject(true);
    p.settings.theme = "自定义";
    p.settings.budget = -1;
    expect(validateSettings(p)).toHaveProperty("customTheme");
    expect(validateSettings(p)).toHaveProperty("budget");
  });
  it("复制重映射实体引用而不修改文本和原项目", () => {
    const p = createProject(true);
    p.rooms = [
      {
        id: "room",
        projectId: p.id,
        name: "room",
        width: 5,
        depth: 6,
        height: 2.8,
        spawn: { x: 1, y: 1.6, z: 1, yaw: 0 },
      },
    ];
    p.entryRoomId = "room";
    p.nodes = [
      {
        id: "node",
        projectId: p.id,
        type: "room",
        entityId: "room",
        position: { x: 0, y: 0 },
        gate: "ALL",
      },
    ];
    p.edges = [{ id: "edge", source: "node", target: "node" }];
    const c = duplicateProject(p);
    expect(c.id).not.toBe(p.id);
    expect(c.entryRoomId).toBe(c.rooms[0].id);
    expect(c.rooms[0].projectId).toBe(c.id);
    expect(c.nodes[0].entityId).toBe(c.rooms[0].id);
    expect(c.edges[0].source).toBe(c.nodes[0].id);
    expect(c.rooms[0].name).toBe("room");
    expect(p.rooms[0].id).toBe("room");
  });
});
