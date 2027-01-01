# Hacknet 存档 · 情节编辑器

纯静态、离线可用的 **Hacknet 存档（HacknetSave）与扩展/情节 XML 编辑器**。直接用浏览器打开 `index.html` 即可使用：文件只在本机处理，不会上传到任何服务器。

![存档概览](docs/screenshots/overview.png)

## 功能一览

| 模块 | 能做什么 |
| --- | --- |
| ◈ **存档概览** | 玩家名/语言/音乐/homeNode/当前派系、Flags 增删、派系 `neededVal`/`playerVal`/已通过、当前任务与分支任务快照；一键快捷修改（揭示全部节点、知晓全部账号、关闭全部追踪、开放全部端口、PortHack 免端口、移除全部防火墙、关闭自动管理员、统一管理员密码），全部可撤销 |
| ◎ **网络地图** | 按存档 `<location>` 绘制 SVG 拓扑，`<links>` 为连线；滚轮缩放、拖动平移、类型筛选、搜索高亮、点击节点侧栏详情；**拖动节点直接改写 `location`**；虚线表示未揭示（不在 `<visible>` 中）的节点 |
| ▤ **节点浏览** | 96 节点大存档也能快速筛选；编辑名称/ID/IP/type/spec/icon/坐标，安全设置（level、traceTime、proxyTime、portsToCrack、adminIP），自动管理员，防火墙（含一键移除），端口勾选，links；用户账号增删改（known/type/pass，一键复制 `login user pass`）；守护进程查看 XML / 增删；**文件系统可视化**：文件夹树、文件内容编辑（自动处理 `\|##LAB##\|` 等转义标记，可切换原始存储文本）、重命名、新建文件/文件夹、删除、内嵌 DEC 解密 |
| ⌕ **全局搜索** | 当前文档 / 所有打开文档 / Schema 参考手册三种范围；语义结果（节点、账号、文件、文件内容、Flags、守护进程、邮件、目标…）＋ 全树 XML 文本搜索；支持正则、区分大小写；点击结果直达对应节点、文件或元素 |
| ✓ **校验** | 存档、任务、计算机、派系、条件动作、扩展信息规则校验（error / warn / info），可定位到出错元素；多任务打开时额外做跨文档任务图校验（断链、循环） |
| ⌘ **任务编辑** | 可视化编辑 `<mission>`：13 种 goal 类型按 schema 生成字段、missionStart / missionEnd（兼容任务文件 `missionEnd` 文本格式与存档 `endFunc` 属性格式）、nextMission、branchMissions、posting、邮件与附件（note / link / account…）；一键“规范区块顺序”；兼容存档里 `goals="…" next="…"` 的属性写法 |
| ❖ **剧情图** | 把打开的所有任务文档画成流程图：`nextMission` 实线、`branchMissions` 紫色虚线、断链红色、循环告警；点击节点切换编辑 |
| ⌂ ⚑ ⚡ ✉ **其他文档** | `Computer.xml` 计算机内容按官方标签表分组编辑；派系 `CustomFaction`/`Faction`、`ConditionalActions`、`ExtensionInfo` 的表单编辑（条件块 + 动作嵌套），可从菜单按 schema 添加 goal / action / 条件 / 内容元素 |
| 🌲 **XML 树** | 任意 XML 的树形浏览（属性着色、文本预览），侧栏显示路径、属性表与 XML 片段，可复制或在源码模式编辑 |
| `</>` **XML 源码** | 内置 CodeMirror 5：XML 高亮、代码折叠、括号匹配、搜索替换（Ctrl+F）；Ctrl+Enter 应用，支持格式化 / 还原 / 应用修改，未应用修改时切换视图也不会丢失 |
| ⛨ **DEC 工具** | Hacknet `.dec` 加解密：**无需口令**自动从 ENCODED 字段提取 16 位 passcode 解密；也可用口令解密、用已打开存档的账号密码（+常见口令）反查口令；显示 Header / IP / Extension / passcode / 可打印率；可重新加密并下载 `.dec` |
| ▤ **Schema 参考** | 内置 230+ 条可搜索参考：13 种 goal（含必填字段）、13 个 mission function、26 个 action、7 个条件标签、40+ 计算机内容标签、守护进程、附件类型、`\|##…##\|` 转义、41 个通配符、音乐曲目、枚举表 |
| 🧩 **通用能力** | 新建模板（最小存档 / 任务 / 计算机 / 派系 / 条件动作 / 扩展信息 / 应用清单）；多标签页；撤销 / 重做（40 步）；Ctrl+S 保存、另存为；拖拽文件或整个文件夹到窗口打开；文件夹多选一次载入整个 Missions 目录构建剧情图 |

