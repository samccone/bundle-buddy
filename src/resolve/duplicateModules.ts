/**
 * Splits the folder path by semantically scoped package path.
 *
 * For example
 * node_modules/@foo/zap becomes ["node_modules", "@foo/zap"]
 *
 * vs:
 * node_modules/foo/zap becomes ["node_modules", "foo", "zap"]
 *
 * @param path file path to split
 */
export function splitBySemanticModulePath(path: string): string[] {
  let folderSplit = path.split("/");

  const ret: string[] = [];
  let scopedPackage = "";
  let lastNodeModules = false;

  for (const p of folderSplit) {
    if (p === "node_modules") {
      lastNodeModules = true;
      ret.push(p);
      continue;
    }

    if (lastNodeModules && p[0] === "@") {
      scopedPackage = p;
      lastNodeModules = false;
      continue;
    }

    lastNodeModules = false;

    if (scopedPackage.length) {
      ret.push(`${scopedPackage}/${p}`);
      scopedPackage = "";
      continue;
    }

    ret.push(p);
  }

  return ret;
}

/**
 * Given a list of files find duplicate node modules and the dependencies that
 * brought them into the project.
 * @param sourceMapFiles a list of files in the project
 */
export function findDuplicateModules(
  sourceMapFiles: string[]
): Array<{
  key: string;
  value: string[];
}> {
  const ret: Array<{
    key: string;
    value: string[];
  }> = [];
  const containsNodeModules = sourceMapFiles.filter(
    v => v.indexOf("node_modules") > -1
  );
  const explodedPaths = containsNodeModules
    .map(v => splitBySemanticModulePath(v))
    .map(splitPath => {
      return {
        nodeModulePreamables: splitPath
          .map((v, i) => {
            if (v === "node_modules") {
              return [splitPath[i + 1], splitPath[i - 1]];
            }

            return undefined;
          })
          .filter(v => v != null)
      };
    })
    .sort(
      (a, b) => a.nodeModulePreamables.length - b.nodeModulePreamables.length
    );

  const dupes: { [module: string]: { imports: Set<string> } } = {};

  for (const d of explodedPaths) {
    const leaf = d.nodeModulePreamables[d.nodeModulePreamables.length - 1];
    if (!leaf || !leaf[0]) {
      continue;
    }
    const [module, parent] = leaf;
    const from =
      d.nodeModulePreamables.length === 1 ? "<PROJECT ROOT>" : parent;
    (dupes[module] ??= { imports: new Set<string>() }).imports.add(from);
  }

  for (const key of Object.keys(dupes)) {
    if (dupes[key].imports?.size > 1) {
      ret.push({
        key,
        value: Array.from(dupes[key].imports)
      });
    }
  }

  return ret;
}
