/** Runs a promise without waiting for it, logging the error if it rejects. */
export function runInBackground(
  promise: Promise<unknown>,
  context: string,
): void {
  // Awaiting would make the caller wait, which is what this function avoids.
  // eslint-disable-next-line unicorn/prefer-await
  promise.catch((error: unknown) => {
    console.error(`${context}:`, error);
  });
}