![网络地图](docs/screenshots/netmap.png)
![任务编辑](docs/screenshots/mission.png)
![节点与文件编辑](docs/screenshots/file-editor.png)

## 快速开始

### 方式一：下载 Release（推荐）

1. 到 Releases 下载 `hacknet-editor-*.zip` 并解压到任意目录。
2. 双击 `index.html`（Chrome / Edge / Firefox 均可，无需服务器、无需联网）。
3. 点击「打开」，选择存档或任务/扩展 XML；或直接把文件/文件夹拖进窗口。

### 方式二：直接使用仓库

```bash
git clone https://github.com/HFunction2013/hacknet-editor.git
cd hacknet-editor
# 直接双击 index.html，或起一个静态服务器：
python3 -m http.server 8080   # 然后访问 http://localhost:8080
```

> 通过 `http://localhost` 访问时，Chromium 系浏览器可以使用系统文件选择器并把修改直接写回原文件 / 另存为；`file://` 打开时浏览器不允许网页回写本地文件，点击「保存」会下载同名文件，请手动覆盖原文件（**操作前先备份存档**）。

## 存档与扩展文件在哪里

| 平台 | 存档目录 |
| --- | --- |
| Windows | `%AppData%\Hacknet\Accounts\save_*.xml` |
| macOS | `~/Library/Application Support/Hacknet/Accounts/` |
| Linux | 通常在 `~/.local/share/Hacknet/Accounts/` 或游戏目录下的 `Accounts/` |

扩展 / Mod 位于 `<Hacknet>/Extensions/<你的扩展>/`，典型结构：

```text
Extensions/MyExtension/
├── ExtensionInfo.xml          # 扩展元信息（语言、起始任务、起始动作、主题…）
├── Actions/StartActions.xml   # ConditionalActions：条件块 + 动作
├── Factions/FirstFaction.xml  # 派系进度与奖励动作
└── Missions/                  # 任务 XML（含 nextMission / branchMissions 引用）
```

用「文件夹」打开整个扩展目录，或在「剧情图」里「打开更多任务」，即可把 `nextMission` 与分支引用连成图并发现断链。

## 使用技巧

- **编辑存档文件内容里的特殊字符**：Hacknet 把 `< > & [ ] \ " '` 存成 `|##LAB##|`、`|##RAB##|`、`|##AMP##|` 等标记，避免破坏 XML。节点浏览器的文件编辑默认显示还原后的文本，保存时自动重新编码；勾选「原始存储文本」可直接改存储内容。
- **存档中的任务**：`HacknetSave` 只保存运行中的任务快照，`<mission next="A.xml" goals="B.xml">` 用属性引用任务文件，邮件为 `sender`/`subject` 属性 + 正文文本，结束函数是 `<endFunc val="…" name="…"/>`；完整的任务目标与附件在 `Missions/*.xml` 中编辑。
- **DEC 文件**：游戏内加密的文件（`#DEC_ENC::…`）可直接在文件编辑器里点「解密此 DEC 文件」，或打开侧栏「DEC 工具」。解密无需知道原口令：passcode 由 `ENCODED` 标记字段反推；若想还原原口令，可用「从存档账号反查口令」。
- **撤销 / 重做**：所有结构化修改都会进入撤销栈（Ctrl+Z / Ctrl+Y）；源码模式里的改动先点「应用修改」（Ctrl+Enter）才会作用到文档。
- **保存**：`Ctrl+S`。`file://` 下会下载文件，覆盖原存档前请务必备份。

## 格式与 Schema 说明

本工具的 schema 与格式认知来自公开资料与对真实存档、官方参考文件的分析：

