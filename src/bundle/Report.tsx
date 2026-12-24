import React from "react";
import { BundleSummary, DuplicatedFile, ProcessedImportState } from "../types";
import { getFileSize } from "./stringFormats";
import { formatBundleName } from "./overlapColors";
import OverlapNetwork from "./OverlapNetwork";

type Props = {
  duplicateNodeModules: ProcessedImportState["duplicateNodeModules"];
  crossBundleDuplicates?: DuplicatedFile[];
  bundles?: BundleSummary[];
  onSelectFile?: (fileName: string) => void;
};

export default function Report(props: Props) {
  const {
    duplicateNodeModules,
    crossBundleDuplicates,
    bundles = [],
    onSelectFile,
  } = props;

  const hasMultiBundle = bundles.length > 1;
  const totalWasted = (crossBundleDuplicates ?? []).reduce(
    (sum, d) => sum + d.wastedBytes,
    0
  );

  return (
    <div className="flex padding top-panel Report">
      <div className="left-panel" style={{ width: "25vw" }}>
        <h1 className="uppercase-header">Health Checks</h1>
      </div>
      <div style={{ width: "74vw" }}>
        <div className="report-panel">
          <div className="flex">
            <div className="vertical-center" style={{ width: "17vw" }}>
              <div className="flex align-baseline">
                <img
                  className="icon right-spacing"
                  alt="directories"
                  src="/img/folder.png"
                />

                <p className="subheader no-margin">
                  <b>
                    <small>Duplicate Node Modules</small>
                  </b>
                </p>
              </div>
            </div>
            <div className="scroll-y" style={{ width: "57vw" }}>
              {duplicateNodeModules && duplicateNodeModules.length > 0 ? (
                <div>
                  <br />
                  <table>
                    <thead className="subheader grey600">
                      <tr>
                        <th>
                          <small>Module</small>
                        </th>
                        <th>
                          <small>Dependencies</small>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {duplicateNodeModules.map((k) => {
                        return (
                          <tr key={k.key}>
                            <td>
                              <b>{k.key}</b>
                            </td>
                            <td>{k.value.join(", ")}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>
                  No duplicated node modules found{" "}
                  <span role="img" aria-label="raised-hands">
                    🙌
                  </span>
                </p>
              )}
              <div className="grey600">
                <p>
                  Run <code>{`(npm or yarn) list <package_name>`}</code> with
                  the duplicated module name to see the associations between
                  duplicated modules. To prevent this automatically see{" "}
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href="https://github.com/formidablelabs/inspectpack/"
                  >
                    inspectpack
                  </a>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>

        {(hasMultiBundle || (crossBundleDuplicates?.length ?? 0) > 0) && (
          <div className="report-panel" style={{ marginTop: 16 }}>
            <div className="flex">
              <div className="vertical-center" style={{ width: "17vw" }}>
                <div className="flex align-baseline">
                  <img
                    className="icon right-spacing"
                    alt="cross-bundle duplication"
                    src="/img/file.png"
                  />
                  <p className="subheader no-margin">
                    <b>
                      <small>Cross-Bundle Overlap</small>
                    </b>
                  </p>
                </div>
              </div>
              <div className="scroll-y" style={{ width: "57vw" }}>
                {crossBundleDuplicates && crossBundleDuplicates.length > 0 ? (
                  <div>
                    <p>
                      <b>{crossBundleDuplicates.length}</b>{" "}
                      {crossBundleDuplicates.length === 1 ? "file is" : "files are"}{" "}
                      duplicated across bundles &mdash;{" "}
                      <b>{getFileSize(totalWasted)}</b> potentially saveable by
                      code splitting.
                    </p>
                    <OverlapNetwork
                      bundles={bundles}
                      duplicates={crossBundleDuplicates}
                      onSelectFile={onSelectFile}
                    />
                    <table style={{ width: "100%", marginTop: 12 }}>
                      <thead className="subheader grey600">
                        <tr>
                          <th>
                            <small>File</small>
                          </th>
                          <th>
                            <small>Wasted</small>
                          </th>
                          <th>
                            <small>Total</small>
                          </th>
                          <th>
                            <small>Bundles</small>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {crossBundleDuplicates.slice(0, 25).map((dup) => (
                          <tr key={dup.fileName}>
                            <td>
                              {onSelectFile ? (
                                <button
                                  type="button"
                                  className="link-button"
                                  onClick={() => onSelectFile(dup.fileName)}
                                >
                                  <b>{dup.fileName}</b>
                                </button>
                              ) : (
                                <b>{dup.fileName}</b>
                              )}
                            </td>
                            <td>{getFileSize(dup.wastedBytes)}</td>
                            <td>{getFileSize(dup.totalBytes)}</td>
                            <td>
                              {dup.bundles
                                .map(
                                  (b) =>
                                    `${formatBundleName(b.name)} (${getFileSize(b.bytes)})`
                                )
                                .join(", ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {crossBundleDuplicates.length > 25 && (
                      <p style={{ fontSize: 12, marginTop: 6, color: "#595959" }}>
                        Showing top 25 of {crossBundleDuplicates.length}{" "}
                        duplicated files by wasted bytes.
                      </p>
                    )}
                  </div>
                ) : (
                  <p>
                    No duplicated code detected across bundles{" "}
                    <span role="img" aria-label="raised-hands">
                      🙌
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
