# Liquid Glass 重设计（分支 `liquid-glass`）

把 `apps/web` 的全部组件外观和动效换成 [Liquid Glass UI](https://liquidglass.onemorethink.dev/docs)（MIT，bilalgursen/liquid-glass）的玻璃材质与动效，并新增"根背景"设置（无、纯色、自定义壁纸）。服务器、contracts、移动端都不动。

这份文件跟着分支实时维护。每完成一项就勾上，并在后面写上证据：commit、截图路径或测得的数字。新的决定写进"决策记录"，旧条目只标"已被 Dx 取代"，不改内容。AGENTS.md 规定不提交计划文件，这里是用户明确要求的例外，所以合并回 `main` 之前要删掉它（LG-11）。

**不要在主 checkout 里构建 `apps/web`。** 桌面端加载的就是 `/Users/allen/code/t3code-custom-frontend/apps/web/dist`，在这里 `vp build` 会直接换掉正在用的前端。测包体积、跑 `report:client` 都在旁边的 worktree 里做。

**📐 尺寸检查点。** 尺寸由用户人工定，agent 不自己选（D9）。做到标了 📐 的步骤时，agent 停下这个阶段的尺寸工作，准备好对照截图，把选项填进下面的"尺寸表"，然后通知用户并等回复。不依赖这个尺寸的其他阶段可以继续。用户定下的值写进"尺寸表"的"决定"一列，后面的阶段照着用。

## 决策记录

- **D1 视觉和动效全部来自 kit。** 用户 2026-12-12 决定。kit 没有对应组件的地方，用 kit 的材质构件（GlassLayer、GlassCard 的玻璃参数）拼出来，不另写一套 CSS 玻璃。
- **D2 交互层继续用 Base UI，不引入 `@ui-sdk`。** kit 的成品组件（GlassButton、GlassMenu、GlassDialog、GlassToast、Switch 等）依赖 `@ui-sdk/react@0.1.0-beta.13`；底层构件不依赖它。
  - 证据（2026-12-12 原型，Vite + React 19.3 + `@base-ui/react@1.9.0` + kit，headless Chromium WebGL2）：
    - Base UI Menu 挂 `GlassPopupAnchor` 和 `GlassPopupSurface` 后，打开画面和 kit 自带的 GlassMenu 一致。
    - 点外部关闭时，kit 版弹层多留 350 到 600ms 让玻璃收回；Base UI 版 40ms 内就卸载了，动画被截断。原因是 Base UI 只等弹层元素自己的动画（`getFiniteAnimations(resolvedElement)`，不查子树），kit 的收回动画挂在子元素 `data-glass-hold` 上。
    - 加下面的适配后，Base UI 版同样多留 350 到 600ms，中途截图和 kit 版一致。
    - Base UI ToggleGroup 的选项加 `role="radio"` 后，GlassLens 出现 `data-glass-moving` 和 `data-glass-traveling`，镜头能滑动。
  - 原型目录是临时的：`/private/tmp/claude-501/-Users-allen-code-t3code-custom-frontend/96eb6eea-f112-4a75-9734-de823415cdc6/scratchpad/spike`。
- **D3 内容层保持不透明，玻璃只用于浮在内容上的导航和控件层。**（已被 D8 取代）kit 文档的说法是长文本和表单放在普通卡片上。时间线消息、代码块、diff、终端、文件预览、设置正文都属于内容层。
- **D4 根背景是本机设置。** 设置值存 localStorage，图片存 IndexedDB。服务器设置 schema 不改（见 memory: custom-frontend-only）。
- **D5 kit 源码原样复制到 `apps/web/src/components/liquid-glass/`。** 只复制不依赖 `@ui-sdk` 的文件。t3code 自己的改动全部放在适配层，方便以后对照 kit 上游更新。
- **D6 GlassBadge 的文字流动效果不用。** 它是持续重绘的动画，违反 AGENTS.md "No continuously repainting animations"。徽章用 kit 的玻璃水滴外观加静止居中文字，也就是 kit 在 reduced motion 下的样子。
- **D7 `prefers-reduced-transparency` 关掉 WebGL。** kit 没处理这个媒体查询，由适配层给根节点加开关，退回不透明。`prefers-reduced-motion` kit 已处理，弹簧直接停在终点。
- **D8 背景和透明度先照 kit 的效果做。** 用户 2026-12-12 决定，取代 D3。面板部分已被 D13 取代。
  - 侧栏、主内容面板、右侧面板都改成 kit 玻璃，叠在根背景上，和文档演示一样。
  - 每种玻璃都用 kit 的默认参数，t3code 不另调：GlassCard 透明玻璃的 tint 浅色 0.85、深色 0.62，blur 3px；弹层和对话框是 60% tint、10.25px frost（`glass-popup.tsx` 文件头的说明）。
  - 面板里的消息、代码块、diff、终端保留各自现有的底色，叠在玻璃面板上。
- **D9 尺寸由用户在 📐 检查点人工决定。** 用户 2026-12-12 决定。kit 的着色器按 120 单位高的镜头设计，再按实际高度缩放（`engine.ts` 的 `unit`），所以尺寸越小，鼓起、折射和高光越弱。每个检查点给出三张并排截图：kit 自带组件、t3code 现有尺寸、t3code 换成 kit 尺寸，三张用同一块背景。
- **D10 tint 和 blur 只从一个地方读。** LG-1 的适配层统一提供所有玻璃的 tint 和 blur，默认值就是 kit 的默认值。以后要把透明度和模糊做成设置项（LG-12），只需要加设置界面和存储。kit 每一帧都会重新读 `GlassOptics`，改值不用重建玻璃，可以跟着滑块实时变。现有的 "Glass opacity" 设置在 LG-1 到 LG-11 期间保持原样，只影响 CSS 外观（见 LG-12 的发现）。
- **D11 S0 整体密度：方案 4 混合。** 用户 2026-12-12 选定。
  - 主操作用 kit md 档 40px：发送按钮、对话框按钮、菜单触发按钮。
  - 工具栏按钮用 kit sm 档 32px。
  - 只在悬停时出现的行内小图标（例如消息下面那排）保持 24px。
  - 各尺寸档具体落到哪个调用点，在 S3（LG-5）给出逐档对应表，由用户确认。
- **D12 S3 按钮尺寸按位置定。** 用户 2026-12-12 确认 LG-5 的 S3 表。
  - 对话框、警告框、向导的底部按钮，以及 composer 发送和停止：40px。
  - 标题栏面板开关、侧栏头部图标、文件面板工具条、composer 底部控件：从 28 改 32。
  - 只在悬停时出现的行内图标：保持 24。
  - 菜单触发按钮跟随所在位置，不单独放大。
  - 设置表单、横幅、空状态、卡片内按钮：保持 24 或 28，只换材质。
- **D13 S1 面板布局按 A，底层面板是平铺的，不是液态玻璃卡片。** 用户 2026-12-12 决定，取代 D8 里关于面板的部分。
  - 侧栏、主内容、右侧面板贴边铺满、直角，标题栏保持 52。LG-3 加的间距、边距、圆角这套布局变量不再需要。
  - 这些底层面板是平的：没有玻璃边缘、折射、高光和阴影，也不用 WebGL。液态玻璃只用在浮在内容上面的东西：控件、弹层、对话框、toast、composer 这类。
  - 设了背景时，面板是半透明加模糊的平面，透出背景，透明度和模糊先照 kit 的数值。没设背景时，面板和今天一样。
- **D14 S4 分段控件按 B，侧栏胶囊按 2。** 用户 2026-12-12 决定。
  - 分段控件：选项 28、内缩 2、轨道 32。圆角用 liquid glass 的圆形（胶囊形），不用旧的方角。
  - 侧栏选中胶囊：内缩 4、圆角 12。
- **D15 S5 开关、复选框、单选按 (b) kit sm。** 用户 2026-12-12 决定。开关 50×22（sm 41×18），复选框和单选 18。档位滑块跟 D14 的分段控件走，轨道 32。
- **D16 玻璃色调先不跟随主题。** 用户 2026-12-12 同意先不改，放到 LG-12 再做。
- **D17 S2、S6、S7 都按推荐。** 用户 2026-12-12 决定。没选中的预设已删掉，每处只留一套尺寸。
  - S2 菜单和选择框：行高 32、字号 14，面板圆角 16，内边距 4，行圆角 12（`glassPopupSizes.ts`）。
  - S6 对话框：宽 448、圆角 34、按钮 40、按钮间距 10、页脚内缩 14；警告框宽 352；命令面板宽 640、行高 36（`index.css` 的 `:root`）。
  - S7 提示类：kit 形状、今天的高度。toast 圆角 22，tooltip 圆角 12，输入框、徽章是胶囊形，键帽圆角 6（`glassFeedbackSizes.ts`）。
- **D18 玻璃圆角用 iOS 连续曲线（A）。** 用户 2026-12-12 决定。kit 主引擎原本画的是和 CSS 一样的圆弧，kit 只在波纹渲染器里有连续曲线；现在主引擎也用这条曲线，半径数值不变。CSS 画的表面先不改，记在 LG-10。

## 待定问题（由对应阶段的测量回答）

- [x] Q1 每个 button 都挂 GlassLayer 会不会超预算？busiest 页面上可能有几百个按钮。由 LG-5 的性能门回答。超了的话，ghost 和 icon 按钮用 kit 首帧前的 CSS 外观，不挂 WebGL。
  - 回答（LG-5，软件 GL 实测）：会超。300 个 ghost 一直挂着就是 600 个 canvas；画出来的按钮每个约 25 到 35ms，悬停时 kit 的聚合计算会量所有附近已画的按钮（30 个时一次悬停 220ms）。所以实色变体（default、destructive、secondary 等）随按钮挂载，ghost 和 outline 只在第一次悬停、按下或键盘聚焦时才挂，ghost 离开 900ms 后释放。开发版聊天页静止时只有 3 个玻璃宿主。真 GPU 上的数字还没测
- [ ] Q2 Composer、标题栏这类悬浮在时间线上的玻璃，用 `clear` 还是 `tinted`？`clear` 在内部容器滚动时约每 120ms 重拍一次背后的 DOM（`glass-layer.tsx` 1072 到 1080 行）。由 LG-3 的滚动探针回答。
- [x] Q3 GlassPopup 的触发方式是松手才展开（按住时按钮先被拉动），Base UI Menu 是按下就打开，并支持按住拖到菜单项上松手选择。两者冲突时取哪个？LG-4 实测后决定，属于交互变化，需要用户看过。
  - 回答（LG-4）：保留 Base UI 的交互，按下就打开，按住拖选仍然可用，所以没有交互变化
- [x] Q4 GlassToast 每次出现会让整页"向它倾斜"，需要拍整页快照。t3code 的 toast 很频繁（227 个文件引用）。由 LG-9 的性能门回答，超了就只保留升起动画。
  - 回答（LG-9）：去掉整页倾斜，只保留升起。真 GPU 上 12 轮里有 1 次 77ms 长任务，而且倾斜让每个 toast 晚出现约 230ms
- [x] Q5 右键菜单（`contextMenuFallback.ts`）没有锚点按钮，GlassPopup 的 grow 和 morph 都需要锚点。LG-4 决定是从指针位置生长，还是只用玻璃面板淡入。
  - 回答（LG-4）：只用玻璃外观，从指针角落淡入缩放 150ms
- [x] Q6 大面板用透明玻璃（D8），时间线在面板里滚动时，kit 会把这次滚动当成玻璃后面有变化，约每 120ms 重拍一次背景，并上传一张面板大小的纹理（`glass-layer.tsx` 的 `onScroll`）。由 LG-3 的滚动探针回答。超预算时按顺序试两个办法：先给 kit 打补丁，让 `onScroll` 忽略宿主内部的滚动容器，补丁记进 LG-0 的补丁清单；不行再让大面板退回 kit 的 CSS 外观。
  - 回答（LG-3）：真 GPU（M5 Pro，Metal）上不超预算。1000×800 的玻璃里滚 3 秒，不打补丁是 181 帧、p95 17ms、重拍 23 次、没有超过 50ms 的长任务；打补丁后重拍 0 次。补丁还是留着，因为软件渲染下它是 7fps 和 60fps 的差别。纹理内存：DPR 1 时一块约 3.3MB 画布加 4.4MB 纹理，DPR 2 推算三块面板合计 80 到 90MB（推断，没实测）

## 尺寸表（📐 检查点填写）

"现状"是 t3code 桌面宽度下的值，"kit"是 kit 源码里的尺寸档。"决定"一列只由用户填。

| 组件                 | 现状                                                                   | kit                                     | 检查点         | 决定                      |
| -------------------- | ---------------------------------------------------------------------- | --------------------------------------- | -------------- | ------------------------- |
| 整体密度             | 聊天页按钮实测：24px 21 个，28px 12 个，32px 18 个；正文 16px          | 组件默认 md 档，按钮和输入框 40px       | S0（LG-1）     | 方案 4 混合（D11）        |
| 按钮                 | default 32，sm 28，xs 24，icon 32、28、24                              | sm 32，md 40，lg 48，xl 64              | S0、S3（LG-5） | 按位置定（D12）           |
| 菜单和选择框         | 行高 32，圆角 rounded-lg；设置页选择框高 28                            | 行高 40，面板圆角 24，内边距 6，字号 15 | S2（LG-4）     | B 行高 32、圆角 16（D17） |
| 分段控件             | 轨道 28、圆角 8、内缩 2，选项 24；侧栏线程卡片 78 高，胶囊铺满、圆角 6 | sm 28，md 32，lg 40，圆角 18、20、24    | S4（LG-6）     | B 胶囊形；侧栏 2（D14）   |
| 开关                 | 开关 30×18（sm 26×16，窄屏 38×22），复选框和单选 16，档位滑块轨道 34   | 轨道高 sm 22，md 28，lg 36              | S5（LG-7）     | (b) kit sm（D15）         |
| 输入框               | 侧栏和设置搜索框 26 到 28                                              | sm 32，md 40，lg 48                     | S7（LG-9）     | B 胶囊形、高度不变（D17） |
| 面板布局             | 侧栏贴边，内容区直角铺满，标题栏 52                                    | 卡片默认圆角 28                         | S1（LG-3）     | A，面板平铺（D13）        |
| 对话框和警告框       | 圆角 rounded-2xl                                                       | Apple 警告框布局，胶囊按钮              | S6（LG-8）     | b 宽 448、圆角 34（D17）  |
| toast、tooltip、徽章 | 到检查点时量                                                           | 到检查点时量                            | S7（LG-9）     | B kit 形状（D17）         |
| Composer 和悬浮控件  | Composer 圆角 24                                                       | 到检查点时量                            | S8（LG-10）    |                           |

## kit 组件和 t3code 的对应

| kit 组件                                                  | t3code 中的位置                                                                                  | 阶段              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------- |
| GlassLayer（GlassButton 的底层）                          | `ui/button` 的全部变体（link 除外），`ui/toggle`                                                 | LG-5              |
| GlassActionButton                                         | Composer 发送和停止按钮                                                                          | LG-10             |
| GlassLens（GlassTabs 的底层）                             | `ui/toggle-group` 分段控件，`RightPanelTabs`，GlideThumb 的三个使用处                            | LG-6              |
| Switch、Checkbox、RangeSlider 的渲染器 `controls/glass/*` | `ui/switch`、`ui/checkbox`、`ui/radio-group`，手写的档位滑块 `ComposerModelEffort`               | LG-7              |
| GlassPopup grow（GlassMenu）                              | `ui/menu`、右键菜单兜底                                                                          | LG-4              |
| GlassPopup stretch（GlassSelect）                         | `ui/select`、`ui/combobox`、`ui/autocomplete`                                                    | LG-4              |
| GlassPopup morph（GlassPopover、GlassDropdownMenu）       | `ui/popover`、`ui/preview-card`                                                                  | LG-4              |
| GlassCard 材质                                            | 侧栏、主内容面板、右侧面板（D8），tooltip、ThreadDetailsCard、TimelineMinimap、各种悬浮小卡片    | LG-3、LG-9、LG-10 |
| GlassDialog                                               | `ui/dialog`、`ui/alert-dialog`（按 Apple 警告框布局）、`ui/sheet`、`ui/command`、`AppRouteModal` | LG-8              |
| GlassToast                                                | `ui/toast`                                                                                       | LG-9              |
| GlassInput、GlassSearch 的外观                            | `ui/input`、`ui/input-group`、`ui/textarea`、`ui/number-field`、命令面板输入框、侧栏搜索         | LG-9              |
| GlassBadge（静止，见 D6）                                 | `ui/badge`、`ui/kbd`                                                                             | LG-9              |
| GlassButtonGroup                                          | `ui/group`，标题栏按钮组                                                                         | LG-5              |
| GlassAccordion                                            | 不用。`ui/collapsible` 在时间线工具调用组里，属于内容层                                          | 无                |
| GlassDateReel                                             | 可选。`ui/calendar` 只有 1 处使用                                                                | 无                |
| GlassSlideToConfirm、GlassSweep                           | 不用。t3code 没有对应的交互                                                                      | 无                |

## 落地顺序和依赖

```
LG-0 基线测量 + 引入 kit 构件 + 对照页（无可见变化）
 ├─ LG-1 适配层（Base UI 接 kit，tint 和 blur 统一来源）  📐 S0 整体密度
 │   ├─ LG-4 弹层            ⏸ 📐 S2
 │   ├─ LG-5 按钮            ⏸ 📐 S3
 │   ├─ LG-6 分段控件         ⏸ 📐 S4
 │   ├─ LG-7 开关、复选、滑块  ⏸ 📐 S5
 │   ├─ LG-8 对话框          ⏸ 📐 S6
 │   └─ LG-9 toast、tooltip、输入框、徽章  📐 S7
 ├─ LG-2 根背景设置（只依赖 LG-0，可以和 LG-1 并行）
 └─ LG-3 面板玻璃化和材质令牌（依赖 LG-1、LG-2）  📐 S1
LG-10 业务层表面（依赖 LG-3 到 LG-9）  📐 S8
LG-11 收尾（全量性能对比、i18n 检查、删除本文件）
LG-12 透明度和模糊设置（以后要时再做，只依赖 LG-1、LG-2）
```

LG-4 到 LG-9 只改 `components/ui/` 下各自的文件，互不重叠，可以并行。LG-3 和 LG-10 都会改 `index.css` 和 `my-frontend.css`，必须串行。S0 决定整体密度，所以 LG-4 到 LG-9 的尺寸工作要等 S0 定下来再开始。

下面各阶段里的文件路径都相对 `apps/web/src/`。

每个阶段的"验证"都要三项全勾才算完成：单元或类型检查、实机（`test-t3-app`，Replay (dev) provider，隔离的开发数据）、性能。实机一项还要在同一块背景上，把对照页里的 kit 组件和 t3code 里对应的组件并排截图，差异记在该阶段下面。带 ⏸ 的阶段改变了交互，合并前要用户看过录屏。给用户看的录屏放在参考目录 `shots/review/`（01 到 06，空闲时间已压掉）。

---

## LG-0 基线测量和引入 kit 构件

- [x] 依赖：无
- [x] 文件：`components/liquid-glass/**`（新增，原样复制），lint 和 format 的忽略配置，本文件。另外 `knip.jsonc` 也忽略了这个目录，否则 knip 会报 19 个没人用的文件
- [x] 改动：复制 kit 中不依赖 `@ui-sdk` 的文件，包括 `engine.ts`、`glass-layer.tsx`、`glass-popup.tsx`、`glass-lens.tsx`、`glass-card.tsx`、`dom-snapshot.ts`、`glass-gather.ts`、`glass-badge.tsx`、`glass-action-button.tsx`、`controls/glass/*`、`controls/Icon.tsx`、`controls/shared.ts`。如果 `vp run typecheck` 不通过，最小补丁逐条记在本节下面。
- [x] 对照页：在仓库外的 `/Users/allen/code/t3code-liquid-glass-reference` 建一个页面（AGENTS.md 要求额外的目录放在当前 checkout 旁边），用 kit 自带的 `@ui-sdk` 版组件，叠在和 t3code 相同的背景图上。它只用来给 📐 检查点和各阶段截对照图，不进仓库。可以从原型目录改出来。
  - 证据：`app/`（Vite，`?bg=mesh|soft|light|dark&theme=light|dark&section=…`），`ref-shot.cjs` 按区块截图到 `shots/kit/`。决策日志在同目录 `decisions.tsv`
- [x] 补丁清单：kit 文件的每一处改动都列在这里，写明原因（commit `d086be4d80` 里 19 个文件去掉第一行后和源文件逐字节一致）
  - 每个 kit 文件第一行加 `// @ts-nocheck`。仓库的 `noUncheckedIndexedAccess` 和 `exactOptionalPropertyTypes` 下 kit 报 230 个错，只开 `strict` 时是 0 个（原型目录 `tsconfig.kit.json` 对比 `tsconfig.kit-relaxed.json`）
  - `engine.ts` 的 `getGlassEngine()`：`<html data-glass-disabled>` 时返回 `null`，玻璃退回 kit 的 CSS 外观（LG-1，D7）
  - `controls/glass/runtime.ts` 的 `getGlassRuntime()`：同一条件下在缓存之前 reject，失败结果不会被缓存（LG-1）
  - `glass-layer.tsx` 的 `onScroll`：宿主自己内部的滚动不再让它重拍背后的画面（LG-3，Q6）
  - `glass-layer.tsx` 的 `GLASS_CSS`：去掉 `@layer components{:where([data-glass-host])…}`，同一条规则挪进 `index.css` 的 components 层。React 把 kit 的 `<style precedence>` 放在 `<head>` 最前面，kit 声明的 layer 就成了页面的第一个 layer，排在 base 前面，第一个玻璃按钮挂上时聊天列的 `margin-inline:auto` 失效（LG-5）
  - `glass-layer.tsx` 挂载时：如果宿主已经在指针下面，一开始就算悬停。按需挂载的按钮否则第一次悬停不会鼓起（LG-5）
  - `glass-popup.tsx` 的 `setTuning({tint, blur})`：弹层卡片的色调和磨砂来自 `glassTuning("popup")`，否则 kit 的 `CARD` 常量改不到（LG-4，D10）
  - `glass-popup.tsx` 的 `setByKey(boolean)`：幽灵宿主在弹层打开之后才挂载，kit 看不到是键盘还是指针打开的，由适配层从 `glassLastInput` 的记录传进去，键盘打开和关闭仍然是瞬间的（LG-4）
  - `glass-popup.tsx` 的 `release()`：除了 finish `data-glass-hold` 子元素的动画，也 finish 弹层自己的动画（`index.css` 的 `lg-hold`）。Base UI 只等弹层自己的动画，原先靠子元素的 `animationend` 转发，而浏览器要到下一次渲染帧才派发这个事件，页面没有别的重绘时弹层会多留 0.5 到 2 秒以上（LG-4c，commit `ca3602831a`）
  - `engine.ts` 的着色器 `roundRect`：圆角从圆弧换成 kit 自己 `glass-wave-renderer.ts` 里的 iOS 连续曲线（n = 3.26 的超椭圆，从离角 1.528665 倍半径处开始弯），半径快到一半边长时渐变回圆，胶囊两端仍是正圆。角深处的距离用直边约束，kit 原版在那里偏大约 14%（D18）。微基准里每次在角内的计算多 7 皮秒左右，按每像素约 45 次计算估算，一个弹窗每帧多约 15 微秒
  - `glass-popup.tsx` 的 `from: 'side'`：morph 带出的方向跟着弹层所在的一侧，开在上方的 popover 从按钮里升起，不再先冲过头再落回（LG-4b）
  - `glass-popup.tsx`：用宿主自己的 document 和 window（快照、滚动位置、滚动和按键监听、合成按压的 `view`），线程弹出窗口里的弹层折射的是弹出窗口自己的内容（LG-4b）。`window.devicePixelRatio` 和 `onScroll` 里的 `instanceof Element` 仍按主窗口
  - `dom-snapshot.ts` 的 `walk`：`fixed`、`sticky` 且 z-index 为负的元素在原位画，不再推到最后画在上面。否则 z -10 的背景被画在主内容面板和文字上面，主内容上的透明玻璃折射的是光秃秃的背景（LG-3c，commit `713f7edd23`）。滚动时的重拍次数前后相同，3500 个元素整页快照约 17 到 18ms，前后相同
  - `dom-snapshot.ts`、`glass-layer.tsx`、`glass-lens.tsx`：快照用宿主自己的 `document` 和 `window`（`ownerDocument`），不再用主窗口的。否则线程弹出窗口里的玻璃折射的是主窗口的内容（LG-3c）。`glass-popup.tsx` 的同类改动交给 LG-4b。`engine.ts` 的窗口级监听（光标光、滚动刷新边缘、resize）仍只在主窗口
  - 不是对 kit 文件的改动，但相关：`apps/web/vite.config.ts` 让 React Compiler 跳过 `components/liquid-glass/`。kit 自己管理 ref 和 rAF，编译后会插入 18 处缓存调用，排除后是 0 处（LG-1）
- [x] 结果：应用外观不变，kit 能在 web 包里编译。commit `d086be4d80`
- [x] 验证
  - [x] 单元：`vp run typecheck` 通过。`vp run check:changed` 的 format、lint、typecheck 通过；knip（`edgeSpring.ts` 的 `LEAD`、`TRAIL`）、i18n（目录过期）、React Compiler 覆盖测试（`GlideThumb.tsx`）三项在基础代码上就失败，不是这次引入的
  - [x] 实机：开发服务器（`~/.t3/dev` 数据）照常启动，聊天页和设置页正常
  - [x] 性能：在 `main` 上测基线并记下数字，之后所有阶段都和它比。注意两边各有一轮跑在高负载下（load 约 16 到 17，15 核，当时有 agent 在跑），A/A 里有 6 项被判成"变好"，所以这份基线偏宽。等机器空闲时重跑一次再拿来做严格比较
    - [x] `report:client ab main main`，每边 2 轮（输出在参考目录 `perf/aa-main/`、`perf/aa-main.log`）。缓存加载 JS：线程页 9,258 KiB、欢迎页 6,348 KiB。heap：加载后 63.7 MB，全部回合后 93.1 MB。空闲时 renderer 任务占比：空闲线程 0.5%，正在输出的线程 3.9%。切换 contentMs 多数在 23 到 52ms
    - [x] `report:client noise` 写成 `perf/floors-aa-main.json`。`switch.short.first.paintMs`、`switch.working.revisit.*` 等几项的下限带 ⚠，说明负载噪声大
    - [x] ~~自写滚动探针~~ 不需要：`report:client` 自带 `scroll-long`（长线程滚动，记录掉帧和 LoAF），基线里已经包含
    - [x] ~~自写静止探针~~ 用 `report:client` 自带的 `idle.*.taskPct`（renderer CPU），rAF 次数在开发版里直接数（设置页静止 2 秒 0 次）
  - [x] 本阶段的失败条件：kit 没有被任何组件引用时，初始加载 JS 增加超过 5 KiB（说明没被 tree-shake 掉）。实测 `apps/web/dist/**/*.js` 前后都是 51,165,930 字节，增长 0

## LG-1 适配层

- [x] 依赖：LG-0
- [x] 文件：`components/liquid-glass-adapters/**`（新增），`index.css`（只加 hold 规则），`appInit.tsx`，`threadPopoutStore.ts`（弹出窗口也装上同样的监听），`apps/web/vite.config.ts`，`knip.jsonc`（`glassTuning.ts` 在 LG-3 有人用之前先忽略）。commit `126d5509cf`
- [x] 改动：写好让 Base UI 接上 kit 的适配，后面的阶段都用它。
  - 弹层收回等待：给弹层本身挂一个有限长的占位动画，kit 收回玻璃时在 `release()` 里一起 finish（LG-4c 的补丁。原先从 `data-glass-hold` 子元素的 `animationend` 转发，事件要等下一次渲染帧，见补丁清单）：
    ```css
    @keyframes lg-hold {
      to {
        opacity: 1;
      }
    }
    [data-glass-popup][data-ending-style]:not([data-glass-off]) {
      animation: lg-hold 60s linear forwards;
    }
    ```
  - 根开关：`prefers-reduced-transparency` 时 `<html>` 加 `data-glass-disabled`（`glassDisabled.ts`），kit 的引擎和控件运行时都拿不到 WebGL，退回 kit 的 CSS 外观。WebGL2 本来不可用时 kit 自己就会退回。"用户关闭"要等 LG-12 有设置项时再接到这个属性上。没有用 `data-glass-off`，那是 kit 给单个元素用的属性
  - 主题：挪到 LG-3。玻璃第一次出现在产品里是 LG-3，到那时才能确认 `data-theme-id` 用户主题、对比度设置（`--appearance-contrast-*`）、`my-frontend.css` 的 graphite 配色都能传到玻璃上
  - tint 和 blur 的统一来源（D10）：`glassTuning(kind)`，现在返回空对象，也就是 kit 默认值，这一阶段不加任何设置界面
  - 已知限制：kit 引擎的指针和键盘监听挂在主窗口上，弹出窗口（thread pop-out）里的玻璃没有悬停和按下的光。不修，记在这里
- [x] 📐 S0 整体密度（已定，见 D11）：在测试页里放一组按钮、菜单、分段控件和开关，分别截 t3code 现有尺寸和 kit md 档两套，再配对照页的同一组。通知用户定密度，结果写进尺寸表
- [x] 结果：Base UI Menu 和 ToggleGroup 接 kit 构件的效果在 D2 的原型里和 kit 自带版本一致（收回动画 350 到 600ms，和 kit 相同；没有适配时 40ms 内就卸载）。没有另做产品内测试页，LG-4 和 LG-6 就是真正的接入
- [x] 验证
  - [x] 单元：`data-glass-disabled` 下引擎返回 `null` 的用例（现在在 `glassDisabled.browser.test.tsx`）。转发收回的用例在 LG-4c 随转发一起删了，真 kit 的关闭卸载由 `popupGlass.browser.test.tsx` 覆盖
  - [x] 实机：合入后开发版正常加载，`lg-hold` 规则已生效。逐帧对比挪到 LG-4，那时菜单才真正变成玻璃
  - [x] 性能：开发版设置页静止 2 秒，rAF 回调 0 次。构建后 JS 总量 51,166,708 字节，比 LG-0 多 778 字节

## LG-2 根背景设置

- [x] 依赖：LG-0（不依赖 LG-1）
- [x] 文件：`wallpaper/**`（新增），`components/settings/BackgroundSettings.tsx`（新增），`AppearanceSettingsPanel.tsx`，`settingsSearch.ts`，`routes/__root.tsx`，`i18n/translations/*.json`（11 个语言），`index.css`。commit `9252f98f60`
- [x] 数据结构（先定这个再写逻辑）：
  ```ts
  type Wallpaper =
    | { _tag: "None" } // 现状：主题自带背景图，否则 --background
    | { _tag: "Color"; color: string } // hex
    | { _tag: "Image"; imageId: string; fit: "cover" | "contain" | "tile"; dim: number }; // dim 0 到 0.8
  ```
  - 设置值：localStorage `t3code:wallpaper`，用 `hooks/useLocalStorage.ts` 加 Schema 校验
  - 图片：IndexedDB 存 Blob，键是 `imageId`。导入时缩到长边 2560px 以内，因为 `dom-snapshot` 每次重拍都要把这张图画进 Canvas2D
  - 优先级：用户壁纸 > 主题自带的 `--theme-background-image`（`themeBackground.ts`）> `--background`。实际上应用 CSS 目前没有用到 `--theme-background-image`，所以"无"就是 `--background`。LG-3 如果让主题背景图露出来，要在那里重新确认这个顺序
  - 绘制：根部一个 `fixed inset-0` 的 `[data-app-wallpaper]` 元素，放在所有内容后面。它必须是真实的 DOM 元素，`dom-snapshot` 才画得到
  - 实际做法：元素是 `RootRouteView` 里 `ToastProvider` 的第一个子节点，`-z-10`。`body` 加了 `isolate`，否则负 z-index 会画到 body 背景下面。查过现有三处 `-z-10`，父元素都已经是独立的层叠上下文，不受影响
- [x] 改动：外观设置里新增"背景"一节，可选无、纯色、图片。图片可以上传、替换、移除，可以调填充方式（Fill、Fit、Tile）和暗化程度。图片存成 webp，浏览器不能编码 webp 时用 jpeg。从图片切到无或纯色会删掉图片
- [x] 结果：设置能保存和读取，刷新后还在（开发版实测：选纯色后刷新，设置仍是 `#4f46e5`，`[data-app-wallpaper]` 的背景色和 z-index 都对）。选"无"不渲染任何元素。各面板还是不透明的，所以背景看不到，要等 LG-3 把面板换成玻璃后才露出来。桌面端重启和下面的实机截图放到 LG-3 之后补
- [x] 验证
  - [x] 单元：`wallpaper.browser.test.tsx` 五个用例，坏数据回到 `None`、纯色、图片加暗化、缺图回到 `None` 并改写设置、导入缩放到 2560px。逐个破坏代码，对应用例都会失败
  - [x] 实机（`shots/LG-2/live/01` 到 `12`，总览 `shots/LG-2/LG-2-live-sheet.png`）
    - 深色：从图片切到无，`<html>` 去掉 `data-has-wallpaper`，背景元素卸载，侧栏回到不透明的 `rgb(24,24,24)`，和 main 一样。切纯色后背景元素是 `rgb(79,70,229)`，刷新后还在。再选图片时显示"Choose image"，传图之前设置仍是纯色，因为切走时已经删掉了原图（符合上面的设计）。传图后是图片，点 Remove 回到无
    - 浅色：无的侧栏是不透明的 `oklch(0.985 0 0)`；纯色和图片下侧栏是 85% 的色调（深色是 62%），所以浅色下背景只淡淡透出来
    - 结束时恢复成深色加 `mesh-dark.png` 图片（新 imageId）
    - 主题背景图的优先级没测：应用 CSS 仍然没用 `--theme-background-image`（只有 `themeBackground.ts` 设置它），已发布主题的背景图本来就不会画出来
  - [x] 性能：缓存加载 JS，主入口 +3,642 字节，一个语言文件约 +1.4 KiB，合计约 5 KiB，低于 15 KiB。设置页懒加载块 +10,390 字节。重渲染只做了推断没有实测：只有 `AppWallpaper` 和设置页订阅这个 localStorage 键，`AppWallpaper` 是根部的叶子节点
  - [x] i18n：22 个新键手动插进 11 个语言文件，每个文件只增不删、不动已有行。`vp run i18n:check` 在 web、mobile、desktop 都通过（agent 的工作分支上，那里另外删了 6 个没人用的键）。没有把那次删除合进来，属于本分支范围外的修复，所以本分支上 i18n 检查仍是基线的失败状态

## LG-3 面板玻璃化和材质令牌

- [x] 依赖：LG-1、LG-2
- [x] 文件：新增 `liquid-glass-adapters/GlassPane.tsx`（包一层 GlassCard，tint 和 blur 走 `glassTuning("panel")`），`ui/sidebar.tsx`，`AppSidebarLayout.tsx`，`ThreadRouteView.tsx`，`ChatView.tsx`（14 行），`PreviewPanelShell.tsx`，`DiffPanelShell.tsx`，`ThreadTerminalDrawer.tsx`，8 个页面外层容器，`index.css`，`my-frontend.css`，`test/browserSetup.ts`，`knip.jsonc`。commit `fdd04f37de`，测试修正 `6cfdea951e`，换背景后玻璃立即刷新 `12a3bb124b`
- [x] 改动：先减后加。
  - 先减：侧栏容器的 `border-r` 和 `bg-sidebar surface-grain`、`SidebarInset` 的 `bg-background surface-grain`、聊天标题栏、工作区、对话区、右侧面板和 diff 面板（inline、embedded）的不透明底色，以及 8 个页面外层的 `bg-background`
  - 再加：侧栏、主内容、右侧面板换成 GlassPane。聊天路由里聊天列和右侧面板各是一块玻璃，中间隔 `--pane-gap`。面板嵌在面板里（PR 页、Issues 页的内联右侧面板）退化成普通 div
  - `surface-glass`、`dropdown-glass`、`dialog-glass`、`alert-glass` 改成 kit 的 CSS 外观（60% tint，白色，深色 `#282828`；模糊 10.25px；饱和度 1.5）。Glass opacity 设置仍然生效，80% 对应 kit 的 60%。`dialog-backdrop` 改成 30% 黑，去掉模糊
  - 侧栏行高亮：只做了一半。stock 浅色和 graphite 深色的行悬停、选中改成半透明叠色。真正的玻璃高亮由 LG-6 的 GlideThumb 和 LG-4 的菜单项做
  - 测试：`test/browserSetup.ts` 给所有浏览器测试加 `data-glass-disabled`，因为测试浏览器用软件 WebGL，面板大小的玻璃每帧约 150ms。测玻璃本身的测试自己打开、结束时恢复原状态
  - 换背景后的刷新：透明玻璃只在被唤醒时重拍背后的画面，换背景后侧栏一直显示旧背景。`AppWallpaper` 在新背景画出后用 kit 的 `glass-measure` 唤醒所有玻璃宿主（`liquid-glass-adapters/glassRefresh.ts`）。开发版实测换色后两块面板立即跟着变
- [x] 📐 S1 面板布局：用户选 A，底层面板平铺（D13）。截图在参考目录 `shots/S1/`
- [x] LG-3b 按 D13 重做（commit `65e9599b01`，分支 `lg-3b-flat-panes`）
  - 先减：删掉 `GlassPane.tsx`、`--pane-*` 变量、内缩时的标题栏偏移、Electron 拖动条、ThreadRouteView 和 SidebarInset 的 `glass` 开关、`glassTuning` 的 `"panel"`。另外 15 个 LG-3 改过的面板文件和 `main` 逐字节一致，只换了下面的类名
  - 再加：新增 `bg-pane`，替换面板里内层填充的 `bg-background`（ChatView、页面外层、内联的 PreviewPanelShell 和 DiffPanelShell）。`AppWallpaper` 在 `<html>` 上设 `data-has-wallpaper`，这时侧栏和主内容变成自身 `--sidebar`、`--background` 的 85%（浅色）或 62%（深色），`bg-pane` 变透明避免叠色。右侧面板在主内容里，共用这层底色，保留自己的 `border-l`。侧栏 `border-r` 恢复，graphite 行颜色恢复到 `my-frontend.css`
  - 模糊加在背景图上（3px，四周放大避免边缘发虚），不加在面板上。Chrome 真 Metal、2x、关 vsync 的滚动探针：不透明面板每秒 8.4k 帧，背景图模糊 9.3k，面板 `backdrop-filter` 1.44k（每帧多约 0.6ms，面积越大越慢）。另外面板上的 `backdrop-filter` 会让 `fixed` 子元素以它为包含块。只用了模糊，没加 kit 卡片的 `saturate(1.5)`
  - 无背景时和 `main` 一致：同一个面板外壳在 `main` worktree 和本分支里，所有面板层的计算样式和尺寸相同，2x 截图浅色、深色 pixelmatch 阈值 0 下 0 像素差异（`shots/LG-3b/parity/`）。开发版实测无背景时侧栏 `rgb(24,24,24)`、内容 `rgb(31,31,31)`，有图片背景时是同色 62%
  - 背景图解码后才唤醒玻璃：`AppWallpaper` 用 `Image.decode()` 等图片解码完再唤醒，图片还在读取时什么都不做，有测试覆盖
  - [x] LG-3c 已修（commit `713f7edd23`）：kit 的 DOM 快照把所有 `fixed` 元素放到最后画，固定在 z -10 的背景被画在主内容面板和文字上面（`shots/LG-3b/finding-snapshot-wallpaper-over-main-dark.png`）。修后玻璃中心像素从光秃秃的背景色变成面板色调叠背景（`shots/LG-3c/snapshot-{before,after}.png`）；开发版实测标题栏按钮的玻璃是深色面板色，不再是紫色背景（`shots/LG-3c/live/header-hover-crop.png`）。`wallpaper.browser.test.tsx` 新增用例，修前失败。弹出窗口问题同批修了，见补丁清单
  - 没做：快照忽略 CSS `filter`，玻璃折射的是没模糊的背景。补丁 6 行（`shots/LG-3c/filter-blur.patch`），但有模糊的图片背景下 GPU 光栅时间多约 50%（按钮区域 1.7 到 2.85ms，600×500 对话框 7.0 到 10.3ms）。玻璃自己的色调盖在上面，差别不明显（`screen-wallpaper-blur-filter-{off,on}.png`），先不做
  - 待定：右侧面板里有几个标签页内容在有背景时仍不透明（`FileBrowserPanel`、`PullRequestDetailPanel`、`FilePreviewPanel`、`PreviewView`、DiffPanel 内容区），当作内容处理，和 LG-3 一样。stock 浅色主题的侧栏行在有背景时用原来的不透明令牌
- [x] 结果：设了背景后，侧栏和主内容透出模糊的背景（开发版实测图片背景）；没有设背景时和 `main` 一样不透明
- [ ] 验证
  - [x] 单元：`vp run typecheck` 通过。Sidebar、preview、RightPanelTabs、AppSidebarLayout、ChatView 的浏览器测试通过。`ChatView.modelPick` 和 `ChatView.handoffCompaction` 在基础代码上同样超时失败，不是这次引入的
  - [ ] 实机：聊天、设置、diff、文件、终端、浏览器面板各截一张，浅色和深色各一遍，再加一张 `data-glass-disabled`。每张都分别在无背景、纯色、图片三种背景下截。已截：聊天和设置在深浅色 × 无、纯色、图片（`shots/LG-2/live/`），聊天加 diff 在深浅色 × 纯色、图片（`shots/LG-3/readability/`）。还差文件、终端、浏览器面板和 `data-glass-disabled`
  - [x] 可读性：用 Replay showcase 线程（标题、行内代码、列表、代码块、表格）加右侧 diff 面板，深浅色 × 图片和纯色四种都能看清（`shots/LG-3/readability-sheet.png`，原图在 `shots/LG-3/readability/`）。深色图片下"Worked for 32s"这类次要文字落在偏红的区域对比度偏低，但能读。diff 面板的标签页内容区仍是不透明的（上面那条遗留），所以 diff 本身和 main 一样
  - [x] 主题：LG-3b 后面板颜色取各自的主题色，graphite 的层次和 T3 Chat 的粉色分隔线都回来了。浮层玻璃的色调仍固定白或 `#282828`，按 D16 留给 LG-12
  - [ ] 性能
    - [x] 滚动探针，用来回答 Q6：见 Q6 的回答
    - [ ] 滚动探针，用来回答 Q2：composer 用 `clear` 时，同样的失败条件，失败就改用 `tinted`。没测，挪到 LG-10（composer 在那里换材质）
    - [ ] `report:client ab main liquid-glass`：切换 p75 不能超过 noise 下限；GC 后 heap 增加不超过 10%。面板不再是 WebGL，原来推算的 80 到 90MB 显存不存在了，GPU 内存只看浮层
  - [ ] Electron 实机：macOS 红绿灯位置、`wco`、标题栏拖动（LG-3b 后恢复成 main 的行为）
  - [x] 控制台的 3 条 "flushSync was called from inside a lifecycle method"：不是加载时出的，是打开设置的外观页时出的。调用栈是 TipTap 的 `ReactRenderer` 在 React 渲染中挂 `ReactNodeView`（`@tiptap/react`）。分支没碰 TipTap，不是这个分支引入的

## LG-4 弹层 ⏸

- [x] 依赖：LG-1、LG-3
- [x] 文件：`components/ui/menu.tsx`，`components/ui/select.tsx`，`components/ui/combobox.tsx`，`components/ui/autocomplete.tsx`，`components/ui/popover.tsx`，`components/ui/preview-card.tsx`，`contextMenuFallback.ts`，`index.css`，新增 `liquid-glass-adapters/popupGlass.tsx`、`glassPopupSizes.ts`、`popupGlass.browser.test.tsx`，`glassLastInput.ts`（原 `glassPopupHold.ts`，LG-4c 改名）记录最后一次输入是键盘还是指针。commit `b3c5f75c0a`
- [x] 改动：菜单用 grow，选择框和组合框用 stretch，popover 用 morph。kit 要求触发按钮本身就是玻璃，t3code 的触发器形状各异，所以弹层在打开它的触发器上叠一个"幽灵"宿主来画这段玻璃，触发器保留自己的结构和 LG-5 的玻璃。行高亮是行文字色 10% 的叠色，kit 的按压光落在按下的位置。
  - 只做 CSS 淡入的：preview-card、悬停打开的 popover、子菜单、带 `anchor` 的弹层、`keepMounted`、`tooltipStyle`、panel 变体、autocomplete、右键菜单
  - 选择框的列表改到触发器下方（原来默认盖住触发器）；玻璃模式下隐藏选择框的滚动箭头
- [x] Q3：保留 Base UI 的交互，按下就打开，按住拖到菜单项上松手能选中。幽灵宿主 `pointer-events: none`，kit 的松手才展开不会触发
- [x] Q5：右键菜单只用玻璃外观加从指针角落淡入缩放 150ms，减少动效时直接移除。没有锚点元素，做 grow 要给命令式 DOM 包一层 React 根，而且只能从一个点长出来
- [x] 📐 S2 菜单行高、面板圆角、内边距、字号。用户选 B（D17）。实机：菜单行 32 高、字号 14、行圆角 12，面板圆角 16，右键菜单同样（`shots/S-final/s2-menu.png`）
- [x] 结果：菜单从按钮里长出来，选择框和按钮之间有一段会拉断的颈部，关闭时原路收回。
  - [x] 实机发现的问题，LG-4b 已修（commit `1b89dbbeab`、`2ef0a5effe`）
    - morph 落点：kit 的 morph 把面板往外带 60px（`MORPH.drop`）再落回来，适配层用的是默认 `from: 'top'`，所以开在按钮上方的 popover 先往上冲过头再落下来。给 kit 加了 `from: 'side'`，方向跟着弹层所在的一侧。实机复查：从按钮里升起后落到位，最后约 400ms 有一段 9px 左右的弹簧收尾，没有跳变。亮青色是 kit 自己的按压光，约 700ms 平滑褪到静止色，和 kit 的 GlassPopover 一样
    - 内容先于玻璃出现：kit 只给 `role=option` 排队，搜索框、分组标题、状态行、滚动条不在队列里。组合框的内容包进 `data-glass-list`，`index.css` 让 stretch 弹层的列表透明度跟着第一个选项走。探针：组合框 20 帧到 0 帧，选择框分组标题 4 帧到 0 帧。实机复查分支组合框没有提前出现的内容
    - 色调：kit 的 GlassSelect 也是从淡紫变深，和我们一致，不改
    - 覆盖面：`anchor` 是元素或 ref 时，幽灵宿主盖在 anchor 上，玻璃从它长出来；函数或矩形这类虚拟 anchor 仍然淡入。Git 操作、项目脚本两处、"选择编辑器"现在是玻璃（实机确认 Git 操作菜单）。`ComposerSelectControl` 以前没注册成触发器，现在注册了。245 个调用点的去向在 `shots/LG-4b/call-sites.tsv`：选择框 102、菜单 68 走玻璃，子菜单 16、popover 14 等走淡入
    - 弹出窗口：`glass-popup.tsx` 用宿主自己的 document 和 window，kit 的按键、指针抬起、取消监听也挂到宿主窗口
  - [x] 实机又发现一个（LG-4 时就有），LG-4c 已修（commit `ca3602831a`）：模型选择 popover 用 Esc 关闭后，原位置留着磨砂矩形，触发按钮被压暗（`shots/LG-4b/live/popover-close-trigger-5fps.png`）。刷新后第一次打开最容易出现
    - 根因：探针显示 kit 在按 Esc 后 1ms 就调用了 `release()`，但弹层要等 `lg-hold` 被转发 finish，转发靠子元素的 `animationend`，浏览器在 510 到 520ms 后的下一次渲染帧才派发；没有别的重绘时更久（2.3 秒以上）
    - 修法：kit 补丁，`release()` 直接 finish 弹层自己的动画，删掉事件转发。LG-4c agent 的看门狗（强制 3 帧或 1.5 秒后结束）只是兜底，没合，分支已删
    - 实机：刷新后第一次打开、Esc 关闭，三次分别 25ms、24ms 和 150ms 内卸载（修前 510ms 到 2.3 秒以上）。录屏 `shots/LG-4c/live/{before,after}-cold-esc.mp4`，逐帧图 `{before,after}-sheet-5fps.png`。热启动下 popover 指针关闭 554ms、菜单 Esc 约 400ms、分支组合框 450ms，是 kit 自己的收回动画，没有残留
- [ ] 验证
  - [x] 单元：`combobox.test.tsx`、右键菜单键盘测试、`popupGlass.browser.test.tsx` 4 个用例（按住拖选、键盘打开和 typeahead、选择框、弹出窗口里的菜单）通过。rebase 到 LG-3/LG-5 之后 7 个文件 15 个用例通过，typecheck 通过
  - [x] 实机：Git 操作菜单、分支组合框、模型选择、线程操作（右键菜单兜底）已看过并录屏（`shots/LG-4/live/*.mp4`，修后 `shots/LG-4b/live/LG-4b-live.mp4`，LG-4c 修后 `shots/LG-4c/live/after-cold-esc.mp4`）
    - 2026-12-12 按现在的尺寸重录，带关闭（`shots/review/01-popups.mp4`）。鼠标关闭（点外面、选一项）时玻璃约 0.3 秒缩回按钮，约 0.5 秒卸载（`shots/close-anim/{outside,select}-close-sheet.png`）。Esc 关闭是瞬间的，这是 kit 的设计（`glass-popup.tsx` 的 `byKey`：键盘开关不放动画）。用户反馈"缺少消失动画"，Esc 要不要也放动画等用户定
  - [ ] 关闭后触发按钮的字隔着玻璃发虚约 0.7 秒，然后一下子变回原样（`shots/close-anim/select-close-long.png`）。打开时开头几帧也一样。怀疑是幽灵宿主盖在按钮上面，按钮自己的字只能透过玻璃看到，待查
  - [x] `ChatView.modelPick.browser.test.tsx`、`ChatView.handoffCompaction.browser.test.tsx` 各有一个用例失败：打开模型选择器后找不到选项和搜索框。不是这个分支的问题，`main` 上一样失败：上游 `4552308736`（"model picker opens on reasoning and grows into the model list"）让模型按钮先打开推理强度卡，但没改这两个测试，它的父提交 `1402f98552` 上两个都通过。fork 只改前端，不修上游的测试
  - [ ] 性能：开发版关闭菜单后静止 1 秒 rAF 0 次，幽灵宿主已卸载。打开菜单的 INP 对比等 `report:client`

## LG-5 按钮 ⏸

- [x] 依赖：LG-1
- [x] 文件：`components/ui/button.tsx`，`components/ui/toggle.tsx`，`components/ui/group.tsx`，`ui/dialog.tsx`，`ui/alert-dialog.tsx`，新增 `liquid-glass-adapters/buttonGlass.tsx` 和它的测试，D12 列出的各处尺寸，3 个可拖动侧栏行，`index.css`，kit 两处补丁。commit `aca1b6473f`
- [x] 改动：按钮变体对应到 kit 材质。default 用 `tinted` 加 primary 色，outline 和 glass 用 `clear`，ghost 平时透明、悬停和按下时出现玻璃。有拖拽的地方（侧栏线程行）关掉 `pull`。
  - 实际做法（Q1 的回答决定）：`default`、`destructive`、`secondary`、`overlay`、`media-close` 是 tinted、随按钮挂载；`glass` 是 clear、随按钮挂载；ghost 一族、`media-navigation`、`warning-outline` 是 tinted、第一次碰到时才挂，离开 900ms 后释放；`outline`、`destructive-outline` 是 clear、碰到时才挂，挂上就不释放；`link` 没有玻璃。`Group` 里的按钮随组挂载、关掉 `pull`，分体按钮两半融成一块。对应表在 `ui/button.tsx` 的 `buttonGlass` 和 `ui/toggle.tsx` 的 `toggleGlass`
  - `Button` 多了可选的 `pull` 属性，在 `SidebarThreadGroup.tsx`、`SidebarProjectFolderHeader.tsx`、`SidebarRowLayoutRow.tsx` 三处可拖动行上关掉
  - 修了两个只有挂上玻璃才出现的问题：kit 样式层级打乱页面 layer 顺序（见补丁清单）；按下时挂载玻璃会重建按钮的子节点，Chromium 丢掉这次点击（`buttonGlass.tsx` 的 `wrap(children)` 保持结构不变）
  - 已知：outline 按钮在碰到之前保持原来的 CSS 外观，在玻璃面板上会显得不透明。相邻 6px 内的玻璃按钮会融在一起（kit 默认）
- [x] 📐 S3 按钮尺寸落到哪些位置（已定，见 D12）。2026-12-12 盘点（1,092 个 `Button` 调用点，误差约 ±10%）发现尺寸档和用途对不上：主操作多数是 32 或 28px 的对话框底部按钮，24 和 28px 两档在设置表单、横幅、卡片里混用，标题栏、侧栏头部、composer 底部这几处工具栏大多不是 `Button`。所以按位置来定，不按尺寸档来定。提议如下，等用户确认：

  | 位置                                                            | 现状                         | 提议                                                   | 改在哪（一处改动覆盖多处）                                                                                                                                                                                               |
  | --------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | 对话框、警告框、向导的底部按钮，约 193 处                       | 32 或 28                     | 40，胶囊                                               | `DialogFooter`（`ui/dialog.tsx:208`）、`AlertDialogFooter`（`ui/alert-dialog.tsx:105`）、`WizardFooter`（`ui/wizard.tsx:45`）。注意关闭和确认按钮的 `data-slot` 是 `dialog-close`、`alert-dialog-close`、`dialog-action` |
  | Composer 发送和停止                                             | 32                           | 40，GlassActionButton                                  | `chat/ComposerPrimaryActions.tsx:445`、`:163`（原生 `<button>`）                                                                                                                                                         |
  | 标题栏面板开关、侧栏头部图标、文件面板工具条、composer 底部控件 | 28                           | 32                                                     | `ui/toggle.tsx` 的 sm 档、`sidebar/SidebarThreadHeader.tsx:157`、`files/fileSurfaceChrome.tsx:70`（40 处）、`chat/ComposerControl.tsx`、`index.css:146` 的 `--workspace-titlebar-control-size`                           |
  | 只在悬停时出现的行内图标（消息操作、侧栏行操作）                | 24                           | 24 不变                                                | `chat/MessageCopyButton.tsx:17` 等，侧栏行操作是原生 `<button>`                                                                                                                                                          |
  | 菜单触发按钮，74 处                                             | 20 到 32，散在工具栏和表单里 | A：跟随所在位置（工具栏里 32，表单里同表单）。用户选 A | 无统一入口，B 要逐处改                                                                                                                                                                                                   |
  | 设置表单、横幅、空状态、卡片内操作，约 640 处                   | 24 或 28                     | A：保持 24 或 28。用户选 A                             | `ui/button.tsx` 的尺寸表，一处改全部                                                                                                                                                                                     |

- [x] 结果：按钮悬停时鼓起，按下时变大，点下后有光（参考目录 `shots/LG-5/` 的 before/after 各 12 张）。开发版聊天页标题栏按钮已是 32，聊天列恢复居中
- [ ] 验证
  - [x] 单元：`vp run typecheck` 通过；`Button` 的调用方式不变。`apps/web` 浏览器测试 226 个文件只有基线就失败的 2 个没过。新增 `buttonGlass.browser.test.tsx` 三个用例，各自在被保护的行为坏掉时失败
  - [x] 实机：标题栏、Git 分体按钮、侧栏、设置页的按钮录了一段（`shots/review/02-buttons.mp4`），设置里拖动侧栏行的字段换位再换回来（`04-radio-drag.mp4`）。分体按钮中间那道竖线是代码里本来就有的分隔线（`THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS`），悬停时接缝没有别的线
  - [ ] 性能，用来回答 Q1：数出最忙页面上存活的 GlassLayer 个数。挂载开销让切换 p75 超过 noise 下限、GC 后 heap 增加超过 10%，或滚动掉帧比基线多 5% 以上，就让 ghost 和 icon 按钮不挂 WebGL

## LG-6 分段控件和滑块 ⏸

- [x] 依赖：LG-1
- [x] 文件：`components/ui/toggle-group.tsx`，`components/GlideThumb.tsx`，`Sidebar.browser.test.tsx`，新增 `ui/toggle-group.browser.test.tsx`。模型选择器和 RightPanelTabs 不用改。commit `8fb2acaed6`
- [x] 改动：`toggle-group` 的 segmented 单选变体换成 Base UI `RadioGroup`（`role="radiogroup"`、`radio`、`aria-checked`，只有一个 Tab 停靠点，方向键选中并循环），挂 GlassLens。多选和其他变体不变。再点已选中的项不再清空选择。RightPanelTabs 是可拖动排序、带关闭按钮的 `aria-pressed` 按钮，不是 `role="tab"`，没挂。GlideThumb 保留弹簧逻辑，滑块换成 kit 的 tinted 玻璃胶囊（clear 会把上面的行文字折射两次），顺带修好了它的 React Compiler 覆盖失败
  - 尺寸变量：分段控件在 `toggle-group.tsx` 的 `SEGMENTED_SIZE`（`--segmented-item-h`、`--segmented-item-px`、`--segmented-inset`、`--segmented-radius`，选项圆角 = 轨道圆角 − 内缩，保持同心）。GlideThumb 的内缩是 `--glide-thumb-inset`，圆角在各调用处的 class 里
  - 遗留：`ui/toggle.tsx` 里的 segmented 变体现在没人用了，LG-5 改 toggle.tsx 时顺手删
- [x] 📐 S4 分段控件高度、圆角，GlideThumb 胶囊的高度和内缩距离。用户选 B 加胶囊圆角、侧栏方案 2（D14）。LG-3b 落地（commit `5a07743cab`）：选项 28、内缩 2、轨道 32、内边距 12，圆角 = 选项高 / 2 + 内缩，各档实测都是胶囊（`toggle-group.tsx:17`）；侧栏胶囊内缩 4、`rounded-xl` 12（`Sidebar.tsx:3722`）；模型选择器两处内缩 2、全圆。截图 `shots/LG-3b/segmented-switch-*`、`capsule-*`
  - 分段控件：今天（轨道 28，选项 24，内缩 2，圆角 8）；B 工具栏 32（选项 28，内缩 2，圆角 16，和 D12 的工具栏 32 对齐）；kit sm（选项 28，内缩 4，轨道 36，圆角 18）；kit md（选项 32，内缩 4，轨道 40，圆角 20）
  - 侧栏胶囊：今天（铺满，圆角 6）；内缩 4、圆角 12；内缩 2、圆角 18。侧栏线程卡片实际 78 高，所以 kit 的"胶囊形"在这里会变成很大的跑道形，只在模型列表这类 32 到 36 高的行上合适
- [x] 结果：切换分段时选中块变成放大镜一样的玻璃滑过去（组件对照里的 travel 截图，滑动中约 110ms）。开发版里用量页的分段控件和侧栏胶囊都正常显示
- [x] 验证
  - [x] 单元：`toggle-group.browser.test.tsx` 覆盖角色、单一 Tab 停靠点、方向键循环选择、再点已选项不取消。在旧文件上会失败。React Compiler 覆盖测试 1630/1630 通过
  - [x] 实机：用量页的 Cost / Tokens / Limits 分段录了一段：选中块像放大镜一样滑过去（约 330ms），到位后鼓起再回落，没有跳变（`shots/LG-6/live/usage-segmented.mp4`、`usage-segmented-sheet.png`）。diff 面板、PR 详情用的是同一个组件，没有单独录
  - [x] 性能：滑动结束后 1000ms 内 rAF 0 次（agent 的浏览器测试，没有保留成测试）

## LG-7 开关、复选框、单选、档位滑块 ⏸

- [x] 依赖：LG-1
- [x] 文件：`components/ui/switch.tsx`，`components/ui/checkbox.tsx`，`components/ui/radio-group.tsx`，`components/chat/ComposerModelEffort.tsx`，新增 `liquid-glass-adapters/glassControl.tsx`、`glassSwitch.tsx`、`glassCap.tsx`（复选框和单选共用）、`glassStepper.tsx`、`glassPalette.ts`、`glassControlSizes.ts`、`glassControls.browser.test.tsx`。commit `3e732691b4`，kit 文件没有补丁
- [x] 改动：用 kit 的 `controls/glass/*` 渲染器画外观，交互仍然用 Base UI，公共 props 不变。
  - 画布尺寸取宿主实测大小，调用处自己的尺寸 class 仍然有效。第一帧玻璃画出之前和 `data-glass-disabled` 下保留原来的 CSS 外观，画出后宿主打 `data-glass-drawn`
  - 颜色取 t3code 主题变量（`--primary`、`--input`、`--foreground` 等），不用 kit 的蓝色，用户主题能传进去
  - `cursorLight` 关掉：开着时 50 个开关里鼠标移动 60 次会触发 2,976 次 GPU 绘制，关掉是 0 次
  - 开关可以拖动，拖回原位不触发 `onCheckedChange`
  - 没接 `glassTuning("control")`：kit 控件没有 tint 和 blur 参数，旋钮是固定磨砂。LG-12 要接只需改 `GlassControlScene.draw` 一处
  - 尺寸只在 `glassControlSizes.ts` 一处，`glassControlSize` 指向 `today`、`kitSm`、`kitMd` 三个预设之一
- [x] 📐 S5 开关、复选框、单选、档位滑块的尺寸。用户选 (b) kit sm（D15）。LG-3b 落地：`glassControlSizes.ts` 只留 kit sm，实测开关 50×22、sm 41×18，复选框和单选 18，档位滑块轨道 32（`h-8`）。开关的 CSS 外观改读尺寸类里的 `--thumb-size` 和 `--switch-travel`；DiffPanel 去掉自己的 `--thumb-size`，跟着变大。截图 `shots/LG-3b/controls-*`
  - (a) 现有：开关 30×18（sm 26×16），复选框和单选 16，档位滑块轨道 34
  - (b) kit sm：开关 50×22（sm 41×18），复选框和单选 18，档位滑块 28
  - (c) kit md：开关 64×28（sm 50×22），复选框和单选 22，档位滑块 32
  - kit 没有档位滑块的尺寸，(b)、(c) 的滑块高度借用分段控件的 28 和 32。选 (b) 或 (c) 时，DiffPanel 里那个自定了 `--thumb-size` 的开关会跟着变大
- [x] 结果：开关的旋钮移动时鼓成透明玻璃，勾选标记在透明盖子下画出来，档位滑块拖动时展开成镜头（组件对照里的 held 截图）。开发版设置页 8 个开关都画出了玻璃
- [x] 验证
  - [x] 单元：7 个 Base UI 控件的现有测试通过。新增 `glassControls.browser.test.tsx` 两个用例（拖动和点按、表单值；`data-glass-disabled` 下没有 canvas），分别破坏对应代码后都会失败
  - [x] 实机：外观页的 Render math 开关来回切 10 次（4 次真实点击加 6 次 450ms 间隔的快速切换），最后回到原状态。逐帧图里每次旋钮都鼓起后回位，没有卡住的帧（`shots/LG-6/live/switch-10x.mp4`、`switch-10x-sheet.png`）
    - 2026-12-12 补录：单选（外观 → 侧栏线程行 → Row height 来回切，`shots/review/04-radio-drag.mp4`），复选框（共享与访问 → Create link 里勾掉再勾上，`05-checkbox.mp4`），档位滑块（新线程选 Claude Sonnet 5.5，Reasoning 点 Max、Low、XHigh 再回 High，按住时展开成镜头，`06-effort-slider.mp4`）
  - [x] 性能：开发版设置页（8 个开关）静止 2 秒 rAF 0 次。打开设置页的最长 LoAF，玻璃开 60、56ms，关 70、61ms，看不出差别（runtime 已预热）。第一次画时要编译着色器，agent 在无头软件 GL 下测到单帧 127ms，真 GPU 上没单独测。50 个开关的探针：每个开关 3 个 canvas、约 260 KB 画布内存，全部画完 217ms（CSS 版 75ms）。GC 后 heap 的对比等 `report:client` 跑

## LG-8 对话框 ⏸

- [x] 依赖：LG-1、LG-3
- [x] 文件：`components/ui/dialog.tsx`，`components/ui/dialog-styles.ts`，`components/ui/alert-dialog.tsx`，`components/ui/sheet.tsx`，`components/ui/command.tsx`，`components/AppRouteModal.tsx`，`ui/button.tsx`，`ui/sidebar.tsx`（移动端 sheet 去掉 `bg-sidebar surface-grain`），`index.css` 的 `:root` 尺寸变量，新增 `liquid-glass-adapters/GlassDialogSurface.tsx`，`GlassPane.tsx` 导出 `InsideGlassPane`。commit `0850202068`，kit 没有补丁
- [x] 改动：Base UI 的 popup 以 kit 的 `GlassCard` 渲染，参数取 `SURFACE_CARD`（和弹层同一套玻璃）。四个 backdrop 加 `data-glass-skip`，玻璃拍到的是没变暗的页面。`DIALOG_RISE_CLASS` 是唯一一份升起动画。警告框按 Apple 布局做成等宽胶囊并排，放不下时换行，主操作在上。路由弹窗改成先关闭挂载再打开，所以设置弹窗现在也会升起（以前不会）。删掉了没人用的 `AlertDialogFooter` 的 `variant`
- [x] 📐 S6 对话框宽度和圆角，警告框按钮的高度和间距，命令面板的宽度和行高。用户选 b（D17）。实机：命令面板宽 640、圆角 34、行 36；删除确认宽 352、圆角 34，两个按钮各 40×156 并排，标题一行放得下（`shots/S-final/s6-{palette,alert}.png`）。自带宽度的对话框（Add theme 是 768）只换圆角
- [ ] 结果：命令面板、设置弹窗、确认框都用同一种升起动画。
  - [ ] 遗留：线程弹出窗口里的对话框，kit 拍的是主窗口的 `document.body`。LG-3c 修了快照、`glass-layer.tsx`、`glass-lens.tsx`；对话框和弹层用的 `glass-popup.tsx` 交给 LG-4b。Electron 里的真实弹出窗口还没实测
  - [ ] 遗留：`ThemeImportDialog` 和附件预览的 popup 自带 `overflow-hidden`，会裁掉玻璃的投影，放到 LG-10
- [ ] 验证
  - [x] 单元：5 个对话框、命令面板、路由弹窗测试文件 10 个用例通过；新增开着真玻璃的用例（Tab 不出对话框、嵌套警告框、Esc 先关最上层、焦点回到触发按钮）。rebase 到 LG-4/LG-9 之后 17 个文件 52 个用例通过，typecheck 通过
  - [x] 实机：命令面板和设置弹窗已看过，玻璃正常。命令面板页脚的键帽是 LG-9 的问题（见 LG-9）
    - 2026-12-12 录屏（`shots/review/03-dialogs.mp4`）：命令面板点外面关、Esc 关，删除确认点 Cancel 关，设置弹窗打开；设置弹窗的关闭和嵌套对话框在 `04`、`05` 里
    - 删除确认（右键线程 → Delete）：胶囊按钮并排，取消是深色玻璃，确认是红色玻璃；Esc 关闭后线程还在（`shots/LG-8/live/delete-confirm-dark.png`）。标题右侧能隐约看到背后"Send a message to start the conversation"的字，是 kit 默认色调透出来的，按 D16 留给 LG-12
    - 嵌套对话框（设置 → 外观 → Add theme）：叠在设置弹窗上，按一次 Esc 只关里层（`shots/LG-8/live/nested-add-theme-dark.png`）。它没有投影，就是上面 `overflow-hidden` 那条遗留
  - [ ] 性能：开发版打开命令面板最长 LoAF 63ms（阻塞 9ms），打开设置弹窗 74ms（阻塞 24ms），LG-7 时设置页是 60、56ms。agent 在无头 Chrome（M5 Pro）测到玻璃比关多 5 到 12ms 主线程时间。INP 对比等 `report:client`

## LG-9 toast、tooltip、alert、徽章、输入框

- [x] 依赖：LG-1、LG-3
- [x] 文件：`components/ui/toast.tsx`，`components/ui/tooltip.tsx`，`components/ui/alert.tsx`，`components/ui/badge.tsx`，`components/ui/kbd.tsx`，`components/ui/input.tsx`，`components/ui/input-group.tsx`，`components/ui/textarea.tsx`，`components/ui/number-field.tsx`，`index.css`（`alert-glass` 改读 `--alert-tint`，新增 `field-glass`），`buttonGlass.tsx` 加 `layer` 选项并识别 `:has(:focus-visible)`，新增 `liquid-glass-adapters/glassStill.tsx`、`glassField.ts`、`glassPopupLook.ts`、`glassToast.tsx`、`glassFeedbackSizes.ts`、`glassFeedback.browser.test.tsx`。commit `d388e9917a`，kit 没有补丁
- [x] 改动
  - toast 保留 Base UI 的堆叠逻辑，外观是 kit 的 popup 玻璃，每个 toast 随挂载带一层 clear 玻璃。升起是从 80% 弹簧放大加淡入，离开放大到 103% 加内容模糊。角落关闭按钮改成悬停或聚焦时才显示，触屏始终显示
  - tooltip 用 GlassCard 材质，通过 `Popup` 的 `render` 接入，全局仍是一个共享 tooltip，没有进入动画
  - alert 改用 clear 玻璃，色调由变体色经 `--glass-tint` 提供（tinted 在半透明面板上会画出一块不透明的底色）
  - 徽章和键帽是静止的 tinted 玻璃，`swell={false}`，`label` 变体底色太透明保持 CSS 外观
  - 输入框静止时是 CSS 外观，第一次悬停或聚焦才挂 clear 玻璃，参数用 GlassInput 的。没有做水滴清除按钮，这几个组件里没有清除按钮，唯一一处在设置侧栏，属于 LG-10
- [x] Q4：去掉整页倾斜，只保留升起。真 GPU 上倾斜加玻璃 12 轮里有 1 次 77ms 长任务，软件 GL 上 6 次里 1 次 57ms，而且倾斜让每个 toast 晚出现约 230ms
- [x] 📐 S7 toast 宽高、tooltip 内边距和字号、输入框各档高度、徽章和键帽尺寸。用户选 B（D17）。实机：toast 圆角 22、宽 360；Add theme 的搜索框是胶囊形、36 高；键帽圆角 6。设置侧栏的搜索框是自己画的（圆角 6），属于 LG-10
- [x] 结果：提示类元素和 kit 外观一致。
  - [x] 实机发现的问题，LG-9b 已修（commit `ce2c1b41df`）：深色主题下命令面板页脚的键帽画成白色键帽，字看不清（`shots/LG-9/live/palette-kbd-crop.png`）
    - 原因：tinted 材质把宿主的半透明底色叠在最近一个有底色的祖先上，而且丢掉祖先颜色的透明度（`glass-layer.tsx:789-830`、`engine.ts:904-910`）。命令面板页脚是 2.5% 的白，键帽的 7% 就被叠成整块白。近白文字来自 `command.tsx` 页脚自己的 `text-foreground`，不是 kit
    - 修法：所有半透明底色改成用变体色按 `color-mix` 叠在 `var(--background)` 上的不透明色，kit 就能照画。`glassStill.tsx` 关掉内阴影、顶部反光、焦散和 fresnel，底色等于令牌色。警告框从 clear 玻璃改成同样的 tinted（clear 要 97% 以上色调才够对比度），所以警告框不再透出背景。没有 kit 补丁
    - 顺带修了三处本来就不够 4.5 的对比度：键帽文字（浅色 4.0 到 6.2）、error 和 warning 警告框描述去掉 `/80`、destructive 徽章底色加深 20%（白字 3.5 到 5.2）
    - 对比度：两个主题 × 无背景和两张网格壁纸 × 对话框和面板页脚，所有文字都 ≥ 4.56（`shots/LG-9b/contrast-table.md`）。剩下两个低于 4.5 的是浅色主题 success 和 warning 警告框的图标，图标令牌本来就是这个值
    - 实机复查：命令面板页脚的键帽是深色底白字（`shots/LG-9/live/palette-kbd-after-crop.png`）
    - 新增 `glassFeedback.browser.test.tsx` 用例：断言每个徽章、键帽、警告框的底色不透明，修之前失败
- [x] 验证
  - [x] 单元：`toast.browser.test.tsx`、`tooltip.browser.test.tsx`、`glassFeedback.browser.test.tsx` 通过。rebase 到 LG-4 之后 14 个文件 35 个用例通过，typecheck 通过
  - [x] 实机：tooltip 正常，划过 7 个按钮。toast：success、error、info 三个叠放和悬停展开都看过（`shots/LG-9/live/toast-{stack,expanded}-dark.png`、`toast-expanded-crop.png`），深色玻璃，背后右侧面板的字模糊透出，前景字清楚
  - [x] 性能：开发版划过 7 个按钮的 tooltip，没有超过 50ms 的长帧；移开指针 5 秒后 rAF 0 次，tooltip 已卸载。agent 实测（无头 Chromium，真 GPU）：50 个徽章或键帽挂 50 层、只画可见的 19 层，静止 rAF 0；输入框全部静止挂载会有一次 62ms 长任务，所以按需挂载

## LG-10 业务层表面

- [ ] 依赖：LG-3 到 LG-9
- [ ] 文件（来自 2026-12-12 盘点，行号以当天为准）
  - Composer：`components/chat/ComposerSurface.tsx`，`components/chat/ComposerBanner.tsx`，`components/chat/ChatComposer.tsx`，`components/guest/GuestPage.tsx:688`，发送按钮换成 GlassActionButton
  - 悬浮控件：`components/chat/TimelineOverlays.tsx:43`，`components/chat/GlobalVoiceInputIndicator.tsx:29`，`components/preview/ThreadPreviewMiniPlayer.tsx:527`，`components/preview/ZoomIndicator.tsx:41`，`components/device/DeviceControlsRail.tsx:67`，`components/device/DeviceAndroidFoldControls.tsx:80`，`browser/BrowserDeviceToolbar.tsx:177`，`components/ThreadTerminalDrawer.tsx:1977`
  - 悬浮卡片：`components/chat/ThreadDetailsCard.tsx:157`，`components/chat/TimelineMinimap.tsx:269`，`components/settings/ThemeEditorPanel.tsx:1206`，`components/usage/UsageProviderChart.tsx:253`
  - 手写弹层，统一到 kit 材质：`components/chat/AssistantSelectionToolbar.tsx:229`，`components/chat/ThreadContextDragGhost.tsx:12`，`components/chat/ImageAnnotationOverlay.tsx:578`、`:612`，`components/settings/EnvironmentsMap.tsx:1073`、`:2288`，`components/files/office/Spreadsheet.tsx:866`，`components/QuitHoldOverlay.tsx:67`
  - 用同色描边假装镂空的圆环，底色透明后要改成 mask：`components/chat/ProviderModelPicker.tsx:638`、`:644`，`components/sidebar/SidebarProjectScopeMenu.tsx:259`，`components/sidebar/DesktopUpdateStatusIcon.tsx:49`
  - 设置框架：`components/settings/SettingsSidebarNav.tsx:317`，`routes/_chat.settings.tsx:163`
  - 侧栏小部件：`components/sidebar/SidebarThreadRow.tsx:1176` 到 `1195` 的行状态，`components/sidebar/SidebarProviderUpdatePill.tsx:152`，`components/sidebar/SidebarUpdateCapsule.tsx:129`
  - `my-frontend.css` 里 `[data-chat-header]` 的按钮规则改成玻璃胶囊
- [ ] 📐 S8 Composer 的圆角和内边距、发送按钮尺寸、悬浮胶囊高度、侧栏行高
- [ ] CSS 画的表面换连续圆角（D18 留下的）：`dropdown-glass` 的 toast、tooltip、选择框、悬停卡片，菜单高亮行，网页版的右键菜单。用 CSS `corner-shape: superellipse(1.705)`，`border-radius` 放大到 1.528665 倍才和玻璃一样大。只有 Chromium 支持，Safari 退回圆弧。胶囊和正圆（`rounded-full`）不能加，否则会变方
- [ ] 结果：没有遗留的旧外观。用 `rg "bg-popover|backdrop-blur|shadow-lg" apps/web/src/components` 复查，剩下的每一处都写明是属于内容层还是有意保留。
- [ ] 验证
  - [ ] 单元：`vp run check:changed`
  - [ ] 实机：按 AGENTS.md "Hit every surface" 走一遍：聊天、设置、命令面板、快捷键页、右侧面板的每个标签、浏览器、设备、PR 页、Workflows 页、Guest 页、欢迎页
  - [ ] 性能：滚动探针和静止探针都不比 LG-3 差

## LG-11 收尾

- [ ] 依赖：LG-10
- [ ] `vp run report:client ab main liquid-glass`，跑 2 轮以上，用 LG-0 的 floors，结果写在这里
- [ ] `vp run i18n:check`
- [ ] README（fork 的）补一段背景设置说明
- [ ] `scripts/custom-frontend.sh build`，在桌面端实际装上用一天
- [ ] 删除本文件，然后合并回 `main`

## LG-12 透明度和模糊设置（以后要时再做）

用户说以后可能要。等 LG-3 的可读性检查和日常使用给出理由再开工，现在不排期。

**2026-12-12 发现：透明度已经有现成设置。** 外观设置里的 "Glass opacity"（`glassOpacity`，默认 80%，服务器同步的统一设置，见 `appInit.tsx:103` 和 `packages/contracts/src/settings.ts`）控制 `--glass-opacity`，到 100% 时把 `--glass-blur` 设成 0。LG-12 不新建"透明度"设置，而是让 kit 的 tint 跟着这个现有值走，只新增"模糊程度"一项。这样也不会多出一个和它打架的滑块。

- [ ] 依赖：LG-1（统一来源，D10）、LG-2（复用外观设置里的"背景"一节）
- [ ] 文件：`wallpaper/**` 或同目录的新文件，`components/settings/AppearanceSettingsPanel.tsx`，`i18n/translations/*.json`
- [ ] 数据结构：
  ```ts
  // 透明度：读现有的 settings.glassOpacity（50 到 100），默认 80 对应 kit 默认 tint
  type GlassBlurTuning = { blur: number | null }; // null 表示用 kit 默认值；存 localStorage，和背景设置放在一起
  ```
  - 开工前先定一件事：`glassOpacity` 和新的模糊值是绝对值，还是相对每种玻璃默认值的倍数。不同玻璃的默认值不同，面板是 0.85 和 3px，弹层是 60% 和 10.25px，用绝对值会把它们拉成一样。倾向用倍数：`glassOpacity` 80 等于 kit 默认，100 等于不透明
- [ ] 改动：现有的 "Glass opacity" 滑块接到 kit 的 tint 上；背景设置下面加"模糊程度"滑块。拖动时所有玻璃实时跟着变，另加一个"恢复默认"
- [ ] 验证
  - [ ] 实机：两个滑块各拉到两端和中间，截面板、菜单、对话框；`data-glass-off` 下 CSS 外观也跟着变
  - [ ] 性能：拖动滑块时只有 kit 引擎在重画，React 不重渲染（`--renders`）；松手 1 秒内 rAF 归零

## 不改的范围

服务器、`packages/contracts`、移动端（`apps/mobile`、`apps/mobile-nitro`）、provider、MCP 工具。背景设置只存在本机，不能通过 `t3_theme_set` 之类的 MCP 工具设置（见 memory: custom-frontend-only）。
