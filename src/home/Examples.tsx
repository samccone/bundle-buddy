import React, { useEffect, useRef, useState } from "react";
import { navigateToBundle } from "../routes";
import { isProcessedImportState } from "../import/validate";

export interface ExampleProject {
  id: string;
  name: string;
  repo: string;
  repoUrl: string;
  bundler: string;
  stats: string;
  description: string;
  fileName: string;
}

export const EXAMPLE_PROJECTS: ReadonlyArray<ExampleProject> = [
  {
    id: "d3-esbuild-multichunk",
    name: "D3 Hierarchy & Scale",
    repo: "d3/d3-scale",
    repoUrl: "https://github.com/d3/d3-scale",
    bundler: "esbuild",
    stats: "2 chunks · 68 KB · 19 shared files",
    description:
      "Multi-entry visualization bundle with real cross-chunk duplication, Overlap Network, and line-level Source Coverage.",
    fileName: "d3-esbuild-multichunk.json",
  },
  {
    id: "bundle-buddy-rolldown",
    name: "Bundle Buddy (Self)",
    repo: "samccone/bundle-buddy",
    repoUrl: "https://github.com/samccone/bundle-buddy",
    bundler: "Vite 8 / Rolldown",
    stats: "4 chunks · 1.91 MB",
    description:
      "This app bundled with Vite 8 & Rolldown's native bundleAnalyzerPlugin showing React 19, D3, and lazy route chunks.",
    fileName: "bundle-buddy-rolldown.json",
  },
  {
    id: "rspack-react",
    name: "Rspack React App",
    repo: "web-infra-dev/rspack",
    repoUrl: "https://github.com/web-infra-dev/rspack",
    bundler: "Rspack",
    stats: "3 chunks · 278 KB",
    description:
      "Multi-chunk Rspack build with React DOM, stats.json module graph, and line-level sourcemap coverage.",
    fileName: "rspack-react.json",
  },
  {
    id: "rollup-browser",
    name: "Rollup Browser",
    repo: "rollup/rollup",
    repoUrl: "https://github.com/rollup/rollup",
    bundler: "Rollup",
    stats: "1 bundle · 333 KB",
    description:
      "Rollup's own browser build with Acorn AST parser and full dependency ripple graph.",
    fileName: "rollup-browser.json",
  },
];

function exampleUrl(fileName: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}examples/${fileName}`;
}

export default function Examples() {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function openExample(example: ExampleProject) {
    if (loadingId === example.id) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoadingId(example.id);
    setError(null);
    try {
      const res = await fetch(exampleUrl(example.fileName), {
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: unknown = await res.json();
      if (controller.signal.aborted) return;
      if (!isProcessedImportState(data)) {
        throw new Error("Invalid example dataset");
      }
      setLoadingId(null);
      navigateToBundle(data);
      window.scrollTo?.(0, 0);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(
        `Failed to load ${example.name}: ${
          e instanceof Error ? e.message : String(e)
        }`
      );
      setLoadingId(null);
    }
  }

  return (
    <div className="examples-section">
      <p className="ft-18" style={{ marginTop: 0 }}>
        Or click an open-source bundle to explore right away:
      </p>
      {error && (
        <div className="error" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}
      <div className="example-grid">
        {EXAMPLE_PROJECTS.map((example) => {
          const isLoading = loadingId === example.id;
          return (
            <div key={example.id} className="example-card">
              <div className="example-card-top">
                <span className="example-badge">{example.bundler}</span>
                <a
                  href={example.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="example-repo-link"
                  aria-label={`${example.repo} on GitHub (opens in new tab)`}
                >
                  {example.repo}
                </a>
              </div>
              <h3 className="example-title">{example.name}</h3>
              <p className="example-stats">{example.stats}</p>
              <p className="example-desc">{example.description}</p>
              <button
                type="button"
                className="example-open-btn"
                aria-busy={isLoading}
                aria-label={
                  isLoading
                    ? `Loading… ${example.name}`
                    : `Explore bundle: ${example.name}`
                }
                onClick={() => void openExample(example)}
              >
                {isLoading ? "Loading…" : "Explore bundle →"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
