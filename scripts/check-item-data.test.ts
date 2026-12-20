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

describe("checkDataFile", () => {
  test("returns the items of a valid file", () => {
    expect(checkDataFile(getDataFile([ITEM]), FILE_PATH)).toStrictEqual([ITEM]);
  });

  test("throws for a file that does not match the schema", () => {
    expect(() =>
      checkDataFile(
        getDataFile([
          {
            ...ITEM,
            act: 4,
          },
        ]),
        FILE_PATH,
      ),
    ).toThrow("does not match the data schema");
  });

  test("throws for whitespace around a value", () => {
    expect(() =>
      checkDataFile(
        getDataFile([
          {
            ...ITEM,
            label: "Relic ",
          },
        ]),
        FILE_PATH,
      ),
    ).toThrow('Property "categories.0.items.0.label" has leading');
  });

  test("throws for a description that does not end with a period", () => {
    expect(() =>
      checkDataFile(
        getDataFile([
          {
            ...ITEM,
            description: "Found in a chest",
          },
        ]),
        FILE_PATH,
      ),
    ).toThrow("does not end with a period");
  });

  test("throws for a description that is not a string", () => {
    expect(() =>
      checkDataFile(
        getDataFile([
          {
            ...ITEM,
            description: 1,
          },
        ]),
        FILE_PATH,
      ),
    ).toThrow('Property "categories.0.items.0.description" is not a string');
  });

  test("throws for an ID that is used twice", () => {
    expect(() => checkDataFile(getDataFile([ITEM, ITEM]), FILE_PATH)).toThrow(
      'Duplicate item ID "relic"',
    );
  });
});
