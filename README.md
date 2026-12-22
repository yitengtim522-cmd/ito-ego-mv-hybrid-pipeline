# ito-ego-mv-hybrid-pipeline

> 基于 **`ego(lite)` AI 可控浏览器** 的双引擎（**Gemini Web Agent** + **Muse**）与本地 **Python / FFmpeg 2.5D 合成** 混合动画 MV 自动化制作技能包（Agent Skill）。

---

## 一、这个 Skill 是用来做什么的？

在制作 2–5 分钟的完整动画 MV 或叙事短片时，纯手工剪辑或全片盲目跑 AI 视频通常会遇到三个痛点：
1. **角色与画风容易漂移**：多镜头连续生成时，人物五官、服装和场景风格难以保持一致。
2. **全片 AI 视频成本高、耗时久**：数十个镜头全部走 API 按秒计费或人工逐个拖拽上传，工作量极大。
3. **跨平台画面与字幕不统一**：不同生成引擎输出的分辨率、帧率、码率各异，且缺少统一的空间转场与卡点字幕。

**`ito-ego-mv-hybrid-pipeline`** 将经过端到端验证的混合制作流程封装为标准化的 AI Agent Skill，使支持命令行与文件读写的 AI Agent（如 Antigravity、Codex、Claude Code、Cursor 等）可以自动完成：
- 按音乐时间码切分音频与规划分镜；
- 通过 **`ego(lite)`** 浏览器自动化操控网页端视频生成引擎（继承浏览器真实登录态，无需额外接入复杂 API）；
- 根据镜头特征在 **Gemini Web Agent**、**Muse** 与 **本地 2.5D 运镜** 之间动态路由；
- 本地统一渲染为 `1920×1080 / 24fps` 成片，并叠加空间推拉转场、氛围粒子与逐字扫色歌词字幕；
- 输出技术参数校验与 6 帧视觉 QA 总览图。

---

## 二、核心技术路径与架构策略

```mermaid
flowchart LR
    A["音频 + 时间码歌词 + 独立参考图"] --> B["阶段1: 音频切分与分镜路由"]
    B --> C1["多角色锁脸 / 10s表演镜<br/>ego(lite) -> Gemini Web Agent"]
    B --> C2["单图原画动画 / 多镜并行 / 零水印<br/>ego(lite) -> Muse"]
    B --> C3["过渡空镜 / 远景叙事<br/>本地高清原画 2.5D 运镜"]
    C1 --> D["阶段4: Python + FFmpeg 统一合成<br/>1080p/24fps · 空间转场 · 逐字字幕"]
    C2 --> D
    C3 --> D
    D --> E["阶段5: ffprobe 计量 + 6帧视觉 QA 验收"]
```

### 1. 为什么必须使用 `ego(lite)` 浏览器？
传统的 Playwright / Puppeteer 无头浏览器启动的是空白环境，访问云端创作平台极易触发登录拦截或反自动化校验。**`ego(lite)`**（Citro Labs 开源项目）专为 AI Agent 设计：
- 自带 `ego-browser` CLI，通过独立隔离的任务空间（TaskSpace）操控网页；
- 直接继承用户在浏览器中已登录的真实会话，不抢占桌面鼠标与键盘；
- 支持 `setInputFiles`、`waitForFileChooser`、同源 `fetch` 与原生 `download` 事件捕获，适合批量驱动网页端 AI 工具。

### 2. 为什么采用「AI 动态 + 2.5D 运镜」混合策略？
- **核心情绪与表演镜头（约 50%–65%）** 交给 AI 视频模型生成真实表情、口型、微动与自然光影，撑起成片的电影质感；
- **过渡空镜与远景叙事镜头（约 35%–50%）** 保留高清静帧原画，通过本地 2.5D 推拉摇移、画中画/大屏空间推拉转场与粒子氛围实现柔和呼吸感，既大幅缩短制作周期，又保证复杂构图与角色细节 100% 稳定。

### 3. 双引擎分工策略：Gemini Web Agent vs Muse

