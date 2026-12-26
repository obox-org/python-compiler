import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCode2,
  FolderOpen,
  Loader2,
  Package,
  Play,
  RefreshCw,
  SearchCheck,
  Terminal,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useOboxHost } from "./hooks/useOboxHost";
import type {
  PyAnalyzeOixResult,
  PyCompileOixResult,
  PyCompiledOixModuleItem,
  PyRuntimeInfo,
} from "./obox";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0ms";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function normalizePosixPath(p: string): string {
  return p.replace(/\\/g, "/");
}

function defaultOutputPathFor(sourceOixPath: string): string {
  const norm = normalizePosixPath(sourceOixPath.trim());
  if (!norm) return "";
  if (norm.toLowerCase().endsWith(".oix")) {
    return `${norm.slice(0, -4)}-compiled.oix`;
  }
  return `${norm}-compiled.oix`;
}

export function App() {
  const { t } = useOboxHost();

  const [runtime, setRuntime] = useState<PyRuntimeInfo | null>(null);
  const [manualPath, setManualPath] = useState("");
  const [analysis, setAnalysis] = useState<PyAnalyzeOixResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const [outputPath, setOutputPath] = useState("");
  const [compiler, setCompiler] = useState<"auto" | "mingw64" | "msvc" | "clang" | "gcc">("auto");
  const [jobs, setJobs] = useState<string>("auto");

  const [compiling, setCompiling] = useState(false);
  const [compileResult, setCompileResult] = useState<PyCompileOixResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showLogs, setShowLogs] = useState(false);
  const [copiedLogs, setCopiedLogs] = useState(false);

  const hasHost = Boolean(window.obox?.python?.analyzeOix);

  // Load embedded Python + Nuitka readiness on mount
  useEffect(() => {
    if (!window.obox?.python?.getRuntimeInfo) return;
    let active = true;
    void window.obox.python
      .getRuntimeInfo()
      .then((info) => {
        if (active) setRuntime(info);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const analyzeFile = useCallback(
    async (filePath: string) => {
      const cleaned = filePath.trim();
      if (!cleaned) return;
      if (!window.obox?.python?.analyzeOix) {
        setErrorMsg(t("error.desktopOnly"));
        return;
      }
      setAnalyzing(true);
      setErrorMsg(null);
      setCompileResult(null);
      setShowLogs(false);
      try {
        const res = await window.obox.python.analyzeOix(cleaned);
        if (!res.ok) {
          setAnalysis(null);
          setErrorMsg(res.error || "Failed to analyze .oix archive");
        } else {
          setAnalysis(res);
          setManualPath(res.oixPath);
          setOutputPath(defaultOutputPathFor(res.oixPath));
        }
      } catch (err) {
        setAnalysis(null);
        setErrorMsg(err instanceof Error ? err.message : String(err));
      } finally {
        setAnalyzing(false);
      }
    },
    [t],
  );

  const handlePickOix = useCallback(async () => {
    if (!window.obox?.window?.showOpenDialog) {
      setErrorMsg(t("error.desktopOnly"));
      return;
    }
    try {
      const selected = await window.obox.window.showOpenDialog({
        title: t("header.selectOix"),
        canSelectFiles: true,
        canSelectFolders: false,
        canSelectMany: false,
        filters: { "obox Extension (.oix)": ["oix"] },
      });
      if (selected && selected.length > 0 && selected[0]) {
        await analyzeFile(selected[0]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }, [analyzeFile, t]);

  const handleChooseOutputPath = useCallback(async () => {
    if (!window.obox?.window?.showSaveDialog) return;
    try {
      const picked = await window.obox.window.showSaveDialog({
        title: t("config.outputPath"),
        defaultPath: outputPath || (analysis ? defaultOutputPathFor(analysis.oixPath) : "compiled.oix"),
        filters: { "obox Extension (.oix)": ["oix"] },
      });
      if (picked && picked.trim()) {
        setOutputPath(normalizePosixPath(picked.trim()));
      }
    } catch {
      // Ignore canceled dialog
    }
  }, [analysis, outputPath, t]);

  const handleCompile = useCallback(async () => {
    if (!analysis || !analysis.ok) return;
    if (analysis.pythonFiles.length === 0) {
      setErrorMsg(t("error.noPy"));
      return;
    }
    if (!window.obox?.python?.compileOix) {
      setErrorMsg(t("error.desktopOnly"));
      return;
    }
    setCompiling(true);
    setErrorMsg(null);
    setCompileResult(null);
    try {
      const parsedJobs = jobs === "auto" ? undefined : Number(jobs);
      const res = await window.obox.python.compileOix({
        sourceOixPath: analysis.oixPath,
        outputOixPath: outputPath.trim() || undefined,
        compiler,
        jobs: parsedJobs && Number.isFinite(parsedJobs) ? parsedJobs : undefined,
      });
      setCompileResult(res);
      if (!res.ok) {
        setErrorMsg(res.error || "Compilation failed");
        setShowLogs(true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setCompiling(false);
    }
  }, [analysis, compiler, jobs, outputPath, t]);

  const handleCopyLogs = useCallback(async () => {
    if (!compileResult?.logs) return;
    try {
      await window.obox?.env?.clipboard?.writeText(compileResult.logs);
      setCopiedLogs(true);
      window.setTimeout(() => setCopiedLogs(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  }, [compileResult]);

  // Map compilation status back onto each discovered Python file row
  const statusBySource = useMemo(() => {
    const map = new Map<string, PyCompiledOixModuleItem>();
    if (!compileResult) return map;
    for (const item of compileResult.compiledModules) {
      map.set(item.sourceRelPath, item);
    }
    return map;
  }, [compileResult]);

  const nuitkaReady = Boolean(
    analysis ? analysis.pythonReady : runtime?.ready && runtime.packages.nuitka,
  );
  const nuitkaVer = analysis?.nuitkaVersion ?? runtime?.packages.nuitka ?? null;
  const pyVer = analysis?.pythonVersion ?? runtime?.pythonVersion ?? null;
  const binaryExt = analysis?.binaryExt ?? ".pyd";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-icon" aria-hidden="true">
            <FileCode2 size={14} />
          </div>
          <span className="brand-title">{t("ext.name")}</span>
          <div className="runtime-indicator">
            <span className={`status-dot ${nuitkaReady ? "ready" : "warn"}`} />
            <span>
              {nuitkaReady
                ? `${t("header.runtimeReady")}${nuitkaVer ? ` · Nuitka ${nuitkaVer}` : ""}${pyVer ? ` · Py ${pyVer}` : ""}`
                : t("header.runtimeMissing")}
            </span>
          </div>
        </div>
        <div className="topbar-actions">
          {analysis && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={analyzing || compiling}
              onClick={() => void analyzeFile(analysis.oixPath)}
            >
              <RefreshCw size={13} className={analyzing ? "spin" : ""} />
              <span>{t("header.reanalyze")}</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={analyzing || compiling}
            onClick={() => void handlePickOix()}
          >
            <FolderOpen size={13} />
            <span>{analysis ? t("header.reselect") : t("header.selectOix")}</span>
          </button>
        </div>
      </header>

      <main className="main-scroll">
        <div className="workspace-container">
          {errorMsg && (
            <div className="banner banner-error" role="alert">
              <div className="banner-row">
                <div className="banner-title">
                  <AlertCircle size={15} />
                  <span>{errorMsg}</span>
                </div>
              </div>
            </div>
          )}

          {!analysis ? (
            <div className="empty-stage">
              <section className="empty-card">
                <div className="empty-header">
                  <h1 className="empty-title">{t("empty.title")}</h1>
                  <p className="empty-desc">{t("empty.subtitle")}</p>
                </div>

                <div className="pipeline-grid">
                  <div className="pipeline-step">
                    <span className="step-num mono">01</span>
                    <span className="step-title">{t("empty.step1Title")}</span>
                    <span className="step-desc">{t("empty.step1Desc")}</span>
                  </div>
                  <div className="pipeline-step">
                    <span className="step-num mono">02</span>
                    <span className="step-title">{t("empty.step2Title")}</span>
                    <span className="step-desc">{t("empty.step2Desc")}</span>
                  </div>
                  <div className="pipeline-step">
                    <span className="step-num mono">03</span>
                    <span className="step-title">{t("empty.step3Title")}</span>
                    <span className="step-desc">{t("empty.step3Desc")}</span>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    disabled={analyzing || !hasHost}
                    onClick={() => void handlePickOix()}
                  >
                    {analyzing ? (
                      <Loader2 size={14} className="spin" />
                    ) : (
                      <FolderOpen size={14} />
                    )}
                    <span>{t("header.selectOix")}</span>
                  </button>
                </div>

                <form
                  className="path-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void analyzeFile(manualPath);
                  }}
                >
                  <input
                    className="input mono"
                    type="text"
                    value={manualPath}
                    onChange={(e) => setManualPath(e.target.value)}
                    placeholder={t("empty.pathPlaceholder")}
                    disabled={analyzing}
                  />
                  <button
                    type="submit"
                    className="btn"
                    disabled={analyzing || !manualPath.trim()}
                  >
                    {t("empty.analyzeBtn")}
                  </button>
                </form>
              </section>
            </div>
          ) : (
            <>
              {/* 4-cell KPI summary */}
              <section className="kpi-strip">
                <div className="kpi-cell">
                  <span className="kpi-label">{t("kpi.pyFiles")}</span>
                  <span className="kpi-value mono tabular">
                    {analysis.pythonFiles.length}
                  </span>
                  <span className="kpi-sub">
                    {analysis.existingBinaries.length > 0
                      ? `+${analysis.existingBinaries.length} binary`
                      : `${analysis.otherFilesCount} other assets`}
                  </span>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">{t("kpi.extension")}</span>
                  <span className="kpi-value">
                    {analysis.manifest?.name || analysis.fileName}
                  </span>
                  <span className="kpi-sub mono">
                    {analysis.manifest
                      ? `${analysis.manifest.id} · v${analysis.manifest.version}`
                      : analysis.fileName}
                  </span>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">{t("kpi.target")}</span>
                  <span className="kpi-value mono">{binaryExt}</span>
                  <span className="kpi-sub mono">{analysis.targetPlatform}</span>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">{t("kpi.archiveSize")}</span>
                  <span className="kpi-value mono tabular">
                    {formatBytes(analysis.archiveSizeBytes)}
                  </span>
                  <span className="kpi-sub tabular">
                    {analysis.totalEntries} files
                  </span>
                </div>
              </section>

              {/* Success Result Banner */}
              {compileResult && compileResult.ok && (
                <section className="banner banner-success">
                  <div className="banner-row">
                    <div className="banner-title">
                      <CheckCircle2 size={16} />
                      <span>{t("result.successTitle")}</span>
                    </div>
                    <div className="banner-actions">
                      {compileResult.outputOixPath && (
                        <>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => void analyzeFile(compileResult.outputOixPath!)}
                          >
                            <SearchCheck size={13} />
                            <span>{t("result.inspectOutput")}</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() =>
                              void window.obox?.env?.showItemInFolder(compileResult.outputOixPath!)
                            }
                          >
                            <FolderOpen size={13} />
                            <span>{t("result.openFolder")}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="result-meta mono tabular">
                    <span>{compileResult.outputOixPath}</span>
                    <span>{formatBytes(compileResult.outputSizeBytes)}</span>
                    <span>{compileResult.compiledModules.length} → {binaryExt}</span>
                    <span>-{compileResult.removedPyCount} .py</span>
                    <span>{formatDuration(compileResult.totalDurationMs)}</span>
                  </div>
                  {compileResult.manifestUpdated && compileResult.updatedMain && (
                    <div className="kpi-sub mono">
                      {t("result.manifestUpdated")}: {compileResult.updatedMain}
                    </div>
                  )}
                </section>
              )}

              {/* Python File Inventory Table */}
              <section className="panel">
                <div className="panel-header">
                  <div className="panel-title">
                    <Package size={14} />
                    <span>{t("table.title")}</span>
                  </div>
                  <span className="panel-meta mono tabular">
                    {analysis.pythonFiles.length} .py
                  </span>
                </div>

                {analysis.pythonFiles.length === 0 ? (
                  <div className="empty-table">{t("table.emptyPy")}</div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t("table.colPath")}</th>
                        <th>{t("table.colKind")}</th>
                        <th>{t("table.colTarget")}</th>
                        <th className="th-right">{t("table.colSize")}</th>
                        <th className="th-right">{t("table.colStatus")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.pythonFiles.map((file) => {
                        const lookupKey = file.packageDir ? `${file.packageDir}/` : file.relPath;
                        const compiled = statusBySource.get(lookupKey);
                        const targetRel = compiled?.outputRelPath
                          ? compiled.outputRelPath
                          : file.packageDir
                            ? `${file.packageDir}${binaryExt}`
                            : `${file.moduleName}${binaryExt}`;

                        let statusKey: "pending" | "compiling" | "done" | "error" = "pending";
                        if (compiling) statusKey = "compiling";
                        else if (compiled) statusKey = compiled.ok ? "done" : "error";

                        return (
                          <tr key={file.relPath}>
                            <td className="mono">
                              {file.relPath}
                              {file.isEntry && (
                                <span className="entry-mark">[{t("table.entryBadge")}]</span>
                              )}
                            </td>
                            <td>
                              <span className="kind-tag">
                                {file.packageDir ? t("table.pkgBadge") : t("table.fileBadge")}
                              </span>
                            </td>
                            <td className="mono" style={{ color: "var(--wb-text-secondary)" }}>
                              {targetRel}
                            </td>
                            <td className="td-right mono tabular">
                              {formatBytes(file.sizeBytes)}
                            </td>
                            <td className="td-right">
                              <span className={`status-text ${statusKey}`}>
                                {statusKey === "compiling" && (
                                  <Loader2 size={12} className="spin" />
                                )}
                                {statusKey === "done" && <CheckCircle2 size={12} />}
                                {statusKey === "error" && <AlertCircle size={12} />}
                                <span>{t(`status.${statusKey}`)}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>

              {/* Build & Package Configuration Panel */}
              <section className="panel">
                <div className="panel-header">
                  <div className="panel-title">
                    <Terminal size={14} />
                    <span>{t("config.title")}</span>
                  </div>
                  {compileResult?.logs && (
                    <div style={{ display: "flex", gap: "6px" }}>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setShowLogs((v) => !v)}
                      >
                        {showLogs ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        <span>{showLogs ? t("result.hideLogs") : t("result.toggleLogs")}</span>
                      </button>
                      {showLogs && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => void handleCopyLogs()}
                        >
                          <Copy size={12} />
                          <span>{copiedLogs ? t("result.copied") : t("result.copyLogs")}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="config-body">
                  <div className="config-grid">
                    <div className="field">
                      <label className="field-label" htmlFor="outputPathInput">
                        {t("config.outputPath")}
                      </label>
                      <div className="path-row">
                        <input
                          id="outputPathInput"
                          className="input mono"
                          type="text"
                          value={outputPath}
                          onChange={(e) => setOutputPath(normalizePosixPath(e.target.value))}
                          disabled={compiling}
                        />
                        <button
                          type="button"
                          className="btn"
                          disabled={compiling}
                          onClick={() => void handleChooseOutputPath()}
                        >
                          {t("config.chooseOutput")}
                        </button>
                      </div>
                    </div>

                    <div className="field">
                      <label className="field-label" htmlFor="compilerSelect">
                        {t("config.compiler")}
                      </label>
                      <select
                        id="compilerSelect"
                        className="select"
                        value={compiler}
                        onChange={(e) =>
                          setCompiler(
                            e.target.value as "auto" | "mingw64" | "msvc" | "clang" | "gcc",
                          )
                        }
                        disabled={compiling}
                      >
                        <option value="auto">{t("config.compilerAuto")}</option>
                        <option value="mingw64">MinGW64</option>
                        <option value="msvc">MSVC</option>
                        <option value="clang">Clang</option>
                        <option value="gcc">GCC</option>
                      </select>
                    </div>

                    <div className="field">
                      <label className="field-label" htmlFor="jobsSelect">
                        {t("config.jobs")}
                      </label>
                      <select
                        id="jobsSelect"
                        className="select"
                        value={jobs}
                        onChange={(e) => setJobs(e.target.value)}
                        disabled={compiling}
                      >
                        <option value="auto">{t("config.jobsAuto")}</option>
                        <option value="2">2</option>
                        <option value="4">4</option>
                        <option value="8">8</option>
                      </select>
                    </div>
                  </div>

                  {showLogs && compileResult?.logs && (
                    <pre className="log-box mono">{compileResult.logs}</pre>
                  )}

                  <div className="config-footer">
                    <span className="source-path-caption mono" title={analysis.oixPath}>
                      {analysis.oixPath}
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-lg"
                      disabled={compiling || analysis.pythonFiles.length === 0 || !nuitkaReady}
                      onClick={() => void handleCompile()}
                    >
                      {compiling ? (
                        <Loader2 size={14} className="spin" />
                      ) : (
                        <Play size={14} />
                      )}
                      <span>{compiling ? t("action.compiling") : t("action.compile")}</span>
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
export default App;
