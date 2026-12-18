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

/** Converts a slug such as "silk-hearts" to "Silk Hearts". */
export function formatSlug(slug: string): string {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Matches a substring, or for patterns of 3 or more characters, the characters of the pattern in
 * order within a short span of the text. `pattern` must already be in lower case.
 */
export function fuzzyMatch(text: string, pattern: string): boolean {
  const t = text.toLowerCase();

  // Always prefer substring match first.
  if (t.includes(pattern)) {
    return true;
  }

  // Only allow fuzzy for patterns of 3+ chars to avoid noise.
  if (pattern.length < 3) {
    return false;
  }

  let pi = 0;
  let firstMatch = -1;
  let lastMatch = -1;
  for (let ti = 0; ti < t.length && pi < pattern.length; ti++) {
    if (t[ti] !== pattern[pi]) {
      continue;
    }

    if (firstMatch === -1) {
      firstMatch = ti;
    }
    lastMatch = ti;
    pi++;
  }
  if (pi < pattern.length) {
    return false;
  }

  const spanRatio = (lastMatch - firstMatch + 1) / t.length;
  return spanRatio < 0.5;
}
