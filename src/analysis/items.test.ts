import { describe, expect, test } from "vitest";
import { ALL_ITEMS, getItemKey, migrateManualKey } from "./items.ts";

describe("migrateManualKey", () => {
  test("drops the label from old keys", () => {
    expect(migrateManualKey("quest:a_vassal_lost:A Vassal Lost")).toBe(
      "quest:a_vassal_lost",
    );
  });

  test("keeps a label that contains a colon out of the key", () => {
    expect(migrateManualKey("flag:some-id:Label: With Colon")).toBe(
      "flag:some-id",
    );
  });

  test("leaves new keys unchanged", () => {
    expect(migrateManualKey("journal:lace")).toBe("journal:lace");
  });

  test("maps the keys of renamed items to their new IDs", () => {
    expect(migrateManualKey("flag:map-halls:Choral Chambers Map #2")).toBe(
      "flag:map-halls-2",
    );
  });

  test("maps the keys of misspelled IDs, with or without a label", () => {
    expect(
      migrateManualKey("quest:delivery-songclade-supplies:Songclave Supplies"),
    ).toBe("quest:delivery-songclave-supplies");
    expect(
      migrateManualKey("quest:delivery-songclade-supplies:Fleatopia Supplies"),
    ).toBe("quest:delivery-fleatopia-supplies");
    expect(migrateManualKey("sceneVisited:scene-farfields-umnrella")).toBe(
      "sceneVisited:scene-farfields-umbrella",
    );
  });

  test("maps the Shardillard kills to their new type", () => {
    expect(migrateManualKey("sceneBool:Shardillard_1:Kill #1")).toBe(
      "sceneInt:Shardillard_1",
    );
    expect(migrateManualKey("sceneBool:Shardillard_2")).toBe(
      "sceneInt:Shardillard_2",
    );
  });

  test("maps the Silk Hearts to their new type", () => {
    expect(migrateManualKey("sceneVisited:silk-heart-1:Silk Heart #1")).toBe(
      "anyOf:silk-heart-1",
    );
    expect(migrateManualKey("sceneVisited:silk-heart-3")).toBe(
      "anyOf:silk-heart-3",
    );
  });

  test("maps the boss and key items to their new types", () => {
    expect(migrateManualKey("key:key-white:White Key")).toBe("anyOf:key-white");
    expect(migrateManualKey("key:key-gate")).toBe("flag:key-gate");
    expect(migrateManualKey("boss:lace")).toBe("flag:lace");
  });

  test("every renamed key points to an existing item", () => {
    const keys = new Set(ALL_ITEMS.map((item) => getItemKey(item)));
    for (const oldKey of [
      "flag:map-halls:Choral Chambers Map #1",
      "flag:map-halls:Choral Chambers Map #2",
      "flag:lost-flea-27:Lost Flea #25",
      "tool:blue-druids-eye:Druid's Eyes",
      "sceneVisited:scene-dock-boneeast04b:Bellway #8",
      "quest:delivery-songclade-supplies:Fleatopia Supplies",
      "quest:delivery-songclade-supplies",
      "sceneVisited:scene-bone-atlas",
      "sceneVisited:scene-cradle-tub-hub",
      "sceneVisited:scene-farfields-umnrella",
    ]) {
      expect(keys.has(migrateManualKey(oldKey))).toBe(true);
    }
  });
});