| 维度 | 引擎 A：Gemini Web Agent | 引擎 B：Muse |
| :--- | :--- | :--- |
| **输入约束能力** | 单次最多挂载 **5 张独立 PNG/JPG 参考图**，适合多角色同框联合锁脸 | 支持单张高清原画附件直出动画，对原画风格与构图忠实度高 |
| **实测输出规格** | `1280×720 / 24fps`，单镜约 **10 秒**，码率约 `7.7–9.6 Mbps` | `1280×720 / 24fps`，单镜约 **8 秒**，码率约 `12.0–14.7 Mbps` |
| **并发与质检** | 串行逐镜生成，需外部抽帧复核 | **原生多镜并行生成**（单旁聊可同时跑多条）+ 内置抽帧防漂移核查 |
| **水印与下载** | 右下角带极淡默认角标（合成时可微幅裁切覆盖）；通过悬停下载按钮拉取 | **无水印**；通过弹窗内同源 `blob:` 地址直接拉取，不依赖第三方视频 CDN |
| **推荐路由场景** | 复杂多角色互动、需要多张定妆照联合锚定、10 秒长表演镜头 | 单张高精度原画动画化、大批量多镜并行赶工、要求零水印高码率水彩/群像 |

---

## 三、复现前置条件

1. **浏览器（必选）**：安装 [`ego(lite)`](https://github.com/citrolabs/ego-lite)，确保终端可执行 `ego-browser --version`。
2. **网页端登录态与网络**：
   - 在 `ego(lite)` 中登录对应的 **Gemini Web** 与/或 **Muse** 网页账号；
   - 使用 Gemini 路线时，需确保网络通道同时畅通主站与视频托管域名（`lh3.google.com`）。
3. **本地工具**：
   - `FFmpeg` 与 `ffprobe`（已加入系统 `PATH`）
   - `Python 3.10+` 与 `Pillow`（`pip install pillow`）
   - 系统内具备可用的中文字体（模板默认示例为思源宋体/黑体，可按需替换）
4. **素材格式**：所有角色、道具、场景参考图须为**独立的 `.png` / `.jpg` 文件**（不要打包在 HTML 或 PDF 中）。

---

## 四、仓库结构

```text
ito-ego-mv-hybrid-pipeline/
├── README.md                      # 项目说明、技术架构与快速上手指南
├── SKILL.md                       # 标准 Agent Skill 入口文件（供 AI Agent 加载执行）
├── scripts/
│   ├── ego_gemini_batch.mjs       # ego(lite) 驱动 Gemini Web Agent 批量生成与下载模板
│   ├── ego_muse_batch.mjs         # ego(lite) 驱动 Muse 并行生成与 Blob 无损下载模板
│   └── render_hybrid_mv.py        # 本地 1080p/24fps 混合合成、空间转场与逐字字幕模板
├── references/
│   └── troubleshooting.md         # 10 条实战障碍与确定性解决方案手册
└── LICENSE                        # MIT License
```

---

## 五、安装与快速复现

### 方式 1：作为标准 Skill 安装
将本仓库克隆或复制到你的 AI Agent 技能目录中（例如 `~/.gemini/config/skills/ito-ego-mv-hybrid-pipeline` 或 `~/.agents/skills/ito-ego-mv-hybrid-pipeline`），确保 `SKILL.md` 位于技能根目录。

### 方式 2：直接发给任意 AI Agent 复现
将本仓库链接（或 `SKILL.md`）发给你的 AI Agent，并附上你的音频、歌词和独立参考图，使用以下启动指令：

> 「请先完整阅读 `SKILL.md` 及 `references/troubleshooting.md`，检查本机是否满足 `ego(lite)`、FFmpeg 与 Python/Pillow 前置条件。确认后，按双引擎路由策略与 5 阶段 SOP，先截取 30–35 秒高潮段落，制作一支 1080p/24fps 混合动画 MV 小样并完成 6 帧 QA 抽帧验收。」

---

## 六、License

MIT License.
