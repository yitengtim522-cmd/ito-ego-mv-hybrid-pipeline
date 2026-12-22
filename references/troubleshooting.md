# 实战障碍与确定性解决方案手册

以下记录了 `ego(lite)` 双引擎混合动画 MV 工作流在实际执行中遇到的 10 类高频障碍、根因分析与已验证解法，供复刻与故障排查直接对照使用。

| 编号 | 障碍现象 | 根本原因 | 确定性解决方案 |
| :--- | :--- | :--- | :--- |
| **01** | Windows PowerShell 5.1 中运行 `ego-browser nodejs -e "..."` 报语法错误或中文乱码 | PowerShell 5.1 会剥离双引号并破坏多行脚本与 UTF-8 编码 | 一律将脚本保存为 UTF-8 编码的 `.mjs` 文件，使用 `ego-browser nodejs -e "await import('file:///path/to/script.mjs')"` 执行 |
| **02** | `ego(lite)` 直接打开 `https://gemini.google.com/app` 长期白屏，无登录按钮 | 未登录态访问 `/app` 会停留在空白外壳（`viewer-signed-out`） | 先导航至 `https://accounts.google.com/`，调用 `await task.handOff()` 由人工登录后，再用 `await takeOverTaskSpace()` 接管并跳转 `/agent` |
| **03** | 操作 Gemini 中途报错 `A browser permission prompt for notifications has appeared` 并暂停 | 浏览器弹出通知权限框触发 `ego-browser` 安全交接机制 | 导航后立即调用 CDP `Browser.setPermission({ permission: { name: "notifications" }, setting: "denied", ... })` 预禁通知 |
| **04** | Gemini 页面直接 `page.click('下载视频')` 报错 `<video> intercepts pointer events` | 下载按钮默认藏在视频浮层中，需鼠标悬停后才可接收点击 | 先 `scrollIntoView` 将目标 `<video>` 滚入视口，用 `page.mouse.move` 悬停视频中心，再读取按钮坐标以 `page.mouse.click` 触发 `waitForEvent("download")` |
| **05** | Gemini 视频已生成，但点击下载超时或打开视频地址报 `ERR_CONNECTION_CLOSED` / TLS 失败 | 代理对主站 `gemini.google.com` 畅通，但对视频托管域名 `lh3.google.com` 的 TLS 握手中断 | 更换或修复支持 `lh3.google.com` 的代理通道（可用 `curl -I https://lh3.google.com/` 验证），或从同账号同步的客户端中手动下载 |
| **06** | Muse 中直接对隐藏 `input[type="file"]` 调用 `setInputFiles` 后发送，Muse 回复未收到附件 | 直接赋值隐藏 `input` 不会触发 Muse 前端的 React 附件上传状态 | 必须先注册 `page.waitForFileChooser()`，再点击 `button[aria-label="附加文件"]`，用 `chooser.setFiles([imgPath])` 传入，并等待输入框缩略图 `naturalWidth > 0` 后再按 `Enter` |
| **07** | Muse 出片后，聊天区 DOM 中搜索不到 `<video>` 或下载按钮 | Muse 聊天流以带时长标签（如 `0:08`）的缩略图按钮呈现，播放器在弹窗中且视频流为同源 `blob:` | 点击 `[role="log"]` 中带 `0:\d{2}` 文本的卡片打开弹窗，读取弹窗内 `<video>` 的 `blob:https://muse.ai/...`，在页内 `fetch` 转 Base64 直接写盘 |
| **08** | Muse 并行提交多条镜头后，下载的 MP4 顺序与提交顺序不一致 | 后台并行生成耗时不同，先完成的任务会先出现在聊天流中 | 下载后必须对每个 MP4 用 FFmpeg 抽 1 帧目视核对内容，再与分镜编号对应 |
| **09** | Python `subprocess.Popen` 管道喂帧给 FFmpeg 渲染时进程假死，输出 MP4 停在几十字节 | 指定了 `stderr=subprocess.PIPE` 但未异步读取，Windows 下写满 4KB 缓冲区导致死锁 | 启动 FFmpeg 时务必将 `stderr` 重定向到日志文件（`open("ffmpeg.log", "wb")`）或 `subprocess.DEVNULL` |
| **10** | 将角色/场景 HTML 选稿页直接上传给视频模型，无法保持角色一致性 | 视频生成模型仅支持独立图像文件作为参考帧输入 | 始终提供背景干净的独立 `.png` / `.jpg` 单文件，单镜按出场角色控制在 1–5 张 |
