# 小滕口播skill3.0（实景融合科普风 · 精密物理 UI 光影体系）当前状态

- **定位**：跨平台（Codex / WorkBuddy / DeepSeek / Claude Code / Antigravity）口播自动初剪与高定实景科普包装 Skill（`xiaoteng-koubo-skill-3-0`，`version: 3.0.0`），确保他人安装即可 100% 复刻成片效果且零崩溃。
- **3.0 核心能力**：
  1. **制作前文案初剪**：`rough-cut:plan` + `rough-cut --apply` 剪除气口停顿、语气词与口误重录，原片保留于 `rawSource` 严格只读；
  2. **精密物理 UI 光影渲染引擎（`templates/renderer/CinemaRenderer.tsx`）**：全面对齐轨道 A 实景融合科普美学——零蓝色滤镜、零卡通粗黑描边；暖黑曜石 / 拉丝胡桃铜 / 暖石棉纸配深墨黑字（`#1C1A17`）/ 深松烟绿 / 深漆朱砂五大材质，统一配备顶部柔光衰减、`1px` 镜面高光棱与三层空间投影；内置莱卡取景器视频框、光学实景拉帘对比、博物馆档案相框栈 + 压印朱砂火漆章、暖石棉纸/黑曜石图表、顶部黑曜石章节胶囊与底部 4 柱声波字幕条；
  3. **无裁头竖向黄金小窗 + 无人物全画幅 B-roll + Apple Vision 透明抠像（含跨平台降级）**：`GEOM_CINEMA` 强制所有竖屏小窗宽 ≤ 高，彻底杜绝横裁人头；全面支持 `pip: "hidden"` 无人物实景切镜；macOS 支持 `npm run matte`（且 `render-episode.mjs` 在缺遮罩时自动调用生成），非 macOS 或无遮罩时渲染端优雅降级为竖向黄金比例小窗（绝不报 HTTP 500）；小窗昵称动态读取 `meta.followCta.name`，零硬编码作者信息；
  4. **内置 3.0 广播级高瞬态音效 + 112 BPM 律动配乐（`scripts/studio-audio-synth.mjs`）**：`npm run sfx:fetch` 零外网依赖一键生成 11 类抓耳音效（含章节重低音 `boom` 与机械快门 `shutter`）及 112 BPM 财经律动 BGM，`npm run sfx:plan` 自动按动作峰值对位并挂载配乐；
  5. **纯内存 48 帧突发预取解码（`scripts/media-server.mjs`）**：同时低负载服务原片、实景视频与透明遮罩，单并发稳定交付高清晰 MP4。
- **已验证范围**：
  - `npm run build`（`tsc --noEmit` 0 报错）与 `npm test`（含跨平台稳定、初剪、竖向无裁头、无人物 B-roll、抠像降级与 3.0 音效合成全量单元测试）；
  - 本机已通过 `scripts/install-skill.mjs` 同步连接至 `~/.codex/skills`、`~/.workbuddy/skills`、`~/.agents/skills`、`~/.claude/skills` 与项目 `.agents/skills`。
