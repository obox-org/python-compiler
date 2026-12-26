export interface PyOixFileEntry {
  relPath: string;
  sizeBytes: number;
  moduleName: string;
  packageDir: string | null;
  isEntry: boolean;
  isInit: boolean;
}

export interface PyOixManifestSummary {
  id: string;
  name: string;
  version: string;
  author: string;
  runtime: string;
  main: string | null;
  target: string | null;
  description: string;
}

export interface PyAnalyzeOixResult {
  ok: boolean;
  oixPath: string;
  fileName: string;
  archiveSizeBytes: number;
  rootPrefix: string;
  manifest: PyOixManifestSummary | null;
  pythonFiles: PyOixFileEntry[];
  existingBinaries: string[];
  totalEntries: number;
  otherFilesCount: number;
  pythonReady: boolean;
  nuitkaVersion: string | null;
  pythonVersion: string | null;
  targetPlatform: string;
  binaryExt: ".pyd" | ".so";
  error?: string;
}

export interface PyCompileOixOptions {
  sourceOixPath: string;
  outputOixPath?: string;
  compiler?: "auto" | "mingw64" | "msvc" | "clang" | "gcc";
  jobs?: number;
  includePackages?: string[];
  timeoutMs?: number;
}

export interface PyCompiledOixModuleItem {
  sourceRelPath: string;
  kind: "file" | "package";
  moduleName: string;
  outputRelPath: string | null;
  sizeBytes: number;
  durationMs: number;
  ok: boolean;
  error?: string;
}

export interface PyCompileOixResult {
  ok: boolean;
  sourceOixPath: string;
  outputOixPath: string | null;
  outputSizeBytes: number;
  compiledModules: PyCompiledOixModuleItem[];
  removedPyCount: number;
  remainingPyCount: number;
  manifestUpdated: boolean;
  updatedMain: string | null;
  totalDurationMs: number;
  logs: string;
  error?: string;
}

export interface PyRuntimeInfo {
  pythonDir: string;
  pythonExecutable: string | null;
  pydPath: string | null;
  ready: boolean;
  pythonVersion?: string;
  freeThreaded?: boolean;
  packages: {
    numpy: string | null;
    pandas: string | null;
    matplotlib: string | null;
    pip: string | null;
    paramiko: string | null;
    nuitka: string | null;
  };
  error?: string;
}

export interface OboxThemeEvent {
  themeId: string;
  themeType: "light" | "dark";
  glass?: boolean;
  tokens?: Record<string, string>;
  locale?: string;
}

export interface OboxI18nEvent {
  locale: string;
  fallbackLocale?: string;
  messages: Record<string, string>;
}

declare global {
  interface Window {
    __oboxTheme?: OboxThemeEvent;
    __oboxI18n?: OboxI18nEvent;
    obox?: {
      window: {
        showOpenDialog(opts?: {
          title?: string;
          defaultPath?: string;
          canSelectFiles?: boolean;
          canSelectFolders?: boolean;
          canSelectMany?: boolean;
          filters?: Record<string, string[]>;
        }): Promise<string[] | undefined>;
        showSaveDialog(opts?: {
          title?: string;
          defaultPath?: string;
          filters?: Record<string, string[]>;
        }): Promise<string | undefined>;
        showInformationMessage(msg: string): Promise<string | undefined>;
        showErrorMessage(msg: string): Promise<string | undefined>;
        onDidChangeTheme(cb: (theme: OboxThemeEvent) => void): { dispose(): void };
      };
      l10n: {
        onDidChange(cb: (i18n: OboxI18nEvent) => void): { dispose(): void };
      };
      env: {
        clipboard: {
          writeText(text: string): Promise<void>;
        };
        showItemInFolder(targetPath: string): Promise<boolean>;
      };
      python: {
        getRuntimeInfo(): Promise<PyRuntimeInfo>;
        analyzeOix(oixPath: string): Promise<PyAnalyzeOixResult>;
        compileOix(options: PyCompileOixOptions): Promise<PyCompileOixResult>;
      };
    };
  }
}

export {};
