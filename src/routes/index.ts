import { ImportResolveState, ProcessedImportState } from "../types";
import { push, replace } from "./router";

type RouteKind = "resolve" | "bundle";

let resolveState: ImportResolveState | undefined;
let processedState: ProcessedImportState | undefined;

function hasRouteKind(state: unknown, kind: RouteKind): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    "route" in state &&
    state.route === kind
  );
}

export function navigateToResolve(
  to: string,
  state: ImportResolveState,
  options?: { replace?: boolean }
) {
  resolveState = state;
  const route: { route: RouteKind } = { route: "resolve" };
  if (options?.replace) {
    replace(to, route);
  } else {
    push(to, route);
  }
}

export function navigateToBundle(state: ProcessedImportState) {
  processedState = state;
  const route: { route: RouteKind } = { route: "bundle" };
  push("/bundle", route);
}

export function getResolveState(
  historyState: unknown
): ImportResolveState | undefined {
  return hasRouteKind(historyState, "resolve") ? resolveState : undefined;
}

export function getProcessedState(
  historyState: unknown
): ProcessedImportState | undefined {
  return hasRouteKind(historyState, "bundle") ? processedState : undefined;
}
