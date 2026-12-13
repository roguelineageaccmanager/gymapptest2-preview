// Comparing app versions and Android release titles for the update checks.
function versionParts(value) {
  if (typeof value !== 'string' || !/^v?\d+\.\d+\.\d+$/.test(value)) return null;
  const parts = value.replace(/^v/, '').split('.').map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}

export const validVersion = value => Boolean(versionParts(value));

export function isNewer(a, b) {
  const x = versionParts(a), y = versionParts(b);
  if (!x || !y) return false;
  const different = x.findIndex((part, i) => part !== y[i]);
  return different >= 0 && x[different] > y[different];
}

export const validBuild = value => Number.isSafeInteger(value) && value > 0;

/** Parses "Tracker v3.0.1 (build 57)" into { version, build }. */
export function parseRelease(name) {
  const match = typeof name === 'string' && /(?:^|\s)v(\d+\.\d+\.\d+)(?: \(build (\d+)\))?$/.exec(name.trim());
  const version = match && validVersion(match[1]) ? match[1] : null;
  const build = match ? Number(match[2]) : null;
  return { version, build: validBuild(build) ? build : null };
}

/** Android orders APKs by versionCode. Older release titles may only have a version. */
export function releaseIsNewer(release, installed) {
  if (!validVersion(release?.version) || !validVersion(installed?.version)) return false;
  if (validBuild(release.build) && validBuild(installed.build)) return release.build > installed.build;
  return isNewer(release.version, installed.version);
}