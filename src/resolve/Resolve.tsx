import { useMemo, useState } from "react";
import { transform } from "./process";
import {
  ResolveProps,
  GraphEdges,
  ProcessedBundle,
  ProcessedImportState,
  TransformRule,
} from "../types";
import { findTrims } from "./trim";
import { navigateToBundle, navigateToResolve } from "../routes";

type TransformSide = "sourceMap" | "graph";

// Bundler runtime helpers emitted by webpack 5 / rspack appear in sourcemaps
// without incoming edges in stats.json. Filter them only from the unresolved
// display list so their bytes stay counted in the final bundle analysis.
const BUNDLER_RUNTIME_RE = /(?:^|\/)webpack\/runtime\//;

function emptyRule(): TransformRule {
  return { stripPrefix: "", pattern: "", replacement: "" };
}

function compileRule(
  rule: TransformRule
): { fn: (v: string) => string; error?: string } {
  let regex: RegExp | undefined;
  if (rule.pattern !== "") {
    try {
      regex = new RegExp(rule.pattern);
    } catch (e) {
      return {
        fn: (v) => v,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }
  const { stripPrefix, replacement } = rule;
  return {
    fn: (v) => {
      const stripped =
        stripPrefix !== "" && v.startsWith(stripPrefix)
          ? v.slice(stripPrefix.length)
          : v;
      return regex ? stripped.replace(regex, replacement) : stripped;
    },
  };
}

function trimClean(trims: string[], word: string) {
  for (const t of trims) {
    if (word.startsWith(t)) {
      return word.slice(t.length);
    }
  }
  return word;
}

function transformGraphNames(
  nodes: GraphEdges,
  graphTransform: (v: string) => string,
  trims: string[]
): GraphEdges {
  return nodes.map((n) => ({
    ...n,
    source: graphTransform(trimClean(trims, n.source)),
    target:
      n.target != null ? graphTransform(trimClean(trims, n.target)) : n.target,
  }));
}

function transformSourceMapNames(
  sourcemap: ProcessedBundle,
  sourcemapTransform: (v: string) => string,
  trims: string[]
): ProcessedBundle {
  const ret: ProcessedBundle = { files: {}, totalBytes: sourcemap.totalBytes };
  for (const fileName of Object.keys(sourcemap.files)) {
    ret.files[sourcemapTransform(trimClean(trims, fileName))] =
      sourcemap.files[fileName];
  }
  return ret;
}

function getGraphFiles(graphEdges: GraphEdges) {
  const ret = new Set<string>();
  for (const edge of graphEdges) {
    ret.add(edge.source);
    if (edge.target) {
      ret.add(edge.target);
    }
  }
  return Array.from(ret);
}

function autoclean(processedSourceMap: ProcessedBundle, graphEdges: GraphEdges) {
  const sourceMapFiles = Object.keys(processedSourceMap.files);
  const graphFiles = getGraphFiles(graphEdges);
  const trims = Object.keys(findTrims(sourceMapFiles, graphFiles));
  return {
    sourceMapFiles: sourceMapFiles.map((v) => trimClean(trims, v)),
    graphFiles: graphFiles.map((v) => trimClean(trims, v)),
    trims,
  };
}

export function resolveBundle(
  graphEdges: GraphEdges,
  processedBundle: ProcessedBundle
): ProcessedImportState {
  const { trims } = autoclean(processedBundle, graphEdges);
  const identity = (v: string) => v;
  const transformedSourceMap = transformSourceMapNames(
    processedBundle,
    identity,
    trims
  );
  return transform(
    transformGraphNames(graphEdges, identity, trims),
    transformedSourceMap,
    Object.keys(transformedSourceMap.files)
  );
}

function unmatchedFiles(
  a: string[],
  b: string[],
  aTransform: (v: string) => string,
  bTransform: (v: string) => string
): string[] {
  const setA = new Set(a.map(aTransform));
  const setB = new Set(b.map(bTransform));
  const ret: string[] = [];
  for (const v of setA) {
    if (!setB.has(v)) {
      ret.push(v);
    }
  }
  return ret.sort();
}

function ResolveColumn(props: {
  title: string;
  countLabel: string;
  total: number;
  unmatched: string[];
  initialRule: TransformRule;
  onApply: (rule: TransformRule) => string | undefined;
}) {
  const [draft, setDraft] = useState<TransformRule>(() => ({
    ...props.initialRule,
  }));
  const [error, setError] = useState<string | undefined>();

  function updateField(field: keyof TransformRule, value: string) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  return (
    <div>
      <p className="ft-18">{props.title}</p>
      {error != null ? <div className="error">{error}</div> : null}
      <small>
        <span className={props.unmatched.length === 0 ? "primary" : ""}>
          {props.unmatched.length}
        </span>{" "}
        {props.countLabel} of {props.total} total need resolving
      </small>
      <form
        className="transform-rule"
        onSubmit={(e) => {
          e.preventDefault();
          setError(props.onApply({ ...draft }));
        }}
      >
        <label>
          Strip prefix
          <input
            type="text"
            name="stripPrefix"
            value={draft.stripPrefix}
            placeholder="e.g. ./src/"
            onChange={(e) => updateField("stripPrefix", e.target.value)}
          />
        </label>
        <label>
          Regex pattern
          <input
            type="text"
            name="pattern"
            value={draft.pattern}
            placeholder="e.g. ^app/"
            onChange={(e) => updateField("pattern", e.target.value)}
          />
        </label>
        <label>
          Replace with
          <input
            type="text"
            name="replacement"
            value={draft.replacement}
            placeholder="e.g. src/"
            onChange={(e) => updateField("replacement", e.target.value)}
          />
        </label>
        <button type="submit">Apply</button>
      </form>
      <ul>
        {props.unmatched.map((v) => (
          <li key={v}>{v}</li>
        ))}
      </ul>
    </div>
  );
}

function initialRules(props: ResolveProps): Record<TransformSide, TransformRule> {
  return {
    sourceMap: props.sourceMapFileTransform
      ? { ...props.sourceMapFileTransform }
      : emptyRule(),
    graph: props.graphFileTransform
      ? { ...props.graphFileTransform }
      : emptyRule(),
  };
}

export default function Resolve(props: ResolveProps) {
  const { sourceMapFiles, graphFiles, trims } = useMemo(
    () => autoclean(props.processedBundle, props.graphEdges),
    [props.processedBundle, props.graphEdges]
  );

  const [source, setSource] = useState(() => ({
    graphEdges: props.graphEdges,
    processedBundle: props.processedBundle,
    generation: 0,
  }));
  const [rules, setRules] = useState(() => initialRules(props));

  if (
    source.graphEdges !== props.graphEdges ||
    source.processedBundle !== props.processedBundle
  ) {
    setSource({
      graphEdges: props.graphEdges,
      processedBundle: props.processedBundle,
      generation: source.generation + 1,
    });
    setRules(initialRules(props));
  }

  const sourceMapFn = useMemo(
    () => compileRule(rules.sourceMap).fn,
    [rules.sourceMap]
  );
  const graphFn = useMemo(() => compileRule(rules.graph).fn, [rules.graph]);

  function applyRule(
    side: TransformSide,
    rule: TransformRule
  ): string | undefined {
    const compiled = compileRule(rule);
    if (compiled.error != null) {
      return compiled.error;
    }
    const next = { ...rules, [side]: rule };
    setRules(next);
    navigateToResolve(
      window.location.pathname,
      {
        graphEdges: props.graphEdges,
        processedSourceMap: props.processedBundle,
        graphFileTransform: next.graph,
        bundledFilesTransform: next.sourceMap,
      },
      { replace: true }
    );
    return undefined;
  }

  function handleImport() {
    const transformedSourceMap = transformSourceMapNames(
      props.processedBundle,
      sourceMapFn,
      trims
    );
    const processed = transform(
      transformGraphNames(props.graphEdges, graphFn, trims),
      transformedSourceMap,
      Object.keys(transformedSourceMap.files)
    );
    navigateToBundle(processed);
  }

  const resolvableSourceMapFiles = sourceMapFiles.filter(
    (f) => !BUNDLER_RUNTIME_RE.test(f)
  );
  const unmatchedSourceMaps = unmatchedFiles(
    resolvableSourceMapFiles,
    graphFiles,
    sourceMapFn,
    graphFn
  );
  const unmatchedGraph = unmatchedFiles(
    graphFiles,
    sourceMapFiles,
    graphFn,
    sourceMapFn
  );

  return (
    <div className="resolve-conflicts">
      <div className="col-container">
        <ResolveColumn
          key={`sourceMap-${source.generation}`}
          title="Resolve source map files:"
          countLabel="source map files"
          total={resolvableSourceMapFiles.length}
          unmatched={unmatchedSourceMaps}
          initialRule={rules.sourceMap}
          onApply={(rule) => applyRule("sourceMap", rule)}
        />
        <ResolveColumn
          key={`graph-${source.generation}`}
          title="Resolve graph source files:"
          countLabel="graph files"
          total={graphFiles.length}
          unmatched={unmatchedGraph}
          initialRule={rules.graph}
          onApply={(rule) => applyRule("graph", rule)}
        />
      </div>
      <div className="resolved">
        <div className="resolved-message">
          <button className="good" onClick={handleImport}>
            Go to analysis
          </button>
        </div>
      </div>
    </div>
  );
}
