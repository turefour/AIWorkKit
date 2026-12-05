# 更新日志

本文件记录**对外可见**的版本变化。版本号的唯一来源是 `payload/VERSION`，
两者必须同步 —— 用 `build/bump-version.ps1` 一次改好，不要手改其中一处。

## 版本号规则

| 变化 | 位数 | 例子 |
|---|---|---|
| 修 bug、改文案、调参数 | PATCH | 1.0.0 → 1.0.1 |
| **新增功能**、大范围优化 | MINOR | 1.0.0 → 1.1.0 |
| 不兼容变更（部署结构、配置格式、回退方式） | MAJOR | 1.0.0 → 2.0.0 |

判定标准：**目标机上的使用方式有没有变**。
装完还是双击快捷方式、还是那几个端口、`deploy.json` 还能直接用 → 不算 MAJOR。

---


## [2.4.0] - 2026-12-05

流动渐变

- `theme.css` 新增固定背景层（`body::before`）：蓝 / 薄荷 / 紫 / 琥珀四色斑，20vmax 外扩、28s 往复位移，走 GPU `transform`，不触发布局
- 按钮与背景共用同一套色板与节奏：默认极淡斜向渐变，hover 拉长渐变缓慢平移（5s），主按钮走满整条色带（12s）
- 可读性与无障碍：色斑透明度压在 10%~18%；`prefers-reduced-motion` 下背景与按钮动效一律归零

记忆库分块视图（新首屏）

- 一级块 = 项目：会话 `cwd` 归并到 CodeVault 项目根，未登记目录合并为「未登记项目」；块头显示会话 / 指令 / 条目 / 命令计数
- 二级块 = 项目方向（会话标题去重、按时间倒序）与常用命令（历史指令里的高频动作词 + 脚本 / 路径入口）
- 三级块 = 功能与语法：规则条目（约束 / 习惯 / 教训 / 决策 / 偏好）与操作片段（脚本名、绝对路径、命令行开关）
- 层级视觉：一级 3px 渐变竖条、二级虚线引导线、三级实线 + 面板底色，逐级缩进
- 检索为块内过滤：输入即过滤三级内容，命中自动展开并高亮，块头可单独折叠，另配全部展开 / 收起
- 新增 `lib/blocks.mjs` 与 `GET /api/blocks`（8 秒缓存，`?force=1` 重算）；只归并既有数据，不新增记录

按钮全覆盖与表面分层（补充）

- 按钮规则从裸 `button` 扩到各页面自有类名（`.btn` / `.icon-btn` / `.act` / `.tab`），此前这些类特异性更高、渐变被覆盖，只剩部分按钮有色
- 语义变体各自成渐变：主按钮满色带、选中 tab 薄荷蓝、恢复绿、危险红琥珀、幽灵仅一丝渐变，禁用态停止流动
- 块表面分层：`card` / `panel` / `kpi` / `blk` 改纯白 + 更深描边 + 向下投影，三级 `mini` 用浅灰蓝，`chip` 白底深描边；顶栏垫实色，避免与背景色斑糊在一起
- 修正加载顺序：`scriptvault`、`codevault` 的内联样式原在 `theme.css` 之后，已统一改为主题最后加载
- 补漏第二轮：eco 的 `button.mini` / scriptvault 的 `.seg button` 仍有自己的底色，已并入统一渐变；`.mini` 的表面底色收窄为 `.mini:not(button)`，避免吃掉 eco 小按钮的渐变

版本统一（本机安装目录）

- `deploy.ps1` 增加 pulse→eco 升级迁移：旧配置的 `ports.pulse` 自动改写为 `ports.eco`（端口不变）、`apps` 清单同步替换，避免升级后内嵌看板退化到 57821 兜底端口而一直离线
- 安装目录 `apps\pulse`（改名前的代码 + `.pulse` 历史数据）归档到 `state\legacy-pulse`，`apps` 只保留 6 个应用与 `_shared`
- `config\deploy.json` 端口统一为 4xxxx 段（codevault 47910 / eco 47821 / tuner 47822 / errvault 47911 / memcore 47912 / scriptvault 47913），`VERSION` 由 1.1.2 更正为 2.4.0

校验

