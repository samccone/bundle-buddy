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
import { mergeProcessedBundles } from "./process_sourcemaps";
import { cleanGraph } from "./graph_process";
import { statsToGraph } from "./stats_to_graph";
import { BundlerSample, getBundlerSample, loadBundlerSample } from "./samples";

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
    // ESBuild does not need sourcemap files.
    if (importType === ImportTypes.ESBUILD) {
      return graphFile != null;
    }

    return sourceMapFiles != null && sourceMapFiles.length && graphFile != null;
  }

  async processFiles(importType: ImportTypes) {
    console.log("IN PROCESS");
    const seq = ++this.loadSeq;
    if (importType === ImportTypes.ESBUILD && this.state.graphFile != null) {
      try {
        const graphContents = parseEsBuildMetadata(
          JSON.parse(await this.state.graphFile.text())
        );

        const state: ImportResolveState = {
          graphEdges: toEdges(graphContents),
          processedSourceMap: mergeProcessedBundles(
            toProcessedBundles(graphContents)
          ),
        };

        if (!this.mounted || this.loadSeq !== seq) {
          return;
        }
        this.setState({ importError: null, importErrorUri: null });
        navigateToResolve(`/${this.props.importType}/resolve`, state);
      } catch (e) {
        if (!this.mounted || this.loadSeq !== seq) {
          return;
        }
        const error = e instanceof Error ? e : new Error(String(e));
        const { importError, importErrorUri } = buildImportErrorReport(
          { graphProcessError: error },
          { graphFile: this.state.graphFile, sourceMapFiles: [] }
        );
        this.setState({ importError, importErrorUri });
      }
      return;
    }

    if (this.state.graphFile == null || this.state.sourceMapFiles == null) {
      return;
    }

    const [graphContents, sourceMapEntries] = await Promise.all([
      this.state.graphFile.text(),
      Promise.all(
        this.state.sourceMapFiles.map(
          async (f): Promise<[string, string]> => [f.name, await f.text()]
        )
      ),
    ]);
    const sourceMapContents: { [filename: string]: string } = Object.fromEntries(
      sourceMapEntries
    );

    let processed;
    if (
      importType === ImportTypes.WEBPACK ||
      importType === ImportTypes.RSPACK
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
    } else {
      processed = await processImports({
        sourceMapContents,
        graphEdges: graphContents,
      });
    }

    if (!this.mounted || this.loadSeq !== seq) {
      return;
    }

    const { importError, importErrorUri } = buildImportErrorReport(processed, {
      graphFile: this.state.graphFile,
      sourceMapFiles: this.state.sourceMapFiles,
    });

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
  }

  disableSourceMapInput(importType: ImportTypes) {
    if (importType === ImportTypes.ESBUILD) {
      return true;
    }

    return false;
  }

  render() {
    const type = this.props.importType;
    let graph, sourcemaps, instructions;
    if (type === ImportTypes.WEBPACK) {
      sourcemaps = (
        <div className="right-spacing">
          <p>webpack.conf.js</p>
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
    } else if (type === ImportTypes.PARCEL) {
      instructions = (
        <div>
          <p>
            run <code>BUNDLE_BUDDY=true parcel build</code>&nbsp; to generate
            the sourcemap files and bundle-buddy.json file for your project
          </p>
          <code>
            <pre>BUNDLE_BUDDY=true parcel build</pre>
          </code>
          <button
            onClick={() => toClipboard("BUNDLE_BUDDY=true parcel build")}
            className="copy-button"
            aria-label="Copy sourcemap snippet to clipboard"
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
                    disabled={this.state.loadingSample}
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
