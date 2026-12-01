/**
 * The `major.minor.patch` a version starts with, as `git describe` names a build: `1.3.9`,
 * `v1.3.9`, or `1.3.9-2-gabc1234` a few commits past the tag. Null when it isn't one.
 */
export function parseVersion(value: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(value.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Whether `latest` is a later release than `current`; false when either isn't a version. */
export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return false;
}
