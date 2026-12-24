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
              to="/vite"
              aria-label="vite project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import`}
              >
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 32 32"
                  aria-hidden="true"
                  style={{ marginRight: 6 }}
                >
                  <path
                    fill="#646cff"
                    d="M29.8 5.9 16.9 29c-.4.7-1.4.7-1.8 0L2.2 5.9c-.4-.8.2-1.7 1.1-1.6l12.6 2.3c.2 0 .4 0 .6 0L28.7 4.3c.9-.1 1.5.8 1.1 1.6Z"
                  />
                  <path
                    fill="#ffca28"
                    d="M21.8 2.1 12.6 3.9c-.2 0-.4.2-.4.5l-.6 9.8c0 .3.3.6.6.5l2.6-.6c.3-.1.6.2.5.5l-.8 3.9c-.1.3.2.6.5.5l1.6-.5c.3-.1.6.2.5.5l-1.2 5.9c-.1.4.4.6.7.3l.2-.3 6.8-13.5c.1-.3-.1-.6-.4-.5l-2.7.5c-.3.1-.6-.2-.5-.5l1.8-6.4c.1-.3-.2-.6-.5-.5Z"
                  />
                </svg>
                <span>Vite</span>
              </button>
            </Link>
            <Link
              to="/rolldown"
              aria-label="rolldown project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import`}
              >
                <svg
                  width="30"
                  height="30"
                  viewBox="0 0 32 32"
                  aria-hidden="true"
                  style={{ marginRight: 6 }}
                >
                  <circle cx="16" cy="16" r="14" fill="#ff7e17" />
                  <path
                    d="M11 10h7a5 5 0 0 1 0 10h-3l6 6h-4.5l-5.5-6v6H11V10zm4 3.5v3h3a1.5 1.5 0 0 0 0-3h-3z"
                    fill="#fff"
                  />
                </svg>
                <span>Rolldown</span>
              </button>
            </Link>
            <Link
              to="/bun"
              aria-label="bun project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import`}
              >
                <svg
                  width="30"
                  height="30"
                  viewBox="0 0 32 32"
                  aria-hidden="true"
                  style={{ marginRight: 6 }}
                >
                  <ellipse cx="16" cy="17" rx="13" ry="10.5" fill="#fbf0df" stroke="#1f1f1f" strokeWidth="2" />
                  <circle cx="11.5" cy="16.5" r="1.8" fill="#1f1f1f" />
                  <circle cx="20.5" cy="16.5" r="1.8" fill="#1f1f1f" />
                  <path d="M13.5 20.5q2.5 2 5 0" fill="none" stroke="#1f1f1f" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <span>Bun</span>
              </button>
            </Link>
            <Link
              to="/turbopack"
              aria-label="turbopack project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import`}
              >
                <svg
                  width="30"
                  height="30"
                  viewBox="0 0 32 32"
                  aria-hidden="true"
                  style={{ marginRight: 6 }}
                >
                  <circle cx="16" cy="16" r="12" fill="none" stroke="#e61c5d" strokeWidth="3.5" strokeDasharray="56 20" />
                  <circle cx="16" cy="16" r="5" fill="#111" />
                </svg>
                <span>Turbopack</span>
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
            <Link
              to="/sourcemaps"
              aria-label="sourcemaps only import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import`}
              >
                <svg
                  width="30"
                  height="30"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ marginRight: 6 }}
                >
                  <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
                  <line x1="8" y1="2" x2="8" y2="18" />
                  <line x1="16" y1="6" x2="16" y2="22" />
                </svg>
                <span>Sourcemaps</span>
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
