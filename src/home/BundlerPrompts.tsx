import React, { useEffect, useRef, useState } from "react";
import { Link } from "../routes/router";
import { toClipboard } from "../import/clipboard";
import { ImportTypes } from "../types";

export interface BundlerPrompt {
  type: ImportTypes;
  name: string;
  uploadLabel: string;
  summary: string;
  command?: string;
  hint?: string;
}

export const BUNDLER_PROMPTS: ReadonlyArray<BundlerPrompt> = [
  {
    type: ImportTypes.VITE,
    name: "Vite",
    uploadLabel: "Upload graph.json + .map",
    summary: "Enable build.sourcemap and emit graph.json via buildEnd().",
    command: `build: { sourcemap: true }`,
  },
  {
    type: ImportTypes.ROLLDOWN,
    name: "Rolldown (Oxc)",
    uploadLabel: "Upload analyze-data.json",
    summary:
      "Single-file JSON via built-in bundleAnalyzerPlugin (no sourcemaps needed).",
    command: `bundleAnalyzerPlugin({ fileName: 'analyze-data.json', format: 'json' })`,
  },
  {
    type: ImportTypes.BUN,
    name: "Bun",
    uploadLabel: "Upload metafile.json",
    summary:
      "Single-file esbuild-compatible metafile from bun build or Bun.build().",
    command: `bun build ./src/index.ts --outdir ./dist --metafile=metafile.json`,
  },
  {
    type: ImportTypes.ESBUILD,
    name: "esbuild",
    uploadLabel: "Upload esbuild.json",
    summary: "Single-file build metafile with full input/output byte breakdown.",
    command: `esbuild src/index.ts --bundle --metafile=esbuild.json`,
  },
  {
    type: ImportTypes.RSPACK,
    name: "Rspack",
    uploadLabel: "Upload stats.json + .map",
    summary: "Enable stats: { modules: true, reasons: true } and source-map.",
    command: `rspack build --json stats.json`,
  },
  {
    type: ImportTypes.TURBOPACK,
    name: "Turbopack (Next.js)",
    uploadLabel: "Upload webpack-stats.json + .map",
    summary:
      "Export Webpack-compatible stats JSON alongside Next.js sourcemaps.",
    command: `TURBOPACK_STATS=1 next build`,
  },
  {
    type: ImportTypes.WEBPACK,
    name: "Webpack",
    uploadLabel: "Upload stats.json + .map",
    summary: "Enable devtool: 'source-map' and emit profile stats JSON.",
    command: `webpack --profile --json > stats.json`,
  },
  {
    type: ImportTypes.ROLLUP,
    name: "Rollup",
    uploadLabel: "Upload graph.json + .map",
    summary:
      "Enable output.sourcemap: true and write module edges in buildEnd().",
    command: `output: { sourcemap: true }`,
  },
  {
    type: ImportTypes.PARCEL,
    name: "Parcel",
    uploadLabel: "Upload bundle-buddy.json + .map",
    summary:
      "Built-in Parcel 2 reporter emits bundle-buddy.json and sourcemaps.",
    command: `BUNDLE_BUDDY=1 parcel build`,
  },
  {
    type: ImportTypes.SOURCEMAPS,
    name: "Sourcemaps Only",
    uploadLabel: "Drop .map files",
    summary:
      "Zero config — drop .js.map files from any bundler straight to analysis.",
    hint: "Select one or more *.js.map files",
  },
];

type Props = {
  onSelectBundler?: () => void;
};

export default function BundlerPrompts({ onSelectBundler }: Props) {
  const [copiedType, setCopiedType] = useState<ImportTypes | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef(false);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy(prompt: BundlerPrompt) {
    if (!prompt.command) return;
    try {
      await toClipboard(prompt.command);
      if (unmountedRef.current) return;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      setCopiedType(prompt.type);
      setAnnouncement(`Copied ${prompt.name} command to clipboard`);
      timerRef.current = setTimeout(() => {
        if (!unmountedRef.current) {
          setCopiedType(null);
          setAnnouncement("");
        }
      }, 1500);
    } catch {
      if (!unmountedRef.current) {
        setAnnouncement(`Could not copy ${prompt.name} command`);
      }
    }
  }

  return (
    <div className="bundler-prompts">
      <p className="ft-18" style={{ marginTop: 0 }}>
        Generate your bundle metadata in one command:
      </p>
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
      <div className="prompt-grid">
        {BUNDLER_PROMPTS.map((prompt) => {
          const isCopied = copiedType === prompt.type;
          return (
            <div key={prompt.type} className="prompt-card">
              <div className="prompt-card-header">
                <h3 className="prompt-title">{prompt.name}</h3>
                <Link
                  to={`/${prompt.type}`}
                  className="prompt-cta-link"
                  aria-label={`${prompt.uploadLabel} for ${prompt.name}`}
                  onClick={(e) => {
                    if (
                      !e.defaultPrevented &&
                      e.button === 0 &&
                      !e.metaKey &&
                      !e.ctrlKey &&
                      !e.shiftKey &&
                      !e.altKey
                    ) {
                      onSelectBundler?.();
                    }
                  }}
                >
                  {prompt.uploadLabel} &rarr;
                </Link>
              </div>
              <p className="prompt-summary">{prompt.summary}</p>
              {prompt.command ? (
                <div className="prompt-code-row">
                  <code tabIndex={0}>{prompt.command}</code>
                  <button
                    type="button"
                    className="prompt-copy-btn"
                    aria-label={
                      isCopied
                        ? `Copied ${prompt.name} command`
                        : `Copy ${prompt.name} command`
                    }
                    onClick={() => void handleCopy(prompt)}
                  >
                    {isCopied ? "Copied" : "Copy"}
                  </button>
                </div>
              ) : (
                <div className="prompt-code-row">
                  <span className="prompt-hint">{prompt.hint}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
