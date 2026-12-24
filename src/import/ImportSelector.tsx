import React, { Component } from "react";
import { decompressJson } from "./compression";
import { NavLink as Link } from "../routes/router";
import { ImportTypes, ProcessedImportState } from "../types";
import { navigateToBundle } from "../routes";
import { BUNDLER_SAMPLES, BundlerSample, loadBundlerSample } from "./samples";
// noopener noreferrer

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isProcessedImportState(
  value: unknown
): value is ProcessedImportState {
  return (
    isRecord(value) &&
    isRecord(value.trimmedNetwork) &&
    isRecord(value.rollups) &&
    Array.isArray(value.duplicateNodeModules) &&
    Array.isArray(value.hierarchy)
  );
}

class ImportSelector extends Component<
  {},
  { importError?: string; loadingSample?: ImportTypes }
> {
  existingImportInput: React.RefObject<(HTMLInputElement & { files: FileList }) | null>;
  state: { importError?: string; loadingSample?: ImportTypes } = {};
  private mounted = false;
  private loadSeq = 0;

  constructor(props: {}) {
    super(props);
    this.existingImportInput = React.createRef();
  }

  componentDidMount() {
    this.mounted = true;
  }

  componentWillUnmount() {
    this.mounted = false;
  }

  async onLoadSample(sample: BundlerSample) {
    const seq = ++this.loadSeq;
    const startPath = window.location.pathname;
    this.setState({ importError: undefined, loadingSample: sample.id });
    try {
      const processed = await loadBundlerSample(sample);
      if (!this.mounted || this.loadSeq !== seq) {
        return;
      }
      if (window.location.pathname !== startPath) {
        this.setState({ loadingSample: undefined });
        return;
      }
      navigateToBundle(processed);
    } catch (e) {
      if (!this.mounted || this.loadSeq !== seq) {
        return;
      }
      this.setState({
        loadingSample: undefined,
        importError:
          window.location.pathname === startPath
            ? `Failed to load ${sample.label} sample: ${
                e instanceof Error ? e.message : String(e)
              }`
            : undefined,
      });
    }
  }

  async onExistingImportInput() {
    const file = this.existingImportInput.current?.files[0];
    if (file == null) {
      return;
    }

    const seq = ++this.loadSeq;
    const startPath = window.location.pathname;
    this.setState({ importError: undefined, loadingSample: undefined });
    try {
      const previousState = await decompressJson(file);
      if (!isProcessedImportState(previousState)) {
        throw new Error("invalid project export");
      }
      if (
        !this.mounted ||
        this.loadSeq !== seq ||
        window.location.pathname !== startPath
      ) {
        return;
      }
      navigateToBundle(previousState);
    } catch (e) {
      if (!this.mounted || this.loadSeq !== seq) {
        return;
      }
      this.setState({
        importError: `Failed to import ${file.name}: ${
          e instanceof Error ? e.message : String(e)
        }`,
      });
    }
  }

  render() {
    return (
      <div>
        <div className="flex">
          <div style={{ flexGrow: 1, display: "flex", flexWrap: "wrap" }}>
            <Link
              to="/webpack"
              aria-label="webpack project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import`}
              >
                <img
                  width="35px"
                  height="36px"
                  className="rollup-logo"
                  alt="webpack logo"
                  src="/img/webpack_logo.png"
                />
                <span>Webpack</span>
              </button>
            </Link>
            <Link
              to="/rspack"
              aria-label="rspack project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import rspack-import`}
              >
                <img
                  width="35"
                  height="27"
                  className="rspack-logo"
                  alt="rspack logo"
                  src="/img/rspack_logo.png"
                />
                <span>Rspack</span>
              </button>
            </Link>
            <Link
              to="/rollup"
              aria-label="rollup project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import`}
              >
                <img
                  width="34px"
                  height="36px"
                  alt="rollup logo"
                  src="/img/rollup_logo.png"
                  className="rollup-logo"
                />{" "}
                <span>Rollup</span>
              </button>
            </Link>
            <Link
              to="/parcel"
              aria-label="parcel project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import parcel-import`}
              >
                <img
                  width="35px"
                  height="26px"
                  alt="parcel logo"
                  src="/img/parcel_logo.png"
                  className="parcel-logo"
                />{" "}
                <span>Parcel</span>
              </button>
            </Link>
            <Link
              to="/esbuild"
              aria-label="esbuild project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import esbuild-import`}
              >
                <img
                  width="35"
                  height="35"
                  className="esbuild-logo"
                  alt="esbuild logo"
                  src="/img/esbuild_logo.png"
                />
                <span>ESBuild</span>
              </button>
            </Link>
          </div>

          <button tabIndex={-1}>
            <span className="ft-24">Or</span>
            <br />
            <br />
            Import an existing project
            <input
              type="file"
              ref={this.existingImportInput}
              accept=".json"
              disabled={this.state.loadingSample != null}
              onInput={() => void this.onExistingImportInput()}
            />
          </button>
        </div>
        <div className="sample-bar">
          <span>Or try a sample:</span>
          {BUNDLER_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="sample-button"
              disabled={this.state.loadingSample != null}
              onClick={() => void this.onLoadSample(sample)}
            >
              {this.state.loadingSample === sample.id
                ? `Loading ${sample.label}...`
                : sample.label}
            </button>
          ))}
        </div>
        {this.state.importError != null ? (
          <div
            className="error"
            style={{ color: "var(--default-text)", marginTop: 12 }}
          >
            {this.state.importError}
          </div>
        ) : null}
      </div>
    );
  }
}

export default ImportSelector;
