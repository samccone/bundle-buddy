import React, { Component } from "react";
import { toClipboard } from "./clipboard";
import {
  processImports,
  buildImportErrorReport,
  removeWebpackMagicFiles,
} from "./process_imports";
import {
  ImportProps,
  ImportResolveState,
  ImportState,
  ImportTypes,
} from "../types";
import { navigateToBundle, navigateToResolve } from "../routes";
import { parseEsBuildMetadata, toEdges, toProcessedBundles } from "./esbuild";
import {
  parseRolldownAnalyzeData,
  toEdges as rolldownToEdges,
  toProcessedBundles as rolldownToProcessedBundles,
} from "./rolldown";
import {
  mergeProcessedBundles,
  transformBundleFileNames,
} from "./process_sourcemaps";
import { cleanGraph } from "./graph_process";
import { findCommonDirectoryPrefix } from "./prefix_cleaner";
import { statsToGraph } from "./stats_to_graph";
import { BundlerSample, getBundlerSample, loadBundlerSample } from "./samples";
import { transform } from "../resolve/process";

async function readSourceMapFiles(
  files: File[]
): Promise<{ [filename: string]: string }> {
  const contents = await Promise.all(files.map((f) => f.text()));
  const result: { [filename: string]: string } = Object.create(null);

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const baseName = f.webkitRelativePath || f.name;
    let key = baseName;
    let suffix = 2;
    while (key in result) {
      key = `${baseName} (${suffix++})`;
    }
    result[key] = contents[i];
  }

  return { ...result };
}

// noopener noreferrer
class Import extends Component<ImportProps, ImportState> {
  sourceMapInput?: React.RefObject<(HTMLInputElement & { files: FileList }) | null>;
  graphInput?: React.RefObject<(HTMLInputElement & { files: FileList }) | null>;
  generateGraphContents: React.RefObject<HTMLSpanElement | null>;
  private mounted = false;
  private loadSeq = 0;

  constructor(props: ImportProps) {
    super(props);

    this.sourceMapInput = React.createRef();
    this.graphInput = React.createRef();
    this.generateGraphContents = React.createRef();
  }

  state: ImportState = {};

  componentDidMount() {
    this.mounted = true;
  }

  componentWillUnmount() {
    this.mounted = false;
  }

  async onLoadSample(sample: BundlerSample) {
    const seq = ++this.loadSeq;
    this.setState({ loadingSample: true, importError: null, importErrorUri: null });
    try {
      const processed = await loadBundlerSample(sample);
      if (!this.mounted || this.loadSeq !== seq) {
        return;
      }
      navigateToBundle(processed);
    } catch (e) {
      if (!this.mounted || this.loadSeq !== seq) {
        return;
      }
      const error = e instanceof Error ? e : new Error(String(e));
      const { importError, importErrorUri } = buildImportErrorReport(
        { graphProcessError: error },
        { graphFile: { name: sample.graph }, sourceMapFiles: [] }
      );
      this.setState({ loadingSample: false, importError, importErrorUri });
    }
  }

  onGraphInput() {
    if (
      this.graphInput != null &&
      this.graphInput.current != null &&
      this.graphInput.current.files.length
    ) {
      this.setState(
        {
          graphFile: this.graphInput.current.files[0],
        },
        () => {
          if (
            this.canProcess(
              this.state.sourceMapFiles,
              this.state.graphFile,
              this.props.importType
            )
          ) {
            this.processFiles(this.props.importType);
          }
        }
      );
    } else {
      this.loadSeq++;
      this.setState({
        graphFile: undefined,
      });
    }
  }

  onSourceMapInput() {
    if (
      this.sourceMapInput != null &&
      this.sourceMapInput.current != null &&
      this.sourceMapInput.current.files.length
    ) {
      this.setState(
        {
          sourceMapFiles: Array.from(this.sourceMapInput.current.files),
        },
        () => {
          if (
            this.canProcess(
              this.state.sourceMapFiles,
              this.state.graphFile,
              this.props.importType
            )
          ) {
            this.processFiles(this.props.importType);
          }
        }
      );
    } else {
      this.loadSeq++;
      this.setState({
        sourceMapFiles: undefined,
      });
    }
  }

  hasGraphFile(file?: File) {
    return file != null || window.location.pathname.includes("resolve");
  }

