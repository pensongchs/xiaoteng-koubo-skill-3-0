# 小滕口播skill3.0（实景融合科普风 · 精密物理 UI 光影体系）

> **上传一条真人口播原片，一键初剪＋高定科普包装成片**｜支持 **Codex / WorkBuddy / DeepSeek / Claude Code / Antigravity** 跨平台运行，原片严格只读、本机低负载导出高清 MP4。

---

## 全片视觉风格预览（人物已打码）

![小滕口播skill3.0 风格总览](docs/预览/00_3.0风格总览.jpg)

---

## 核心升级亮点（3.0 全新进化）

1. **制作前按文案自动初剪（原片只读）**：结合口播文案、本地转写与静音检测，自动识别并剪除片头空白、超长气口停顿、独立语气词与重复起头口误，输出平滑无爆音的初剪轨，原始原片永远保留在 `rawSource` 不被修改。
2. **实景融合科普风 · 五大精密物理材质（`meta.style: "cinema"`，9:16 竖屏默认）**：
   - 永久杜绝 AI 蓝滤镜与卡通粗黑描边：纯中性暖黑曜石控光，前景按镜调在**暖黑曜石炭黑（obsidian）**、**拉丝胡桃铜（walnut）**、**暖石棉纸配深墨黑字（stone · `#1C1A17`）**、**深松烟绿（moss）**、**深漆朱砂（oxblood）**之间冷暖交替，统一配备顶部柔光衰减、`1px` 顶部镜面高光棱与三层真实空间投影。
   - 高定科普 MG 多元形态：无框电影主标题＋拉丝黄铜细线、顶部居中黑曜石章节进度胶囊、底部烟熏黑曜石 4 柱声波字幕条、**莱卡取景器视频框**（`frameMode: "monitor"`）、**精密光学左右拉帘对比**、**博物馆典藏档案相框栈＋压印朱砂火漆章**、暖石棉纸/黑曜石精工数据图表。
3. **无裁头竖向黄金小窗 ＋ 无人物全画幅 B-roll ＋ Apple Vision 透明抠像三明治**：
   - 彻底杜绝横向宽扁框裁切竖屏人头，小窗均保持竖向黄金比例（`rect` / `circle` / `split`）；
   - 全面支持 `pip: "hidden"` 纯实景全画幅切镜；
   - macOS 支持一键 **Apple Vision 硬件人物透明抠像**（`npm run matte`，渲染缺遮罩时自动补齐），Windows / Linux 自动优雅降级为竖向黄金小窗，绝不崩溃。
4. **内置 3.0 广播级高瞬态抓耳音效 ＋ 112 BPM 律动配乐**：纯 Node 离线音频合成引擎内置 11 类高瞬态抓耳音效（含章节重低音 `boom` 与机械快门 `shutter`）及 112 BPM 财经律动 BGM，零外网依赖、100% 稳定复刻。
5. **多风格与横竖屏全兼容**：同时保留 `xiaolin`（暖白报刊白板）、`frosted`（暗色磨砂玻璃）及 16:9 横屏模式；配备纯内存 48 帧顺序预取解码器，低负载稳定交付 `out/成片.mp4`。

---

## 精选画面与核心模块预览（人物已打码）

| 开场电影大字与关注条 | Apple Vision 人物透明抠像三明治 |
| :---: | :---: |
| ![开场电影标题与关注条](docs/预览/01_开场电影标题与关注条.jpg) | ![人物透明抠像三明治](docs/预览/02_人物透明抠像三明治.jpg) |

| 莱卡取景器实景视频框（无人物纯 B-roll） | 精密光学左右拉帘实景对比 |
| :---: | :---: |
| ![莱卡取景器实景视频框](docs/预览/03_莱卡取景器实景视频框.jpg) | ![精密光学左右拉帘对比](docs/预览/04_精密光学左右拉帘对比.jpg) |

| 博物馆档案相框栈与压印朱砂火漆章 | 暖石棉纸剪刀差曲线与竖向黄金小窗 |
| :---: | :---: |
| ![博物馆档案相框与火漆章](docs/预览/05_博物馆档案相框与火漆章.jpg) | ![暖石棉纸剪刀差与竖向小窗](docs/预览/06_暖石棉纸剪刀差与竖向小窗.jpg) |

| 暖石棉纸三阶柱状图（深松烟绿/胡桃铜/朱砂） | 暖黑曜石恶性循环图与圆形人像小窗 |
| :---: | :---: |
| ![暖石棉纸三阶柱状图](docs/预览/07_暖石棉纸三阶柱状图.jpg) | ![黑曜石循环图与圆形小窗](docs/预览/08_黑曜石循环图与圆形小窗.jpg) |

---

## 安装并接入 Codex / WorkBuddy / Antigravity（一步到位）

环境要求：**Node.js 22.12+**、**FFmpeg**（macOS 额外支持 Apple Vision 硬件透明抠像，Windows / Linux 自动平滑降级零报错）。

```bash
git clone https://github.com/pensongchs/xiaoteng-koubo-skill-3-0.git
cd xiaoteng-koubo-skill-3-0
npm run setup

# 安装到 Codex（~/.codex/skills/xiaoteng-koubo-skill-3-0）
npm run install:codex

# 安装到 WorkBuddy（~/.workbuddy/skills/xiaoteng-koubo-skill-3-0）
npm run install:workbuddy

# 或一键同步本机已检测到的全部客户端（Codex / WorkBuddy / Agents / Claude / Cursor）
npm run install:all
```

> 如需在不支持软链接的环境中安装独立副本，可加 `--copy`：`node scripts/install-skill.mjs --target workbuddy --copy`。重新打开 Codex / WorkBuddy / Antigravity 或新建会话后即可直接调用 `$xiaoteng-koubo-skill-3-0`（或自然语言说「用小滕口播skill3.0」）。

---

## 标准生产管线（跨客户端确定性命令）

```bash
# 1. 建单期（自动识别横竖屏，原片只读）
npm run episode -- "episodes/本期主题" --source "/绝对路径/原片.mp4" --transcript "/绝对路径/文案.md"

# 2. 制作前初剪（去气口停顿与重复口误）
npm run rough-cut:plan -- "episodes/本期主题"
npm run rough-cut -- "episodes/本期主题" --apply

# 3. 生成 3.0 确定性分镜骨架，按文案补齐实景图片/视频素材并润色短词
npm run plan:init -- "episodes/本期主题"
npm run plan:fix -- "episodes/本期主题"

# 4. 生成 3.0 抓耳音效包（含 Boom/快门）与 112 BPM 律动 BGM，并精准峰值对位
npm run sfx:fetch -- "episodes/本期主题"
npm run sfx:plan -- "episodes/本期主题"

# 5. （macOS 可选，渲染时也会自动补齐）生成 Apple Vision 人物透明抠像遮罩
npm run matte -- "episodes/本期主题"

# 6. 静态零报错校验、抽帧审片与低负载导出成片
npm run check:episode -- "episodes/本期主题"
npm run render -- "episodes/本期主题" --still 6.2 --scale 0.5
npm run render -- "episodes/本期主题" --concurrency 1
```

每一步不确定下一步执行什么时，直接运行：

```bash
npm run status -- "episodes/本期主题"
```

---

## 文档索引

- [Skill 执行入口](SKILL.md)
- [完整部署与生产指南](references/部署与生产.md)
- [引导式制作流程](references/引导流程.md)
- [导演方案字段说明](references/导演方案字段.md)
- [当前状态与能力边界](HANDOFF.md)
