# Developing LAMMPS Studio

The workbench is plain JavaScript running in a local Node process and a browser window. No npm dependencies are needed for normal operation. Use Node 22+ on Windows x64. Run npm start, npm test and, with Chrome and Playwright available, npm run test:ui. Keep solver runs in a writable local workspace. Report the Studio and solver versions, a minimal model, reproduction steps and expected results. Never commit unpublished project data or local paths.

## DeepSeek adapter

The local workbench posts JSON to /deepseek with the matching loopback Origin and X-Studio-Client set to assistant. The client supplies the request, model, current parameters and compact statistics. The server adds its own solver status and catalog. It sends outbound requests only to https://api.deepseek.com/chat/completions, with redirects disabled. Keys may be entered per window or supplied through DEEPSEEK_API_KEY before startup. Do not put a key in source files or projects.

The adapter returns either an answer or one validated proposal. Preview and approval occur in assistant.js. To extend it, update the module guide, schema and validation in deepseek.js, then bind a reviewed action to a workbench operation. Never run arbitrary model-generated code. Run node deepseek-test.js for offline contract tests and node deepseek-ui-test.js with Playwright, Chrome and a bundled engine for end-to-end testing. The tests simulate provider responses.

## Extension points

| Component | Files | Contract |
| --- | --- | --- |
| Solver | runtime.js, server.js, legacy.js | Discovery, capability check, explicit choice, environment and launch. Reuse the same registry for frame reconstruction. |
| Materials | catalog.js, potentials/catalog.json, engine.js | Declare elements, masses, crystal data and potential metadata. Preserve references and validate atom types. |
| Geometry | crystal.js, geometry.js, domain.js, view.js | Keep rendering, fill regions, layer masks and box dimensions consistent. |
| Analysis | research.js, science.js, mechanics.js, results.js, units.js | Register the field, dimension and raw statistic. Test units and selection invariance before adding export columns. |
| Languages | language.js, settings.js | Keep original identifiers, option values, file names and logs stable. Add Chinese and English labels and test both languages. |
| Projects | storage.js, workspace.js | Preserve previous archives, supply defaults for new fields, never take executable paths from projects. |

## Local integration

The service listens on loopback. It is intended for trusted local use. Use POST with application/json and the port selected in Settings. POST /info with {} returns the active solver and preferences. POST /solvers with {} discovers local candidates without running them. A path property adds a specific trusted installation. POST /solver expects {"mode":"bundled"} or {"mode":"local","id":"ID from the scan"}. Changing solver runs the selected program with -help and affects subsequent jobs. Only select trusted installations. The service does not accept shell command strings or automatic solver paths from imported projects. It is not an authenticated network service. Do not forward this port.

## Build and test

Run the following in PowerShell 7 from the source folder. Use the original Windows installation directory in the import command. Run the two alternative build paths in separate clean checkouts.

~~~powershell
npm test
./tools/package.ps1
node tools/bundle.js "C:\path\to\trusted\LAMMPS"
node hybrid-test.js
./tools/windows.ps1 -NodeHome "C:\sdk\node-win-x64"
~~~

For a serial distribution built from source, use an x64 Visual Studio developer environment, CMake, Node and a clean LAMMPS source tree. Supply a verified official Node Windows x64 directory to include Node. No download or installation takes place automatically.

~~~powershell
./tools/build-serial.ps1 -SourceRoot "C:\src\lammps" -NodeHome "C:\sdk\node-win-x64"
~~~

The serial build recipe uses BUILD_MPI=OFF and enables MANYBODY, REAXFF, QEQ, PTM and related packages. The published release uses .github/workflows/solver.yml to build the serial solver, then release.yml to package the app with Inno Setup 6 and test installation. Verify the build on a clean target, validate its exact dependencies, reproduce the test model and keep corresponding source alongside the release. Check THIRD-PARTY.md before sharing binaries.

The archive builder includes explicitly listed files only. It writes SHA-256 checksums beside the archives. It excludes local settings, runs, projects, private potentials, screenshots and previous archives. Add new source files to the allowlist in tools/package.ps1. The publication job is restricted to main in the upstream repository. To build another release, update the version, installer metadata and tag, then select a successful solver run.

## 中文协作说明

本项目采用独立求解器进程。扩展求解器时同时检查填充、正式计算和旧帧重算，修改材料和几何时验证预览与实际填充，新增分析项时同步补齐单位、筛选、导出和回归测试。直接在 GitHub 上发布前，请先复核第三方文件许可、原始参数来源、打包白名单和对应源代码。首次建立仓库建议从纯源码包开始，避免将个人工作目录及仿真结果提交到仓库。

