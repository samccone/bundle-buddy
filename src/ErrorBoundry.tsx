import React, { Component } from "react";
import * as Sentry from "@sentry/browser";
import { ReportErrorUri } from "./report_error";

if (import.meta.env.PROD) {
  Sentry.init({
    dsn: "https://9e475abe454047779775876c0d1af187@sentry.io/1365297",
    // Keep v4's conservative defaults (v11 enables these by default).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
  });
}

class ErrorBoundry extends Component<
  React.PropsWithChildren,
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    if (import.meta.env.PROD) {
      Sentry.captureException(error, { extra: { ...errorInfo } });
    } else {
      console.error(error, errorInfo);
    }
  }

  render() {
    if (this.state.error) {
      const errorReport = new ReportErrorUri();
      errorReport.addError("Uncaught application error", this.state.error);

      return (
        <div>
          <p>
            <span role="img" aria-label="shrug emoji">
              🤷
            </span>{" "}
            error encountered, please&nbsp;
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={errorReport.toUri()}
            >
              file a bug!
            </a>
          </p>
          <pre>
            {this.state.error.message}
            <br />
            ---------------
            <br />
            {this.state.error.stack}
          </pre>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundry;
