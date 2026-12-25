import { ProcessedImportState } from "../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isProcessedImportState(
  value: unknown
): value is ProcessedImportState {
  if (!isRecord(value)) return false;
  if (!isRecord(value.trimmedNetwork) || !isRecord(value.rollups)) return false;
  if (
    !Array.isArray(value.trimmedNetwork.nodes) ||
    !Array.isArray(value.trimmedNetwork.edges)
  ) {
    return false;
  }
  if (
    typeof value.rollups.value !== "number" ||
    !Number.isFinite(value.rollups.value) ||
    !Array.isArray(value.rollups.fileTypes) ||
    !Array.isArray(value.rollups.directories)
  ) {
    return false;
  }
  return (
    Array.isArray(value.duplicateNodeModules) && Array.isArray(value.hierarchy)
  );
}
