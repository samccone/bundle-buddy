import React, { Component } from "react";
import { decompressJson } from "./compression";
import { NavLink as Link } from "../routes/router";
import { ProcessedImportState } from "../types";
import { navigateToBundle } from "../routes";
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

class ImportSelector extends Component {
  existingImportInput: React.RefObject<(HTMLInputElement & { files: FileList }) | null>;

  constructor(props: {}) {
    super(props);
    this.existingImportInput = React.createRef();
  }

  async onExistingImportInput() {
    const file = this.existingImportInput.current?.files[0];
    if (file == null) {
      return;
    }

    const previousState = await decompressJson(file);
    if (!isProcessedImportState(previousState)) {
      throw new Error("invalid project export");
    }
    navigateToBundle(previousState);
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
              to="/create-react-app"
              aria-label="create-react-app project import"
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
                  alt="create react app logo"
                  src="/img/webpack_logo.png"
                />
                <span>Create React App</span>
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
              to="/rome"
              aria-label="rome project import"
              className="no-link-underline "
            >
              <button
                aria-hidden
                tabIndex={-1}
                className={`type-button project-import rome-import`}
              >
                <img
                  width="31px"
                  height="36px"
                  alt="rome logo"
                  src="/img/rome_logo.png"
                  className="rome-logo"
                />{" "}
                <span>Rome</span>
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
              onInput={async () => await this.onExistingImportInput()}
            />
          </button>
        </div>
      </div>
    );
  }
}

export default ImportSelector;
