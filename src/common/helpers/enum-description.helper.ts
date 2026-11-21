/**
 * Builds the description of an enum property: an introduction followed by one
 * line per value. Taking a Record keyed by the enum makes the compiler flag a
 * value without description, so the docs cannot fall behind the enum.
 */
export function describeEnum<T extends string>(
  intro: string,
  descriptions: Readonly<Record<T, string>>,
): string {
  const lines = (Object.entries(descriptions) as [T, string][]).map(
    ([value, description]) => `- \`${value}\`: ${description}`,
  );
  return `${intro}\n\n${lines.join('\n')}`;
}
