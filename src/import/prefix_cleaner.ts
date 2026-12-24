export function findCommonPrefix(strings: string[]): string | null {
  let commonPrefix = null;

  for (const k of strings) {
    if (commonPrefix == null) {
      commonPrefix = k;
    } else {
      let matched = false;
      for (let splitPoint = k.length; splitPoint > 0; splitPoint--) {
        const split = k.slice(0, splitPoint);
        if (commonPrefix.indexOf(split) !== -1) {
          commonPrefix = split;
          matched = true;
          break;
        }

        if (split.length === 1) {
          break;
        }
      }

      if (!matched) {
        commonPrefix = "";
        break;
      }
    }
  }

  if (commonPrefix) {
    const nodeModulesIndex = commonPrefix.indexOf("node_modules");
    if (nodeModulesIndex !== -1) {
      return commonPrefix.slice(0, nodeModulesIndex);
    }
  }
  return commonPrefix;
}

export function findFirstIndex(strings: Array<string | null>) {
  let indexes: { [backslashIndex: number]: number } = {};
  let total: number = 0;

  for (const k of strings) {
    if (k == null) {
      continue;
    }

    const index = k.indexOf("/");
    if (!indexes[index]) indexes[index] = 0;

    indexes[index]++;
    total++;
  }

  let validIndex = 0;

  Array.from(Object.keys(indexes)).find(k => {
    const v = indexes[parseInt(k)];

    if (v / total >= 0.8) {
      validIndex = parseInt(k);
      return true;
    }
    return false;
  });

  return validIndex;
}

/**
 * Find the longest shared directory prefix (ending in `/`) across paths without
 * slicing mid-filename, stripping `node_modules/`, or reducing any path to `""`.
 */
export function findCommonDirectoryPrefix(paths: string[]): string {
  if (paths.length <= 1) {
    return "";
  }

  let prefix = paths[0];
  for (let i = 1; i < paths.length; i++) {
    const candidate = paths[i];
    let j = 0;
    const maxLen = Math.min(prefix.length, candidate.length);
    while (j < maxLen && prefix[j] === candidate[j]) {
      j++;
    }
    prefix = prefix.slice(0, j);
    if (prefix.length === 0) {
      return "";
    }
  }

  const nmIndex = prefix.indexOf("node_modules");
  if (nmIndex !== -1) {
    prefix = prefix.slice(0, nmIndex);
  }

  const lastSlash = prefix.lastIndexOf("/");
  if (lastSlash === -1) {
    return "";
  }
  prefix = prefix.slice(0, lastSlash + 1);

  if (paths.some((p) => p.length <= prefix.length)) {
    return "";
  }
  return prefix;
}
