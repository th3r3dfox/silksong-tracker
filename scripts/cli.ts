import type { ParseArgsOptionsConfig } from "node:util";
import { parseArgs } from "node:util";

function getErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }

  return error.cause === undefined
    ? error.message
    : `${error.message}\n${getErrorMessage(error.cause)}`;
}

/** Runs the main function of a script, and prints its error, if any, without a stack trace. */
export async function runScript(
  main: () => Promise<void> | void,
): Promise<void> {
  try {
    await main();
  } catch (error) {
    console.error(getErrorMessage(error));
    process.exitCode = 1;
  }
}

type Strings<
  Count extends number,
  Result extends readonly string[] = [],
> = Result["length"] extends Count
  ? Result
  : Strings<Count, [...Result, string]>;

/**
 * Parses the options of a script, and throws the usage unless it has exactly `positionalCount`
 * positional arguments.
 */
export function parseCommandLine<
  const Options extends ParseArgsOptionsConfig,
  const Count extends number,
>(
  usage: string,
  positionalCount: Count,
  options: Options,
): {
  readonly positionals: Strings<Count>;
  readonly values: ReturnType<
    typeof parseArgs<{
      options: Options;
      allowPositionals: true;
    }>
  >["values"];
} {
  const { values, positionals } = parseArgs({
    options,
    allowPositionals: true,
  });
  if (positionals.length !== positionalCount) {
    throw new Error(usage);
  }

  return {
    // The length was checked above.
    positionals: positionals as unknown as Strings<Count>,
    values,
  };
}
