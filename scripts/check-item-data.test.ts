import { describe, expect, test } from "vitest";
import { checkDataFile } from "./check-item-data.ts";

const FILE_PATH = "test.json";

const ITEM = {
  act: 1,
  description: "Found in a chest.",
  flag: "hasRelic",
  icon: "icons/relic.png",
  id: "relic",
  label: "Relic",
  link: "https://hollowknight.wiki/w/Relic",
  type: "flag",
} as const;

function getDataFile(items: readonly unknown[]) {
  return {
    $schema: "./data.schema.json",
    categories: [
      {
        items,
        label: "Relics",
      },
    ],
  };
}

/** Checks a file with one item, with some of the fields of `ITEM` replaced. */
function checkItem(overrides: Readonly<Record<string, unknown>>) {
  return checkDataFile(
    getDataFile([
      {
        ...ITEM,
        ...overrides,
      },
    ]),
    FILE_PATH,
  );
}

describe("checkDataFile", () => {
  test("returns the items of a valid file", () => {
    expect(checkDataFile(getDataFile([ITEM]), FILE_PATH)).toStrictEqual([ITEM]);
  });

  test("throws for a file that does not match the schema", () => {
    expect(() => checkItem({ act: 4 })).toThrow(
      "does not match the data schema",
    );
  });

  test("throws for whitespace around a value", () => {
    expect(() => checkItem({ label: "Relic " })).toThrow(
      'Property "categories.0.items.0.label" has leading',
    );
  });

  test("throws for a description that does not end with a period", () => {
    expect(() => checkItem({ description: "Found in a chest" })).toThrow(
      "does not end with a period",
    );
  });

  test("throws for a description that is not a string", () => {
    expect(() => checkItem({ description: 1 })).toThrow(
      'Property "categories.0.items.0.description" is not a string',
    );
  });

  test("throws for an ID that is used twice", () => {
    expect(() => checkDataFile(getDataFile([ITEM, ITEM]), FILE_PATH)).toThrow(
      'Duplicate item ID "relic"',
    );
  });
});
