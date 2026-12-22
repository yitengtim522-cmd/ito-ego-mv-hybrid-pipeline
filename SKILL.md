---
name: ito-ego-mv-hybrid-pipeline
description: "通过 ego(lite) 浏览器双引擎（Gemini Web Agent + Muse）结合本地 Python/FFmpeg 2.5D 合成，批量制作高人物一致性混合动画 MV 的标准工作流与脚本工具包。适用于需要保留多角色辨识度、通过浏览器复用已有网页端视频生成能力、并统一叠加空间转场与逐字歌词字幕的 MV 与动画短片制作。"
---

# ito-ego-mv-hybrid-pipeline

本技能定义了基于 **`ego(lite)` AI 可控浏览器** 驱动 **Gemini Web Agent** 与 **Muse** 双引擎，并结合本地 **Python + FFmpeg 2.5D 合成** 的混合动画 MV 标准生产流程。

---

## 一、执行前必检条件

开始制作前，按顺序核验以下条件；任何一项缺失先提示用户补齐：

1. **浏览器要求**：必须已安装 **`ego(lite)`**（Citro Labs），终端执行 `ego-browser --version` 正常返回。普通 Chrome / Edge 无法替代。
2. **账号与网络**：
   - Gemini 路线：已在 `ego(lite)` 登录可生成视频的 Gemini Web 账号，且网络同时畅通 `gemini.google.com` 与 `lh3.google.com`。
   - Muse 路线：已在 `ego(lite)` 登录 `https://muse.ai/` 且页面状态显示 `已连接`。
3. **本地工具**：`ffmpeg`、`ffprobe`、`python`（3.10+ 且已安装 `Pillow`）及可用中文字体。
4. **素材形式**：音频（`.wav` / `.mp3`）、带时间码歌词、独立 `.png` / `.jpg` 参考图（不可使用内嵌在 HTML 中的图片）。

---

## 二、双引擎路由决策矩阵

规划分镜表时，按镜头特征分配制作引擎：

| 镜头类型 | 路由引擎 | 实测特点与说明 |
| :--- | :--- | :--- |
| 多角色同框需挂 **2–5 张独立定妆照** 联合锁脸 / 需要 **~10s** 表演镜头 | **Gemini Web Agent** (`https://gemini.google.com/agent`) | `720p / 24fps / ~10s`；多图约束强；右下角带极淡角标（后期可微幅裁切覆盖） |
| 单张高精度原画直出动画 / 需 **多镜并行** / 要求 **零水印与高码率** | **Muse** (`https://muse.ai/` 新旁聊) | `720p / 24fps / 8s / 12–14.7 Mbps`；支持多镜并行 + 内置抽帧防漂移质检 + 零水印 + 同源 `blob:` 直下 |
| 过渡空镜 / 远景叙事 / 需 100% 锁定复杂画面构图 | **本地 2.5D 运镜**（Ken Burns + 粒子） | `1080p / 24fps`；零等待、零崩脸，与 AI 动态镜头形成舒缓节奏对比 |

---

## 三、标准 5 阶段执行 SOP

### 阶段 1：音频切分与时间码分镜
1. 用 `ffprobe` 实测原曲时长，首轮先切 **30–35 秒代表性段落** 打小样验证画风与节奏：
   ```bash
   ffmpeg -y -ss <START_SEC> -t <DURATION_SEC> -i "<AUDIO_PATH>" \
     -af "afade=t=in:st=0:d=0.6,afade=t=out:st=<FADE_OUT_ST>:d=1.5" \
     -ar 44100 -ac 2 -b:a 256k "<WORK_DIR>/audio/clip.mp3"
   ```
2. 输出带时间码的分镜表，逐镜标明：`时间段`、`对应歌词`、`路由引擎（Gemini / Muse / 2.5D）`、`参考图清单（≤5张）`、`转场方式`。

### 阶段 2：关键帧资产与风格锚定
1. 优先复用已定稿的角色正面定妆照、三视图与场景原画。
2. 缺失的叙事构图（例如“前景演唱 + 背景屏幕放映回忆”）先生成 16:9 高清关键帧，**必须目视检查五官与细节无漂移后再进入视频生成**。

### 阶段 3：通过 `ego-browser` 批量生成与下载
> **Windows PowerShell 硬规则**：严禁在 `ego-browser nodejs -e` 中写多行脚本或中文。一律保存为 UTF-8 编码的 `.mjs` 文件后执行：
> ```powershell
> ego-browser nodejs -e "await import('file:///path/to/script.mjs')"
> ```

- **Gemini Web Agent 路线**：使用 [scripts/ego_gemini_batch.mjs](scripts/ego_gemini_batch.mjs) 模板。
  - 进入页面后通过 CDP 预禁 `notifications` 权限，防止弹窗中断流程；
  - 若未登录直接访问 `/app` 出现白屏，先跳转 `https://accounts.google.com/` 并 `await task.handOff()` 请用户登录，再 `takeOverTaskSpace()` 接管；
  - 上传用 `setInputFiles('css:input[type="file"][multiple]', files)`；下载前先滚动 `<video>` 入视口、悬停显现浮层按钮再点击下载。
- **Muse 路线**：使用 [scripts/ego_muse_batch.mjs](scripts/ego_muse_batch.mjs) 模板。
  - 复用用户已登录 Space 时切勿关闭用户原有标签页，结束后仅调用 `task.finish({ keep: [] })` 释放控制权；
  - 点击 `新旁聊` 开独立会话；上传**必须**通过 `waitForFileChooser()` + 点击 `button[aria-label="附加文件"]` 触发原生选择器；
  - 并行提交后等待带时长标签（如 `0:08`）的视频卡片出现，逐个点开弹窗通过同源 `blob:` 地址 `fetch` 无损写盘；
  - 因并行任务完成顺序可能与提交顺序不同，下载后**必须**抽帧核对画面再与分镜编号配对。

完整障碍与排查清单见 [references/troubleshooting.md](references/troubleshooting.md)。

### 阶段 4：本地统一 1080p / 24fps 后期合成
使用 [scripts/render_hybrid_mv.py](scripts/render_hybrid_mv.py) 模板进行本地合成：
1. 将所有 AI 动态片段统一解码为 `1920×1080 / 24fps` RGB 帧，与 2.5D 高清原画镜头按时间轴拼接。
2. 叠加可配置的视觉层：空间缩放叠化转场、氛围粒子、底部柔暗渐晕托底，以及逐字扫色歌词字幕（字体、字号、配色均可在脚本顶部参数区自由配置）。
3. **FFmpeg 管道防死锁铁律**：Python `subprocess.Popen` 调 FFmpeg 时，`stderr` 必须写入日志文件或 `DEVNULL`，严禁设为 `subprocess.PIPE` 而不读取。

### 阶段 5：交付前硬验收
1. **技术参数校验**：
   ```bash
   ffprobe -v error -show_entries format=duration,size,bit_rate \
     -show_entries stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels \
     -of default=noprint_wrappers=1 "<OUTPUT_MP4>"
   ```
2. **6 帧视觉 QA 总览图**：
   ```bash
   ffmpeg -y -i "<OUTPUT_MP4>" \
     -vf "select='eq(n,48)+eq(n,152)+eq(n,240)+eq(n,408)+eq(n,580)+eq(n,740)',scale=640:360,tile=3x2" \
     -frames:v 1 -update 1 -q:v 2 "<QA_SHEET_JPG>"
   ```
3. 必须目视检查 `QA_SHEET_JPG` 确认角色辨识度、字幕安全区与转场无异常后方可正式交付。