  hasSourceMapFile(files?: File[]) {
    return (
      (files != null && files.length) ||
      window.location.pathname.includes("resolve")
    );
  }

  canProcess(
    sourceMapFiles: File[] | undefined,
    graphFile: File | undefined,
    importType: ImportTypes
  ) {
    // ESBuild, Bun, and Rolldown emit self-contained metadata JSON (no sourcemaps needed).
    if (
      importType === ImportTypes.ESBUILD ||
      importType === ImportTypes.BUN ||
      importType === ImportTypes.ROLLDOWN
    ) {
      return graphFile != null;
    }

    // Sourcemaps-only mode does not need a graph/stats JSON file.
    if (importType === ImportTypes.SOURCEMAPS) {
      return sourceMapFiles != null && sourceMapFiles.length > 0;
    }

    return sourceMapFiles != null && sourceMapFiles.length && graphFile != null;
  }

  async processFiles(importType: ImportTypes) {
    const seq = ++this.loadSeq;
    const isStale = () => !this.mounted || this.loadSeq !== seq;

    if (
      (importType === ImportTypes.ESBUILD ||
        importType === ImportTypes.BUN ||
        importType === ImportTypes.ROLLDOWN) &&
      this.state.graphFile != null
    ) {
      const graphFile = this.state.graphFile;
      try {
        const parsed = JSON.parse(await graphFile.text());
        if (isStale()) return;

        let state: ImportResolveState;
        if (importType === ImportTypes.ROLLDOWN) {
          const analyzeData = parseRolldownAnalyzeData(parsed);
          state = {
            graphEdges: rolldownToEdges(analyzeData),
            processedSourceMap: mergeProcessedBundles(
              rolldownToProcessedBundles(analyzeData)
            ),
          };
        } else {
          const graphContents = parseEsBuildMetadata(parsed);
          state = {
            graphEdges: toEdges(graphContents),
            processedSourceMap: mergeProcessedBundles(
              toProcessedBundles(graphContents)
            ),
          };
        }

        if (Object.keys(state.processedSourceMap.files).length === 0) {
          throw new Error("No bundled modules found in uploaded metadata JSON");
        }

        this.setState({ importError: null, importErrorUri: null });
        navigateToResolve(`/${this.props.importType}/resolve`, state);
      } catch (e) {
        if (isStale()) return;
        const error = e instanceof Error ? e : new Error(String(e));
        const { importError, importErrorUri } = buildImportErrorReport(
          { graphProcessError: error },
          { graphFile, sourceMapFiles: [] }
        );
        this.setState({ importError, importErrorUri });
      }
      return;
    }

    if (
      importType === ImportTypes.SOURCEMAPS &&
      this.state.sourceMapFiles != null &&
      this.state.sourceMapFiles.length > 0
    ) {
      const sourceMapFiles = this.state.sourceMapFiles;
      try {
        const sourceMapContents = await readSourceMapFiles(sourceMapFiles);
        if (isStale()) return;

        const processed = await processImports({
          sourceMapContents,
          graphEdges: [],
        });
        if (isStale()) return;

        const { importError, importErrorUri } = buildImportErrorReport(
          processed,
          {
            graphFile: { name: "" },
            sourceMapFiles,
          }
        );

        this.setState({ importError, importErrorUri });

        if (importError == null && processed.processedSourcemap != null) {
          let bundle = removeWebpackMagicFiles(processed.processedSourcemap);
          const commonPrefix = findCommonDirectoryPrefix(
            Object.keys(bundle.files)
          );
          if (commonPrefix.length > 0) {
            bundle = transformBundleFileNames(bundle, (name) =>
              name.startsWith(commonPrefix)
                ? name.slice(commonPrefix.length)
                : name
            );
          }
          navigateToBundle(transform([], bundle, Object.keys(bundle.files)));
        }
      } catch (e) {
        if (isStale()) return;
        const error = e instanceof Error ? e : new Error(String(e));
        const { importError, importErrorUri } = buildImportErrorReport(
          { sourceMapProcessError: error },
          { graphFile: { name: "" }, sourceMapFiles }
        );
        this.setState({ importError, importErrorUri });
      }
      return;
    }

    if (this.state.graphFile == null || this.state.sourceMapFiles == null) {
      return;
    }

    const graphFile = this.state.graphFile;
    const sourceMapFiles = this.state.sourceMapFiles;

    try {
      const [graphContents, sourceMapContents] = await Promise.all([
        graphFile.text(),
        readSourceMapFiles(sourceMapFiles),
      ]);
      if (isStale()) return;

      let processed;
      if (
        importType === ImportTypes.WEBPACK ||
        importType === ImportTypes.RSPACK ||
        importType === ImportTypes.TURBOPACK
      ) {
        processed = await processImports({
          sourceMapContents,
          graphEdges: graphContents,
          graphPreProcessFn: (g) => cleanGraph(statsToGraph(g)),
        });

        if (processed.processedSourcemap != null) {
          processed.processedSourcemap = removeWebpackMagicFiles(
            processed.processedSourcemap
          );
        }
      } else if (
        importType === ImportTypes.VITE ||
        importType === ImportTypes.ROLLUP
      ) {
        processed = await processImports({
          sourceMapContents,
          graphEdges: graphContents,
          graphPreProcessFn: (g) => cleanGraph(g),
        });
      } else {
        processed = await processImports({
          sourceMapContents,
          graphEdges: graphContents,
        });
      }
      if (isStale()) return;

      const { importError, importErrorUri } = buildImportErrorReport(
        processed,
        {
          graphFile,
          sourceMapFiles,
        }
      );

      this.setState({
        importError,
        importErrorUri,
      });

      if (importError == null) {
        const state: ImportResolveState = {
          graphEdges: processed.processedGraph!,
          processedSourceMap: processed.processedSourcemap!,
        };

        navigateToResolve(`/${this.props.importType}/resolve`, state);
      }
    } catch (e) {
      if (isStale()) return;
      const error = e instanceof Error ? e : new Error(String(e));
      const { importError, importErrorUri } = buildImportErrorReport(
        { graphProcessError: error },
        { graphFile, sourceMapFiles }
      );
      this.setState({ importError, importErrorUri });
    }
  }

