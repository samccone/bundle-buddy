import { Suspense, lazy } from "react";
import Header from "./Header";
import ErrorBoundry from "./ErrorBoundry";
import { getProcessedState, getResolveState } from "./routes";
import { Link, matchesPrefix, useLocation } from "./routes/router";

const Bundle = lazy(() => import("./bundle/Bundle"));
const Home = lazy(() => import("./home/Home"));
const DevPreview = import.meta.env.DEV
  ? lazy(() => import("./dev/Preview"))
  : null;

function Routes() {
  const location = useLocation();
  if (matchesPrefix(location.pathname, "/bundle")) {
    const state = getProcessedState(location.state);
    if (state == null) {
      return (
        <div>
          <Header />
          <div className="padding">
            <p>
              No bundle is loaded in this tab. Bundle data isn&apos;t kept across
              reloads.
            </p>
            <p>
              <Link to="/">Return home</Link> to import a bundle or saved
              analysis file.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div>
        <Header />
        <Bundle
          trimmedNetwork={state.trimmedNetwork}
          rollups={state.rollups}
          duplicateNodeModules={state.duplicateNodeModules}
          hierarchy={state.hierarchy}
          crossBundleDuplicates={state.crossBundleDuplicates}
          sourceCoverage={state.sourceCoverage}
        />
      </div>
    );
  }
  if (DevPreview && matchesPrefix(location.pathname, "/dev")) {
    return <DevPreview />;
  }
  return (
    <Home
      pathname={location.pathname}
      resolveState={getResolveState(location.state)}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundry>
      <div className="App">
        <div className="Page">
          <Suspense fallback={<div>Loading...</div>}>
            <Routes />
          </Suspense>
        </div>
      </div>
    </ErrorBoundry>
  );
}