- **存档结构**（`HacknetSave`）：`Flags`、`NetworkMap`（`<visible>` 为已揭示节点下标，`<network>` 为 `<computer>` 列表）、`mission`、`branchMissions`、`AllFactions`（`current` + 各 `*Faction`）、`other`（`music` / `homeNode` / `homeAssetsNode`）。
- **computer**：`location`、`security`、`admin`、`links`（`<network>` 下标）、`firewall`、`portsOpen`、`users`、`daemons`、`filesystem`（嵌套 `<folder name>` / `<file name>`，根目录为 `/`）。
- **任务 XML**：`goals` → `missionStart` → `missionEnd` → `nextMission` → `branchMissions` → `posting` → `email`（顺序错误解析器会拒绝，工具会校验并一键规范）。
- **goal type**：`filedeletion`、`clearfolder`、`filedownload`、`filechange`、`fileupload`、`getadmin`、`getadminpasswordstring`、`getstring`、`hasflag`、`sendemail`、`delay`、`AddDegree`、`wipedegrees`。
- **mission function（13）**：`setFaction`、`addRank`、`addRankSilent`、`addRankFaction`、`addFlags`、`removeFlags`、`changeSong`、`changeSongDLC`、`playCustomSong`、`playCustomSongImmediatley`、`loadConditionalActions`、`setHubServer`、`setAssetServer`。
- **DEC**：`#DEC_ENC::<enc(header)>::<enc(ip)>::<enc("ENCODED", passcode)>[::<enc(ext)>]\r\n<enc(content, passcode)>`，每字符 `charCode * 1822 + 32767 + passcode`，passcode 为 .NET `String.GetHashCode()` 低 16 位（已用真实存档中的加密文件验证）。

内置的「Schema 参考」弹窗收录了所有标签、属性、goal 字段、动作、通配符与音乐曲目，可随时搜索查看。

## 开发

无构建步骤、无 npm 依赖，全部为经典 `<script>`（因此 `file://` 直接可用）。

```text
index.html                 入口
css/app.css                Hacknet 绿色主题样式
js/core/                   与浏览器/Node 通用的核心库（挂在 globalThis.HNCore）
  xml.js                   无损 XML DOM：解析（带行列错误）、序列化、美化
  hnsanitize.js            |##AMP##| 等存档转义标记的 filter / defilter
  dec.js                   DEC 加解密、passcode 反推、口令候选比对
  schema.js                枚举、goal/action/条件/内容标签、通配符、参考数据库
  model.js                 文档类型识别、存档/任务解析、任务图、快捷修改
  search.js                语义 + 全树搜索
  validate.js              各文档类型校验规则
  snippets.js              新建文档与元素模板
  graph.js                 网络地图布局、任务层级布局、循环检测
js/ui/                     界面层（视图注册制）
  app.js                   状态、标签页、撤销重做、弹窗、菜单、文件读写
  view-save.js             概览 + 节点/文件系统浏览编辑
  view-netmap.js           SVG 网络地图
  view-mission.js          任务表单编辑 + 剧情图
  view-generic.js          计算机/派系/条件动作/扩展信息表单 + XML 树
  view-tools.js            全局搜索、校验、Schema 弹窗、DEC 工具
  view-code.js             CodeMirror XML 源码模式
  main.js                  启动、视图顺序、新建模板、拖拽、快捷键
tests/                     核心库 Node 单元测试（node --test）
vendor/codemirror/         CodeMirror 5.65.16（MIT）
```

运行测试：

```bash
node --test tests/core.test.js
```

## 致谢

- [Hacknet](https://hacknet-os.com/) — Matt Trobbiani / Team Fractal Alligator。本工具是非官方粉丝项目，与官方无关。
- Hacknet 官方参考文件（Computer.xml、Mission.xml、FactionAndActions.xml、ExtensionInfo.xml）与 [Hacknet_Mod_Docs](https://github.com/katai5plate/Hacknet_Mod_Docs)：扩展标签与字段说明。
- [OpenHacknet](https://github.com/cbluoss/OpenHacknet) 反编译源码：用于核对存档字段（`Computer.getSaveString`、`ActiveMission.getSaveString`、`FileEncrypter` 等）。
- [CodeMirror](https://codemirror.net/) 5（MIT）：源码模式编辑器。

## 许可

[MIT](LICENSE)