  disableSourceMapInput(importType: ImportTypes) {
    return (
      importType === ImportTypes.ESBUILD ||
      importType === ImportTypes.BUN ||
      importType === ImportTypes.ROLLDOWN
    );
  }

  disableGraphInput(importType: ImportTypes) {
    return importType === ImportTypes.SOURCEMAPS;
  }

  render() {
    const type = this.props.importType;
    let graph, sourcemaps, instructions;
    if (type === ImportTypes.WEBPACK) {
      sourcemaps = (
        <div className="right-spacing">
          <p>webpack.config.js</p>
          <code>
            <pre>
              <span className="add-diff">devtool: "source-map"</span>
            </pre>
            <button
              onClick={() => toClipboard("devtool: 'source-map'")}
              className="copy-button"
              aria-label="Copy sourcemap snippet to clipboard"
            />
          </code>
        </div>
      );

      graph = (
        <div className="right-spacing">
          <p>via command line</p>
          <code>
            <pre>
              <span className="add-diff">
                webpack --profile --json {">"} stats.json
              </span>
            </pre>
            <button
              onClick={() =>
                toClipboard("webpack --profile --json > stats.json")
              }
              className="copy-button"
              aria-label="Copy stats.json CLI command to clipboard"
            />
          </code>
          <p>via programatic compilation </p>
          <code>
            <pre>
              {`const webpack = require("webpack");
webpack({
// Configuration Object
}, (err, stats) => {
if (err) {
console.error(err);
return;
}`}
              <span className="add-diff">
                {`
fs.writeFileSync(
path.join(__dirname, "stats.json"), 
JSON.stringify(stats.toJson()), 
'utf-8');
});
`}
              </span>
            </pre>
            <button
              onClick={() =>
                toClipboard(
                  `fs.writeFileSync(path.join(__dirname, "stats.json"), JSON.stringify(stats.toJson()), 'utf-8')`
                )
              }
              className="copy-button"
              aria-label="Copy stats.json programatic snippit to clipboard"
            />
          </code>
        </div>
      );
    } else if (type === ImportTypes.RSPACK) {
      sourcemaps = (
        <div className="right-spacing">
          <p>rspack.config.js</p>
          <code>
            <pre>
              <span className="add-diff">devtool: "source-map"</span>
            </pre>
            <button
              onClick={() => toClipboard("devtool: 'source-map'")}
              className="copy-button"
              aria-label="Copy sourcemap snippet to clipboard"
            />
          </code>
        </div>
      );

      graph = (
        <div className="right-spacing">
          <p>
            rspack.config.js &mdash; rspack omits modules from stats by default
          </p>
          <code>
            <pre>
              <span className="add-diff">
                {`stats: { modules: true, reasons: true }`}
              </span>
            </pre>
            <button
              onClick={() =>
                toClipboard("stats: { modules: true, reasons: true }")
              }
              className="copy-button"
              aria-label="Copy stats config snippet to clipboard"
            />
          </code>
          <p>via command line</p>
          <code>
            <pre>
              <span className="add-diff">rspack build --json stats.json</span>
            </pre>
            <button
              onClick={() => toClipboard("rspack build --json stats.json")}
              className="copy-button"
              aria-label="Copy stats.json CLI command to clipboard"
            />
          </code>
          <p>via programatic compilation </p>
          <code>
            <pre>
              {`const { rspack } = require("@rspack/core");
rspack({
// Configuration Object
}, (err, stats) => {
if (err) {
console.error(err);
return;
}`}
              <span className="add-diff">
                {`
fs.writeFileSync(
path.join(__dirname, "stats.json"),
JSON.stringify(stats.toJson({ modules: true, reasons: true })),
'utf-8');
});
`}
              </span>
            </pre>
            <button
              onClick={() =>
                toClipboard(
                  `fs.writeFileSync(path.join(__dirname, "stats.json"), JSON.stringify(stats.toJson({ modules: true, reasons: true })), 'utf-8')`
                )
              }
              className="copy-button"
              aria-label="Copy stats.json programatic snippit to clipboard"
            />
          </code>
        </div>
      );
    } else if (type === ImportTypes.VITE) {
      graph = (
        <div>
          <p>vite.config.ts</p>
          <code>
            <pre>
              <span
                id="vite-generate-graph"
                ref={this.generateGraphContents}
                className="add-diff"
              >
                {`import fs from 'node:fs';

plugins: [{
  name: 'bundle-buddy-graph',
  apply: 'build',
  buildEnd() {
    const deps: Array<{ source: string; target: string }> = [];
    for (const id of this.getModuleIds()) {
      const m = this.getModuleInfo(id);
      if (m != null && !('isExternal' in m && m.isExternal)) {
        for (const target of [...m.importedIds, ...m.dynamicallyImportedIds]) {
          deps.push({ source: m.id, target });
        }
      }
    }
    fs.writeFileSync('graph.json', JSON.stringify(deps, null, 2));
  },
}]`}
              </span>
            </pre>
            <button
              onClick={() =>
                toClipboard(
                  this.generateGraphContents.current?.textContent || ""
                )
              }
              className="copy-button"
              aria-label="Copy vite graph plugin snippet to clipboard"
            />
          </code>
        </div>
      );
      sourcemaps = (
        <div>
          <p>vite.config.ts</p>
          <code>
            <pre>
              {`build: {\n`}
              <span className="add-diff">  sourcemap: true,</span>
              {`\n}`}
            </pre>
            <button
              onClick={() => toClipboard("sourcemap: true,")}
              className="copy-button"
              aria-label="Copy sourcemap snippet to clipboard"
            />
          </code>
        </div>
      );
    } else if (type === ImportTypes.SOURCEMAPS) {
      instructions = (
        <div>
          <p>
            Select one or more <code>.map</code> files from any bundler (Vite,
            Rolldown, Webpack, Rspack, Rollup, esbuild, Parcel, Turbopack, Bun)
            &mdash; no stats or graph JSON required.
          </p>
          <p>
            Upload multiple chunk sourcemaps together to inspect per-bundle
            composition, cross-bundle code duplication, and line-level source
            coverage.
          </p>
        </div>
      );
    } else if (type === ImportTypes.ROLLUP) {
      graph = (
        <div>
          <p>rollup.config.js</p>
          <code>
            <pre>
              <span
                id="rollup-generate-graph"
                ref={this.generateGraphContents}
                className="add-diff"
              >
                {`
plugins: [{
buildEnd() {
  const deps = [];
  for (const id of this.getModuleIds()) {
    const m = this.getModuleInfo(id);
    if (m != null && !m.isExternal) {
      for (const target of m.importedIds) {
        deps.push({ source: m.id, target })
      }
    }
  }
  
  fs.writeFileSync(
      path.join(__dirname, 'graph.json'), 
      JSON.stringify(deps, null, 2));
},
}]`}
              </span>
            </pre>
            <button
              onClick={() =>
                toClipboard(
                  this.generateGraphContents.current!.textContent || ""
                )
              }
              className="copy-button"
              aria-label="Copy stats.json programatic snippit to clipboard"
            />
          </code>
        </div>
      );
      sourcemaps = (
        <div>
          <p>rollup.config.js</p>
          <code>
            <pre>
              {`output: { 
    file: '\`\${outFolder}/dist.js',
    format: 'iife',
    name: 'PROJECT_NAME',\n`}
              <span className="add-diff">
                &nbsp;&nbsp;&nbsp;&nbsp;sourcemap: true,
              </span>
              {`
}`}
            </pre>
            <button
              onClick={() => toClipboard("sourcemap: true,")}
              className="copy-button"
              aria-label="Copy sourcemap snippet to clipboard"
            />
          </code>
        </div>
      );
    } else if (type === ImportTypes.ROLLDOWN) {
      instructions = (
        <div>
          <p>
            Enable Rolldown&apos;s built-in{" "}
            <code>bundleAnalyzerPlugin</code> (from{" "}
            <code>rolldown/experimental</code>) in{" "}
            <code>rolldown.config.ts</code> or Vite 8&apos;s{" "}
            <code>vite.config.ts</code> to emit <code>analyze-data.json</code>:
          </p>
          <code>
            <pre>
              {`import { bundleAnalyzerPlugin } from 'rolldown/experimental';

plugins: [
  bundleAnalyzerPlugin({ fileName: 'analyze-data.json', format: 'json' }),
]`}
            </pre>
            <button
              onClick={() =>
                toClipboard(
                  `import { bundleAnalyzerPlugin } from 'rolldown/experimental';\nplugins: [bundleAnalyzerPlugin({ fileName: 'analyze-data.json', format: 'json' })]`
                )
              }
              className="copy-button"
              aria-label="Copy Rolldown bundleAnalyzerPlugin snippet to clipboard"
            />
          </code>
        </div>
      );
    } else if (type === ImportTypes.BUN) {
      instructions = (
        <div>
          <p>
            Run <code>bun build</code> with{" "}
            <code>--metafile=metafile.json</code> (or{" "}
            <code>Bun.build(&#123; metafile: true &#125;)</code>) to generate an
            esbuild-compatible build metafile:
          </p>
          <code>
            <pre>bun build ./src/index.ts --outdir ./dist --metafile=metafile.json</pre>
            <button
              onClick={() =>
                toClipboard(
                  "bun build ./src/index.ts --outdir ./dist --metafile=metafile.json"
                )
              }
              className="copy-button"
              aria-label="Copy Bun build metafile command to clipboard"
            />
          </code>
        </div>
      );
    } else if (type === ImportTypes.TURBOPACK) {
      graph = (
        <div className="right-spacing">
          <p>via Next.js / Turbopack CLI</p>
          <code>
            <pre>
              <span className="add-diff">TURBOPACK_STATS=1 next build</span>
            </pre>
            <button
              onClick={() => toClipboard("TURBOPACK_STATS=1 next build")}
              className="copy-button"
              aria-label="Copy Turbopack stats command to clipboard"
            />
          </code>
          <p>
            Upload the generated Webpack-compatible{" "}
            <code>webpack-stats.json</code> alongside the matching{" "}
            <code>.js.map</code> sourcemaps from the same target (client or
            server).
          </p>
        </div>
      );
      sourcemaps = (
        <div className="right-spacing">
          <p>next.config.ts</p>
          <code>
            <pre>
              <span className="add-diff">productionBrowserSourceMaps: true</span>
            </pre>
            <button
              onClick={() => toClipboard("productionBrowserSourceMaps: true")}
              className="copy-button"
              aria-label="Copy Next.js sourcemap config to clipboard"
            />
          </code>
        </div>
      );
    } else if (type === ImportTypes.PARCEL) {
      instructions = (
        <div>
          <p>
            Run <code>BUNDLE_BUDDY=1 parcel build</code> to generate the
            sourcemap files and <code>bundle-buddy.json</code> for your project.
          </p>
          <code>
            <pre>BUNDLE_BUDDY=1 parcel build</pre>
          </code>
          <button
            onClick={() => toClipboard("BUNDLE_BUDDY=1 parcel build")}
            className="copy-button"
            aria-label="Copy parcel build command to clipboard"
          />
        </div>
      );
    } else if (type === ImportTypes.ESBUILD) {
      instructions = (
        <div>
          <p>
            Run the <code>--bundle</code> command of <code>esbuild</code> with{" "}
            <code>--metafile=esbuild.json</code> to generate the metadata file
            to understand your project.
          </p>
          <code>
            <pre>esbuild --bundle --metafile=esbuild.json</pre>
          </code>
          <button
            onClick={() => toClipboard("esbuild --bundle --metafile=esbuild.json")}
            className="copy-button"
            aria-label="Copy sourcemap snippet to clipboard"
          />
        </div>
      );
    }

    return (
      <div>
        <div>
          {this.state.importError != null ? (
            <div className="error">
              <h2>Import error</h2>
              <code>
                <pre>{`${this.state.importError}`}</pre>
              </code>
              <a
                href={this.state.importErrorUri || ""}
                target="_blank"
                rel="noopener noreferrer"
              >
                File a bug
              </a>
            </div>
          ) : null}
          <div className="upload-header">
            <h3>Upload assets:</h3>
            {(() => {
              const sample = getBundlerSample(type);
              if (!sample) return null;
              return (
                <button
                  type="button"
                  className="sample-button"
                  disabled={this.state.loadingSample}
                  onClick={() => void this.onLoadSample(sample)}
                >
                  {this.state.loadingSample
                    ? `Loading ${sample.label} sample...`
                    : `Try ${sample.label} sample`}
                </button>
              );
            })()}
          </div>
          <div className="upload-files-container flex">
            {this.disableGraphInput(this.props.importType) ? null : (
              <div className="right-spacing">
                <div className="button-import-container">
                  <button tabIndex={-1} className="import-asset">
                    <img
                      height="20px"
                      width="20px"
                      className="attach-icon"
                      alt="attach file"
                      src="/img/attach_icon.svg"
                    />
                    {this.props.graphFileName}
                    <input
                      id="stats"
                      type="file"
                      accept=".json"
                      ref={this.graphInput}
                      onInput={() => this.onGraphInput()}
                    />
                  </button>
                  <img
                    src={
                      this.hasGraphFile(this.state.graphFile)
                        ? "/img/ok_icon.svg"
                        : "/img/warn_icon.svg"
                    }
                    height="24px"
                    width="24px"
                    alt={
                      this.hasGraphFile(this.state.graphFile)
                        ? "OK import"
                        : "missing import"
                    }
                    className="status-icon"
                  />
                </div>
                {graph}
              </div>
            )}
            {this.disableSourceMapInput(this.props.importType) ? null : (
              <div className="right-spacing">
                <div className="button-import-container">
                  <button tabIndex={-1} className="import-asset">
                    <img
                      height="20px"
                      width="20px"
                      className="attach-icon"
                      alt="attach file"
                      src="/img/attach_icon.svg"
                    />
                    sourcemaps
                    <input
                      id="sourcemap"
                      multiple
                      type="file"
                      accept=".map,.sourcemap"
                      disabled={this.state.loadingSample}
                      ref={this.sourceMapInput}
                      onInput={() => this.onSourceMapInput()}
                    />
                  </button>
                  <img
                    src={
                      this.hasSourceMapFile(this.state.sourceMapFiles)
                        ? "/img/ok_icon.svg"
                        : "/img/warn_icon.svg"
                    }
                    height="24px"
                    width="24px"
                    alt={
                      this.hasSourceMapFile(this.state.sourceMapFiles)
                        ? "OK import"
                        : "missing import"
                    }
                    className="status-icon"
                  />
                </div>
                {sourcemaps}
              </div>
            )}
          </div>

          <div className="import-instruction">{instructions}</div>
        </div>
      </div>
    );
  }
}

export default Import;
