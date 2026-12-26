# Python 代码编译 (python-compiler.chenzhi)

obox 独立用户扩展：分析 `.oix` 扩展包内的 Python 源码，调用 obox 内置 Python 3.14t + Nuitka 将全部 `.py` 文件编译为原生 `.pyd`（Windows）/ `.so`（Linux）二进制模块，清除全部 `.py` 源码并校验残留为 0 后重新打包为新的 `.oix` 文件。

## 开发与打包

```bash
cd frontend && npm install && npm run build
cd .. && node scripts/build_oix.mjs
```
