import { useCallback, useEffect, useState } from "react";
import type { OboxI18nEvent, OboxThemeEvent } from "../obox";

const FALLBACK_ZH: Record<string, string> = {
  "ext.name": "Python 代码编译",
  "header.selectOix": "选择 .oix 文件",
  "header.reselect": "更换 .oix",
  "header.reanalyze": "重新分析",
  "header.runtimeReady": "Nuitka 就绪",
  "header.runtimeMissing": "未检测到 Nuitka",
  "empty.title": "选择 .oix 扩展包开始编译",
  "empty.subtitle": "分析扩展包内的全部 Python 源码，调用 obox 内置 Nuitka 编译为原生二进制模块，并重新打包为不含任何 .py 文件的新 .oix。",
  "empty.step1Title": "解析扩展包",
  "empty.step1Desc": "读取 manifest.json 并定位所有 .py 模块与包目录",
  "empty.step2Title": "Nuitka 编译",
  "empty.step2Desc": "使用内置 Python 3.14t + Nuitka 编译为 .pyd / .so",
  "empty.step3Title": "无源码重打包",
  "empty.step3Desc": "移除全部 .py 文件并校验残留为 0 后输出新 .oix",
  "empty.pathPlaceholder": "或直接粘贴本地 .oix 文件路径...",
  "empty.analyzeBtn": "分析扩展包",
  "kpi.pyFiles": "待编译 Python 文件",
  "kpi.extension": "扩展包信息",
  "kpi.target": "编译目标产物",
  "kpi.archiveSize": "原包体积 / 文件数",
  "table.title": "Python 文件清单",
  "table.colPath": "源码路径",
  "table.colKind": "模块类型",
  "table.colTarget": "目标模块",
  "table.colSize": "体积",
  "table.colStatus": "状态",
  "table.entryBadge": "入口",
  "table.pkgBadge": "包编译",
  "table.fileBadge": "单模块",
  "table.emptyPy": "该 .oix 扩展包中未发现 .py 文件，已无 Python 源码残留。",
  "status.pending": "待编译",
  "status.compiling": "编译中",
  "status.done": "已编译",
  "status.error": "失败",
  "config.title": "编译与打包配置",
  "config.outputPath": "输出 .oix 路径",
  "config.chooseOutput": "另存为...",
  "config.compiler": "C 编译器后端",
  "config.compilerAuto": "自动检测",
  "config.jobs": "并行编译线程",
  "config.jobsAuto": "自动",
  "action.compile": "编译并重新打包 .oix",
  "action.compiling": "正在通过 Nuitka 编译中...",
  "result.successTitle": "编译打包完成 · 源码残留校验为 0 个 .py",
  "result.openFolder": "在文件夹中显示",
  "result.inspectOutput": "分析输出包校验",
  "result.toggleLogs": "查看编译日志",
  "result.hideLogs": "收起编译日志",
  "result.copyLogs": "复制日志",
  "result.copied": "已复制",
  "result.manifestUpdated": "已自动更新 manifest.main 入口指向",
  "error.desktopOnly": "当前处于浏览器预览模式，Nuitka 编译需要桌面版 obox 运行时。",
  "error.noPy": "该扩展包不包含可编译的 .py 文件。",
};

export function useOboxHost() {
  const [theme, setTheme] = useState<OboxThemeEvent | null>(() => window.__oboxTheme ?? null);
  const [i18n, setI18n] = useState<OboxI18nEvent>(() => ({
    locale: window.__oboxI18n?.locale || "zh-CN",
    messages: { ...FALLBACK_ZH, ...(window.__oboxI18n?.messages ?? {}) },
  }));

  useEffect(() => {
    const obox = window.obox;
    if (!obox) return undefined;

    const dTheme = obox.window.onDidChangeTheme((next) => {
      setTheme(next);
      const root = document.documentElement;
      if (next.themeType) {
        root.setAttribute("data-theme", next.themeType);
        root.style.colorScheme = next.themeType;
      }
      if (next.glass) {
        root.setAttribute("data-glass", "true");
      } else {
        root.removeAttribute("data-glass");
      }
    });

    const dI18n = obox.l10n.onDidChange((next) => {
      setI18n({
        locale: next.locale || "zh-CN",
        messages: { ...FALLBACK_ZH, ...(next.messages ?? {}) },
      });
    });

    return () => {
      dTheme.dispose();
      dI18n.dispose();
    };
  }, []);

  const t = useCallback(
    (key: string) => i18n.messages[key] ?? FALLBACK_ZH[key] ?? key,
    [i18n.messages],
  );

  return { theme, locale: i18n.locale, t };
}
