// Folds the parts of the randomizer logic that are always or never met, such as its options and
// tricks, into constants.

import type {
  ItemCount,
  LogicSource,
  SourceAlternative,
  SourceGroups,
} from "./logic-source.ts";

/** Options that the save decides, so they must not be folded into constants. */
const SAVE_OPTIONS: ReadonlySet<string> = new Set([
  "Option: Steel Soul Off",
  "Option: Steel Soul On",
]);

const FORCED_OFF_PREFIXES = [
  "Technique:",
  "Option: Proficient",
  "Option: Elite Ball Knowledge",
  "Option: Flea Brew Jump Logic",
  "Option: Bellshrinesanity On",
  "Option: Entrance Randomizer On",
] as const;

/** A requirement after constant folding, still using names. */
export interface FoldedAlternative {
  readonly allOf: readonly string[];
  readonly anyOf: readonly string[];
  readonly minimumAnyOf: number;
  readonly requiredLocations: readonly string[];
  readonly itemCounts: ReadonlyArray<Readonly<ItemCount>>;
  readonly requireCrest: boolean;
  readonly requireSpear: boolean;
}

const ALWAYS_TRUE = {
  allOf: [],
  anyOf: [],
  minimumAnyOf: 1,
  requiredLocations: [],
  itemCounts: [],
  requireCrest: false,
  requireSpear: false,
} as const satisfies FoldedAlternative;

function getForcedConstant(name: string, alternativeCount: number) {
  if (SAVE_OPTIONS.has(name)) {
    return undefined;
  }
  if (FORCED_OFF_PREFIXES.some((prefix) => name.startsWith(prefix))) {
    return false;
  }
  return name.startsWith("Option:") ? alternativeCount > 0 : undefined;
}

function isAlwaysTrue(alternative: FoldedAlternative): boolean {
  return (
    !alternative.requireCrest
    && !alternative.requireSpear
    && alternative.allOf.length === 0
    && alternative.anyOf.length === 0
    && alternative.requiredLocations.length === 0
    && alternative.itemCounts.length === 0
  );
}

export class FoldedLogic {
  private readonly abstractRequirements: SourceGroups;
  private readonly locationRequirements: SourceGroups;
  private readonly constants = new Map<string, boolean>();
  private readonly graph = new Map<string, readonly FoldedAlternative[]>();

  constructor({ logic }: Pick<LogicSource, "logic">) {
    this.abstractRequirements = logic.abstract_requirements;
    this.locationRequirements = logic.requirements;

    for (const [name, group] of Object.entries(this.abstractRequirements)) {
      const constant = getForcedConstant(name, group.alternatives.length);
      if (constant !== undefined) {
        this.constants.set(name, constant);
      }
    }

    let changed = true;
    while (changed) {
      changed = false;
      for (const [name, group] of Object.entries(this.abstractRequirements)) {
        if (this.constants.has(name) || SAVE_OPTIONS.has(name)) {
          continue;
        }
        const result = this.foldGroup(group.alternatives);
        if (typeof result !== "boolean") {
          continue;
        }

        this.constants.set(name, result);
        changed = true;
      }
    }

    for (const [name, group] of Object.entries(this.abstractRequirements)) {
      if (this.constants.has(name) || SAVE_OPTIONS.has(name)) {
        continue;
      }
      const result = this.foldGroup(group.alternatives);
      if (typeof result !== "boolean") {
        this.graph.set(name, result);
      }
    }
  }

  private foldAllOf(names: readonly string[]): readonly string[] | undefined {
    const allOf: string[] = [];
    for (const name of names) {
      const constant = this.constants.get(name);
      if (constant === false) {
        return undefined;
      }
      if (constant === undefined) {
        allOf.push(name);
      }
    }
    return allOf;
  }

  /** Returns undefined if the alternative can never be met. */
  private foldAlternative(
    alternative: SourceAlternative,
  ): FoldedAlternative | undefined {
    if ((alternative.minimum_skip_tier ?? 0) > 0) {
      return undefined;
    }
    const allOf = this.foldAllOf(alternative.all_of ?? []);
    if (allOf === undefined) {
      return undefined;
    }

    const anyOfNames = [...new Set(alternative.any_of)];
    let anyOf: readonly string[] = [];
    let minimumAnyOf = 1;
    if (anyOfNames.length > 0) {
      const alwaysTrue = anyOfNames.filter(
        (name) => this.constants.get(name) === true,
      );
      const unknown = anyOfNames.filter((name) => !this.constants.has(name));
      const needed = (alternative.minimum_any_of ?? 1) - alwaysTrue.length;
      if (unknown.length < needed) {
        return undefined;
      }
      if (needed > 0) {
        anyOf = unknown;
        minimumAnyOf = needed;
      }
    }

    return {
      allOf,
      anyOf,
      minimumAnyOf,
      requiredLocations: alternative.required_locations ?? [],
      itemCounts: alternative.item_counts ?? [],
      requireCrest: alternative.require_any_crest ?? false,
      requireSpear: alternative.require_silk_spear ?? false,
    };
  }

  /** Returns true or false for a constant group, otherwise the folded alternatives. */
  private foldGroup(
    alternatives: readonly SourceAlternative[],
  ): readonly FoldedAlternative[] | boolean {
    const folded: FoldedAlternative[] = [];
    for (const alternative of alternatives) {
      const result = this.foldAlternative(alternative);
      if (result === undefined) {
        continue;
      }
      if (isAlwaysTrue(result)) {
        return true;
      }
      folded.push(result);
    }

    return folded.length === 0 ? false : folded;
  }

  getConstant(name: string): boolean | undefined {
    return this.constants.get(name);
  }

  getNode(name: string): readonly FoldedAlternative[] | undefined {
    return this.graph.get(name);
  }

  isNode(name: string): boolean {
    return this.graph.has(name);
  }

  hasLocation(name: string): boolean {
    return this.locationRequirements[name] !== undefined;
  }

  getNodes(): ReadonlyMap<string, readonly FoldedAlternative[]> {
    return this.graph;
  }

  getLocation(name: string): readonly FoldedAlternative[] {
    const group = this.locationRequirements[name];
    if (group === undefined) {
      return [];
    }
    const result = this.foldGroup(group.alternatives);
    if (typeof result === "boolean") {
      return result ? [ALWAYS_TRUE] : [];
    }
    return result;
  }
}
