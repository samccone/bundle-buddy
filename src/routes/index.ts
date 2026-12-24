import { ImportResolveState, ProcessedImportState } from "../types";
import { push, replace } from "./router";

type RouteKind = "resolve" | "bundle";

let nextEntryId = 1;
const resolveStates = new Map<number, ImportResolveState>();
const processedStates = new Map<number, ProcessedImportState>();

function readEntryId(state: unknown, kind: RouteKind): number | undefined {
  if (
    typeof state === "object" &&
    state !== null &&
    "route" in state &&
    state.route === kind &&
    "id" in state &&
    typeof state.id === "number"
  ) {
    return state.id;
  }
  return undefined;
}

export function navigateToResolve(
  to: string,
  state: ImportResolveState,
  options?: { replace?: boolean }
) {
  const existingId = options?.replace
    ? readEntryId(window.history.state, "resolve")
    : undefined;
  const id = existingId ?? nextEntryId++;
  resolveStates.set(id, state);
  const route: { route: RouteKind; id: number } = { route: "resolve", id };
  if (options?.replace) {
    replace(to, route);
  } else {
    push(to, route);
  }
}

export function navigateToBundle(state: ProcessedImportState) {
  const id = nextEntryId++;
  processedStates.set(id, state);
  push("/bundle", { route: "bundle" satisfies RouteKind, id });
}

export function getResolveState(
  historyState: unknown
): ImportResolveState | undefined {
  const id = readEntryId(historyState, "resolve");
  return id === undefined ? undefined : resolveStates.get(id);
}

export function getProcessedState(
  historyState: unknown
): ProcessedImportState | undefined {
  const id = readEntryId(historyState, "bundle");
  return id === undefined ? undefined : processedStates.get(id);
}
