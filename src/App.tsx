import React, { Suspense, lazy } from "react";
import Header from "./Header";
import ErrorBoundry from "./ErrorBoundry";
import { getProcessedState, getResolveState } from "./routes";
import { matchesPrefix, useLocation } from "./routes/router";

const Bundle = lazy(() => import("./bundle/Bundle"));
const Home = lazy(() => import("./home/Home"));
const DevPreview = import.meta.env.DEV
  ? lazy(() => import("./dev/Preview"))
  : null;

export default function App() {
  const location = useLocation();

  let page: React.ReactNode;
  if (matchesPrefix(location.pathname, "/bundle")) {
    const state = getProcessedState(location.state);
    if (state == null) {
      throw new Error("invalid state");
    }

    page = (
      <div>
        <Header />
        <Bundle
          trimmedNetwork={state.trimmedNetwork}
          rollups={state.rollups}
          duplicateNodeModules={state.duplicateNodeModules}
          hierarchy={state.hierarchy}
        />
      </div>
    );
  } else if (DevPreview && matchesPrefix(location.pathname, "/dev")) {
    page = <DevPreview />;
  } else {
    page = (
      <Home
        pathname={location.pathname}
        resolveState={getResolveState(location.state)}
      />
    );
  }

  return (
    <ErrorBoundry>
      <div className="App">
        <div className="Page">
          <Suspense fallback={<div>Loading...</div>}>{page}</Suspense>
        </div>
      </div>
    </ErrorBoundry>
  );
}
