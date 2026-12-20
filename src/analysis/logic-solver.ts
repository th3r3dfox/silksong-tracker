// Works out what the compiled logic can reach. Used by the tracker and by
// "scripts/compile-logic.ts".

import type { CompiledAlternative, CompiledLogic } from "./logic-schema.ts";

/** The logic, with what every solver of it needs, so that this is only worked out once. */
export interface IndexedLogic {
  readonly logic: CompiledLogic;
  readonly crestRequired: ReadonlySet<number>;

  /**
   * For each node, the rules that must be checked again when it becomes reachable: the rules that
   * name it, and every rule that needs a location, since a location can depend on any node.
   */
  readonly ruleDependents: ReadonlyArray<readonly number[]>;
}

export function indexLogic(logic: CompiledLogic): IndexedLogic {
  const dependents = logic.rules.map(() => new Set<number>());
  const locationRules = new Set<number>();
  for (const [ruleIndex, alternatives] of logic.rules.entries()) {
    for (const alternative of alternatives) {
      if (alternative.requiredLocations !== undefined) {
        locationRules.add(ruleIndex);
      }
      const symbols = [
        ...(alternative.allOf ?? []),
        ...(alternative.anyOf ?? []),
      ];
      for (const symbol of symbols) {
        // Only nodes can become reachable while solving: leaves are known from the start.
        if (symbol >= logic.leaves.length) {
          dependents[symbol - logic.leaves.length]?.add(ruleIndex);
        }
      }
    }
  }

  return {
    logic,
    crestRequired: new Set(logic.crestRequiredLeaves),
    ruleDependents: dependents.map((rules) => {
      for (const rule of locationRules) {
        rules.add(rule);
      }
      return [...rules];
    }),
  };
}

export class LogicSolver {
  private readonly logic: CompiledLogic;
  private readonly crestRequired: ReadonlySet<number>;
  private readonly counts: readonly number[];
  private readonly nodeValues: boolean[];
  private readonly hasCrest: boolean;
  private readonly hasSpear: boolean;
  private readonly reachableLocations = new Map<string, boolean>();

  /** `counts` has how many of each leaf are had, in the order of the leaves of the logic. */
  constructor(
    { logic, crestRequired, ruleDependents }: IndexedLogic,
    counts: readonly number[],
  ) {
    this.logic = logic;
    this.crestRequired = crestRequired;
    this.counts = counts;
    this.hasCrest = logic.crestLeaves.some(
      (symbol) => this.getCount(symbol) > 0,
    );
    this.hasSpear =
      this.getCount(logic.silkspearLeaf) > 0
      && logic.silkspearCrestLeaves.some((symbol) => this.getCount(symbol) > 0);
    this.nodeValues = logic.rules.map(() => false);
    this.solveNodes(ruleDependents);
  }

  /**
   * Finds the least fixed point: every rule is checked once, then only the rules that depend on a
   * node that has just been marked are checked again.
   */
  private solveNodes(ruleDependents: IndexedLogic["ruleDependents"]) {
    const { rules } = this.logic;
    const queue = rules.map((_alternatives, index) => index);
    const queued = rules.map(() => true);
    for (let index = queue.pop(); index !== undefined; index = queue.pop()) {
      queued[index] = false;
      const alternatives = rules[index] ?? [];
      if (
        this.nodeValues[index] === true
        || alternatives.every((alternative) => !this.isMet(alternative, []))
      ) {
        continue;
      }

      this.nodeValues[index] = true;
      const dependents = ruleDependents[index] ?? [];
      for (const dependent of dependents) {
        if (queued[dependent] === true || this.nodeValues[dependent] === true) {
          continue;
        }

        queued[dependent] = true;
        queue.push(dependent);
      }
    }
  }

  private getCount(symbol: number): number {
    return this.counts[symbol] ?? 0;
  }

  private has(symbol: number): boolean {
    if (symbol < 0) {
      return true;
    }
    if (symbol >= this.logic.leaves.length) {
      return this.nodeValues[symbol - this.logic.leaves.length] === true;
    }
    return (
      this.getCount(symbol) > 0
      && (this.hasCrest || !this.crestRequired.has(symbol))
    );
  }

  private isMet(
    alternative: CompiledAlternative,
    locationStack: readonly string[],
  ): boolean {
    if (alternative.requireCrest === true && !this.hasCrest) {
      return false;
    }
    if (alternative.requireSpear === true && !this.hasSpear) {
      return false;
    }
    if (alternative.allOf?.some((symbol) => !this.has(symbol)) === true) {
      return false;
    }
    if (
      alternative.anyOf !== undefined
      || alternative.minimumAnyOf !== undefined
    ) {
      const met = (alternative.anyOf ?? []).filter((symbol) =>
        this.has(symbol),
      ).length;
      if (met < (alternative.minimumAnyOf ?? 1)) {
        return false;
      }
    }
    const countsMet = (alternative.itemCounts ?? []).every(
      ([symbols, minimum]) =>
        symbols.reduce((sum, symbol) => sum + this.getCount(symbol), 0)
        >= minimum,
    );
    return (
      countsMet
      && (alternative.requiredLocations ?? []).every((name) =>
        this.checkLocation(name, locationStack),
      )
    );
  }

  private checkLocation(
    name: string,
    locationStack: readonly string[],
  ): boolean {
    if (locationStack.includes(name)) {
      return false;
    }
    const alternatives = this.logic.locations[name] ?? [];
    const stack = [...locationStack, name];
    return alternatives.some((alternative) => this.isMet(alternative, stack));
  }

  /** Only called once the nodes are solved, so the result can be cached. */
  isLocationReachable(name: string): boolean {
    let reachable = this.reachableLocations.get(name);
    if (reachable === undefined) {
      reachable = this.checkLocation(name, []);
      this.reachableLocations.set(name, reachable);
    }
    return reachable;
  }

  isRoomReachable(scene: string): boolean | undefined {
    const nodes = this.logic.rooms[scene];
    return nodes === undefined
      ? undefined
      : nodes.some((symbol) => this.has(symbol));
  }
}
