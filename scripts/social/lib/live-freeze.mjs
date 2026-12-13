// SOCIAL_FREEZE, read from GitHub at this moment. A running step keeps the value
// it started with, and a reel can be minutes in the uploading when somebody sets
// the freeze. Throws when it cannot be read: the caller must then not post.
// GITHUB_TOKEN may not read repo variables (403), hence a token of its own.
import { isSocialFrozen } from './breaking.mjs';

const READ_MS = 20_000;

export function liveFreeze(env = process.env) {
  return async () => {
    if (isSocialFrozen(env)) return true;
    if (!env.FREEZE_READ_TOKEN || !env.GITHUB_REPOSITORY) throw new Error('FREEZE_READ_TOKEN or GITHUB_REPOSITORY is missing');
    const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/actions/variables/SOCIAL_FREEZE`, {
      headers: { Authorization: `Bearer ${env.FREEZE_READ_TOKEN}`, Accept: 'application/vnd.github+json' },
      signal: globalThis.AbortSignal.timeout(READ_MS),
    });
    // A 404 can also mean "this token may not see it", so it is not read as "not frozen".
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const { name, value } = await res.json();
    if (name !== 'SOCIAL_FREEZE' || typeof value !== 'string') throw new Error('GitHub gave no value');
    return isSocialFrozen({ SOCIAL_FREEZE: value });
  };
}
