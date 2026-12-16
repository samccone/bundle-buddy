import { Suspense, lazy } from "react";
import Header from "./Header";
import ErrorBoundry from "./ErrorBoundry";
import { getProcessedState, getResolveState } from "./routes";
import { matchesPrefix, useLocation } from "./routes/router";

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
      throw new Error("invalid state");
    }

    return (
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
