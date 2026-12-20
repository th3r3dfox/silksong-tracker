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