- `node --check` 两个后端文件通过；`/api/blocks` 实测 200，返回 23 块
- 无头 Edge 实测计算样式：六个页面可见按钮 100% 为 `linear-gradient`（codevault 2 / eco 85 / tuner 7 / errvault 7 / memcore 9 / scriptvault 6），`ak-btn-flow` 与 `body::before` 的 `ak-flow` 均生效；`.blk` 为白底 + `rgb(207,216,229)` 描边 + 投影
- 本机安装版六服务全部 200 且引用 `/shared/theme.css`；`/api/services` 返回 eco / tuner / errvault / memcore / scriptvault 全部 online
- 无头 Edge 实测：25 块渲染、首屏展开 3 块、检索命中高亮、全部展开 25 / 收起 0、1440px 下三级两列、输入 `<img>` 不落地、控制台 0 报错
- 动效实测：`body::before` 的 `animationName` 为 `ak-flow`，主按钮为 `ak-btn-flow 12s`

---

## [2.3.0] - 2026-12-05

新增能力

- 脚本库独立浏览界面（57913）：扫描 `lib / tools / py / tests` 的头部元数据，支持搜索、按分类筛选、源码预览与一键重建索引；目录里新增脚本后点「重新索引」即可收录
- 新增 `apps/scriptvault/server.mjs`：`/api/index`、`/api/file`、`/api/reindex`、`/api/health`；源码读取限定在四个脚本目录内，单文件上限 512KB
- 抽取 `apps/scriptvault/lib/meta.mjs` 统一头部元数据解析，`build-index.mjs` 改为复用，避免两处规则漂移

视觉统一

- 新增 `apps/_shared/ui/theme.css` 作为唯一设计令牌：浅色渐变底、统一主色 `#3b7dd8`、统一下拉条、统一 150ms 缓动
- 报错库、工程索引、记忆库、运行时监控、空闲降温、脚本库六个页面全部接入
- 弱化装饰动效（脉冲光晕、漂浮、噪点、流光）与 `backdrop-filter`，保留进度类功能动效

接线

- `deploy.json` / 模板 / `deploy.ps1` / `install-rules.ps1` / `launch.mjs` / `stop.mjs` / 接口目录全部登记 scriptvault（端口 57913）
- CodeVault 侧栏新增「脚本库 · scriptvault」面板，可直接启动与内嵌查看
- 修复 eco 自有静态服务未映射 `/shared/theme.css` 导致主题 404 的问题

校验

- MJS 语法 0 失败；六个页面共享主题实测均 200
- 脚本库接口实测：索引 22 条（21 条有说明、15 条可复用）、源码读取正常
- 浏览器实测：22 张卡片渲染、分类筛选、搜索命中、抽屉打开与 Esc 关闭、无控制台报错

---

## 2.2.1

集成与校验

- 五个服务统一接线：launch / stop / deploy.json / 模板 / 接口目录完全对齐
- 接口目录补全到 51 条（新增 tuner 分组；eco / errvault / memcore / codevault 补齐未收录路由）
- memcore 记忆库重建：多源采集（9 个有效源）+ 决策/约束/习惯/教训归类
- CodeVault 空索引不再抛错，改为引导页；静态资源加版本号
- 修复打包脚本清空源目录数据、adopt-project 写死绝对路径两个问题
- 本机运行态（索引/仓库清单/报错库/.eco）不再入库

校验

- JS/MJS 语法 0 失败、PS1 语法与 BOM 0 失败、JSON 0 失败
- 五个服务 health 200；9 个关键接口实测通过

---

## [2.1.0] - 2026-11-25

- 新增 memcore 记忆库服务（57912）：所有任务的记忆统一归档到 `payload\memory\`，自动抽取习惯与任务方向，生成 `MEMORY.md` 与常驻规则 `memcore.mdc`；网页含记忆图谱（项目/主题词/会话/条目）与半年活跃度热力图；旧 `deploy.json` 部署时自动补齐 `ports.memcore`
- 修复内置浏览器打开 `#graph` 深链时的空指针报错：补齐页签锚点、加内联 favicon、页面脚本错误回传 `/api/client-error` 落日志；会话目录名改为 `09-04 15:05` 形式

---

## [1.1.2] - 2026-11-24

- CodeVault 首页接入报错库面板；面板移顶；打包改为以 payload 为准

---

## [1.1.1] - 2026-11-23

- CodeVault 首页新增报错库面板；面板与数据视图移到侧边栏顶部

---

## [1.1.0] - 2026-11-23

- 新增 errvault 报错库服务；四个服务收敛到共享 HTTP 层；Eco 采样降频与 SSE 轻量帧；部署路径改为配置驱动

---

## [1.0.0] - 2026-11-13

首个完整版本。把原本散落在本机的索引库、运行看板、内存降温、脚本库整合成一键部署包。

### 部署

