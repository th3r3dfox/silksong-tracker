/** Helper function to lower case a string, replace all whitespace with a single space, and trim. */
export function normalizeString(string: string): string {
  return string.toLowerCase().replaceAll(/\s+/gv, " ").trim();
}

/**
 * Helper function to trim a string, replace all whitespace with a single underscore, and replace
 * all characters that are not letters/numbers/periods with underscores.
 */
export function normalizeStringWithUnderscores(string: string): string {
  return string
    .trim()
    .replaceAll(/\s+/gv, "_")
    .replaceAll(/[^\w.]/gv, "_");
}

/** Escapes text for use inside HTML, including inside double-quoted attributes. */
export function escapeHTML(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Creates an HTML ID for a heading from its label. If the ID is already taken, a number is added
 * (e.g. "section-bosses-2"), since a category can have the same name as its group.
 */
export function createHeadingId(
  label: string,
  usedIds: ReadonlySet<string>,
): string {
  const cleanId = label
    .toLowerCase()
    .replaceAll(/\s+/gv, "-")
    .replaceAll(/[^\w\-]/gv, "");
  const baseId = `section-${cleanId}`;

  let id = baseId;
  for (let i = 2; usedIds.has(id); i++) {
    id = `${baseId}-${i}`;
  }

  return id;
}