- **安装器**（`installer.exe`，WinForms）：功能说明 → 环境检测 → 用户确认 → 安装 → 自检 → 完成，
  自检全过才显示「部署完成」
- **环境检测**（`check-env.ps1`）：PowerShell 版本、Node、目录可写、磁盘空间、端口占用、已有部署、规则目录
- **版本检测**（`check-install.ps1`）：读注册表与 `deploy.json`，判定首次安装 / 同版本重装 / 升级 / 降级，
  退出码 `0=未装 1=同版本 2=可升级 3=降级`；安装前界面显示已装版本与部署日期
- **环境监测**（`health-check.ps1`）：27 项只读检查（文件完整性 + 接口可用性 + 运行环境），
  支持 `-Repair` 尝试重启挂掉的服务
- **一键回退**（`uninstall.ps1`）：停服务、删快捷方式、清注册表、移除规则受管区块、删目录
- **多平台规则分发**（`install-rules.ps1`）：同一份规则正文写入 AIWorkKit / Cursor / Windsurf（独占文件）
  与 Claude Code / Codex / Cline（受管区块），默认只为本机已装平台写
- **便携运行时**：随包 Node 24 + MinGit，目标机无需预装任何东西
- **不做开机自启**：不写注册表 Run、不放启动文件夹

### 窗口

- **原生窗口**（`AIWorkKit.Native.exe`，默认入口）：纯 WinForms，不依赖任何浏览器
  - 五个视图：概览 / 项目索引 / 脚本库 / 仓库与备份 / 运行看板
  - 顶部报错按钮：平时灰色，有错误变红并显示数量徽章，点开可看时间、来源、详情
  - 设置面板：三个端口 + 监听地址，保存后自动重启服务；内置「可外接内容」清单与环境检测入口
  - 运行时自检：服务健康每 4 秒探测，连续 3 次失败记为错误；主线程阻塞 >20 秒记一条告警
  - 看板趋势图：CPU / 内存最近 40 次采样的迷你折线
- **浏览器嵌入版**（`AIWorkKit.Shell.exe`）：Edge `--app` 窗口嵌入窗体，无地址栏；
  最小化与关闭都收进托盘，二次启动唤起已有窗口
- **托盘告警**：Eco 的重复进程告警推到托盘（图标变色 + 右键菜单最近 5 条）；
  系统通知由页面侧 `Notification` API 发出

### 应用

**CodeVault（索引库）** —— 本机项目索引：构建逻辑、分区职责、已知问题，网页浏览
**AIWorkKit Eco（运行看板）**
- 工具调用与任务进度采集（hook / 包装命令 / 手动上报三种来源）
- **重复测试进程守护**：同项目同脚本 ≥4 个且连续两轮采样 → 告警；再增加或达 6 个 → 锁死并清理多余进程
  （清理前核对命令行，防 PID 复用误杀）
- 用量统计：事件数 / 字符数 / 估算 token（`estTokens`，按 3.8 字符/token 折算）

**AIWorkKit Idle Tuner（降温）**
- 工作集回收（`EmptyWorkingSet`）
- **系统缓存清理**（可选，需管理员）：待机页表 / 低优先待机 / 已修改页表
  实测待机页可从 428 MB 降到 41 MB

**ScriptVault（脚本库）**
- 8 个工具：`snippet`（检索+执行）、`shot`（截图+CDP）、`git-report`、`adopt-project`、
  `scaffold`、`measure-cost`、`measure-library`、`prune-artifacts`
- 3 个 Python 模块：`excel_report`（报表排版）、`dxf_draw`（图元+图框+标注）、`selftest`
- 分类索引（模块 / 工具 / Python / 测试），支持 `snippet search` 关键词检索

### 文档

- 每个工程根目录一份 `AGENTS.md`：目录地图 + 只记几条命令 + 想改什么改哪里 + 踩过的坑
- 目标机规则（`deploy-target.mdc`）含目录地图与「改什么改哪个文件」对照表
- `docs/使用说明.txt`：安装、使用、升级、回退、多平台适配

---

## 之后怎么加条目

```powershell
# 1.0.1 修复版
powershell -File build\bump-version.ps1 -Kind patch -Note "修复 XX 在 YY 情况下失效"

# 1.1.0 新功能
powershell -File build\bump-version.ps1 -Kind minor -Note "新增 ZZ 能力"

# 2.0.0 不兼容
powershell -File build\bump-version.ps1 -Kind major -Note "部署结构改为 ..."
```

脚本会同时改 `payload/VERSION` 和本文件（插入新条目），然后重新打包即可。
