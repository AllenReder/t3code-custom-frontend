# Liquid Glass 重设计（分支 `liquid-glass`）

把 `apps/web` 的全部组件外观和动效换成 [Liquid Glass UI](https://liquidglass.onemorethink.dev/docs)（MIT，bilalgursen/liquid-glass）的玻璃材质与动效，并新增"根背景"设置（无、纯色、自定义壁纸）。服务器、contracts、移动端都不动。

这份文件跟着分支实时维护。每完成一项就勾上，并在后面写上证据：commit、截图路径或测得的数字。新的决定写进"决策记录"，不改旧条目。AGENTS.md 规定不提交计划文件，这里是用户明确要求的例外，所以合并回 `main` 之前要删掉它（LG-11）。

## 决策记录

- **D1 视觉和动效全部来自 kit。** 用户 2026-12-12 决定。kit 没有对应组件的地方，用 kit 的材质构件（GlassLayer、GlassCard 的玻璃参数）拼出来，不另写一套 CSS 玻璃。
- **D2 交互层继续用 Base UI，不引入 `@ui-sdk`。** kit 的成品组件（GlassButton、GlassMenu、GlassDialog、GlassToast、Switch 等）依赖 `@ui-sdk/react@0.1.0-beta.13`；底层构件不依赖它。
  - 证据（2026-12-12 原型，Vite + React 19.3 + `@base-ui/react@1.9.0` + kit，headless Chromium WebGL2）：
    - Base UI Menu 挂 `GlassPopupAnchor` 和 `GlassPopupSurface` 后，打开画面和 kit 自带的 GlassMenu 一致。
    - 点外部关闭时，kit 版弹层多留 350 到 600ms 让玻璃收回；Base UI 版 40ms 内就卸载了，动画被截断。原因是 Base UI 只等弹层元素自己的动画（`getFiniteAnimations(resolvedElement)`，不查子树），kit 的收回动画挂在子元素 `data-glass-hold` 上。
    - 加下面的适配后，Base UI 版同样多留 350 到 600ms，中途截图和 kit 版一致。
    - Base UI ToggleGroup 的选项加 `role="radio"` 后，GlassLens 出现 `data-glass-moving` 和 `data-glass-traveling`，镜头能滑动。
  - 原型目录是临时的：`/private/tmp/claude-501/-Users-allen-code-t3code-custom-frontend/96eb6eea-f112-4a75-9734-de823415cdc6/scratchpad/spike`。
- **D3 内容层保持不透明，玻璃只用于浮在内容上的导航和控件层。** kit 文档的说法是长文本和表单放在普通卡片上。时间线消息、代码块、diff、终端、文件预览、设置正文都属于内容层。
- **D4 根背景是本机设置。** 设置值存 localStorage，图片存 IndexedDB。服务器设置 schema 不改（见 memory: custom-frontend-only）。
- **D5 kit 源码原样复制到 `apps/web/src/components/liquid-glass/`。** 只复制不依赖 `@ui-sdk` 的文件。t3code 自己的改动全部放在适配层，方便以后对照 kit 上游更新。
- **D6 GlassBadge 的文字流动效果不用。** 它是持续重绘的动画，违反 AGENTS.md "No continuously repainting animations"。徽章用 kit 的玻璃水滴外观加静止居中文字，也就是 kit 在 reduced motion 下的样子。
- **D7 `prefers-reduced-transparency` 关掉 WebGL。** kit 没处理这个媒体查询，由适配层给根节点加开关，退回不透明。`prefers-reduced-motion` kit 已处理，弹簧直接停在终点。

## 待定问题（由对应阶段的测量回答）

- [ ] Q1 每个 button 都挂 GlassLayer 会不会超预算？busiest 页面上可能有几百个按钮。由 LG-5 的性能门回答。超了的话，ghost 和 icon 按钮用 kit 首帧前的 CSS 外观，不挂 WebGL。
- [ ] Q2 Composer、标题栏这类悬浮在时间线上的玻璃，用 `clear` 还是 `tinted`？`clear` 在内部容器滚动时约每 120ms 重拍一次背后的 DOM（`glass-layer.tsx` 1072 到 1080 行）。由 LG-3 的滚动探针回答。
- [ ] Q3 GlassPopup 的触发方式是松手才展开（按住时按钮先被拉动），Base UI Menu 是按下就打开，并支持按住拖到菜单项上松手选择。两者冲突时取哪个？LG-4 实测后决定，属于交互变化，需要用户看过。
- [ ] Q4 GlassToast 每次出现会让整页"向它倾斜"，需要拍整页快照。t3code 的 toast 很频繁（227 个文件引用）。由 LG-9 的性能门回答，超了就只保留升起动画。
- [ ] Q5 右键菜单（`contextMenuFallback.ts`）没有锚点按钮，GlassPopup 的 grow 和 morph 都需要锚点。LG-4 决定是从指针位置生长，还是只用玻璃面板淡入。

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
| GlassCard 材质                                            | tooltip、ThreadDetailsCard、TimelineMinimap、各种悬浮小卡片、侧栏面板                            | LG-3、LG-9、LG-10 |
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
LG-0 基线测量 + 引入 kit 构件（无可见变化）
 ├─ LG-1 适配层（Base UI 接 kit，reduced transparency）
 │   ├─ LG-4 弹层            ⏸ 交互变化，需用户审
 │   ├─ LG-5 按钮            ⏸
 │   ├─ LG-6 分段控件         ⏸
 │   ├─ LG-7 开关、复选、滑块  ⏸
 │   ├─ LG-8 对话框          ⏸
 │   └─ LG-9 toast、tooltip、输入框、徽章
 ├─ LG-2 根背景设置（只依赖 LG-0，可以和 LG-1 并行）
 └─ LG-3 布局和材质令牌（依赖 LG-1、LG-2）
LG-10 业务层表面（依赖 LG-3 到 LG-9）
LG-11 收尾（全量性能对比、i18n 检查、删除本文件）
```

LG-4 到 LG-9 只改 `components/ui/` 下各自的文件，互不重叠，可以并行。LG-3 和 LG-10 都会改 `index.css` 和 `my-frontend.css`，必须串行。

下面各阶段里的文件路径都相对 `apps/web/src/`。

每个阶段的"验证"都要三项全勾才算完成：单元或类型检查、实机（`test-t3-app`，Replay (dev) provider，隔离的开发数据）、性能。带 ⏸ 的阶段改变了交互，合并前要用户看过录屏。

---

## LG-0 基线测量和引入 kit 构件

- [ ] 依赖：无
- [ ] 文件：`components/liquid-glass/**`（新增，原样复制），lint 和 format 的忽略配置，本文件
- [ ] 改动：复制 kit 中不依赖 `@ui-sdk` 的文件，包括 `engine.ts`、`glass-layer.tsx`、`glass-popup.tsx`、`glass-lens.tsx`、`glass-card.tsx`、`dom-snapshot.ts`、`glass-gather.ts`、`glass-badge.tsx`、`glass-action-button.tsx`、`controls/glass/*`、`controls/Icon.tsx`、`controls/shared.ts`。如果 `vp run typecheck` 不通过，最小补丁逐条记在本节下面。
- [ ] 结果：应用外观不变，kit 能在 web 包里编译。
- [ ] 验证
  - [ ] 单元：`vp run typecheck` 通过，`vp run check:changed` 通过（kit 目录不参与 lint 和 format）
  - [ ] 实机：应用照常启动，聊天页和设置页无报错
  - [ ] 性能：在 `main` 上测基线并记下数字，之后所有阶段都和它比
    - [ ] `vp run report:client run`，跑 2 轮以上，记录切换 p75、冷启动和缓存加载的 JS KiB、GC 后 heap、流式输出时 renderer CPU
    - [ ] `vp run report:client noise` 测 A/A 噪声下限，写成 floors 文件
    - [ ] 自写滚动探针：长线程里滚动时间线 3 秒，记录掉帧数（超过 16.7ms 的帧）和长任务总时长
    - [ ] 自写静止探针：页面静止 5 秒，记录 rAF 回调次数和 renderer CPU
  - [ ] 本阶段的失败条件：kit 没有被任何组件引用时，初始加载 JS 增加超过 5 KiB（说明没被 tree-shake 掉）

## LG-1 适配层

- [ ] 依赖：LG-0
- [ ] 文件：`components/liquid-glass-adapters/**`（新增），`index.css`（只加根开关规则）
- [ ] 改动：写好让 Base UI 接上 kit 的适配，后面的阶段都用它。
  - 弹层收回等待：给弹层本身挂一个有限长的占位动画，kit 的 `data-glass-hold` 子元素动画结束时一起 finish。原型里验证过的写法：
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
    ```ts
    // Base UI waits only for the popup's own animations; the kit's exit runs on a child.
    el.addEventListener("animationend", done);
    el.addEventListener("animationcancel", done);
    // done: if e.target matches [data-glass-hold], finish el's lg-hold animation
    ```
  - 根开关：`prefers-reduced-transparency`、WebGL2 不可用、用户关闭时，根节点加 `data-glass-off`，kit 退回它自己的 CSS 外观
  - 主题：kit 从 CSS 读颜色。确认 `data-theme-id` 用户主题、对比度设置（`--appearance-contrast-*`）、`my-frontend.css` 的 graphite 配色都能传到玻璃上
- [ ] 结果：一个测试页（不进产品路由）里，Base UI Menu 和 ToggleGroup 的玻璃效果和 kit 自带版本一致。
- [ ] 验证
  - [ ] 单元：浏览器测试断言关闭时弹层在玻璃收回前不卸载，以及 `data-glass-off` 下没有 canvas。按 `docs/internals/15_testing.md` 的保留标准决定是否提交
  - [ ] 实机：打开和关闭各 5 次，逐帧截图和原型对比
  - [ ] 性能：静止探针的 rAF 次数等于基线。多出任何一次持续的 rAF 就算失败

## LG-2 根背景设置

- [ ] 依赖：LG-0（不依赖 LG-1）
- [ ] 文件：`wallpaper/**`（新增），`components/settings/AppearanceSettingsPanel.tsx`，`appInit.tsx`，`i18n/translations/*.json`（11 个语言），`index.css`
- [ ] 数据结构（先定这个再写逻辑）：
  ```ts
  type Wallpaper =
    | { _tag: "None" } // 现状：主题自带背景图，否则 --background
    | { _tag: "Color"; color: string } // hex
    | { _tag: "Image"; imageId: string; fit: "cover" | "contain" | "tile"; dim: number }; // dim 0 到 0.8
  ```
  - 设置值：localStorage `t3code:wallpaper`，用 `hooks/useLocalStorage.ts` 加 Schema 校验
  - 图片：IndexedDB 存 Blob，键是 `imageId`。导入时缩到长边 2560px 以内，因为 `dom-snapshot` 每次重拍都要把这张图画进 Canvas2D
  - 优先级：用户壁纸 > 主题自带的 `--theme-background-image`（`themeBackground.ts`）> `--background`
  - 绘制：根部一个 `fixed inset-0` 的 `[data-app-wallpaper]` 元素，放在所有内容后面。它必须是真实的 DOM 元素，`dom-snapshot` 才画得到
- [ ] 改动：外观设置里新增"背景"一节，可选无、纯色、图片。图片可以上传、替换、移除，可以调填充方式和暗化程度。
- [ ] 结果：选纯色或图片后，侧栏和窗口边缘露出背景；选"无"回到现状。刷新、重启桌面端后设置还在。
- [ ] 验证
  - [ ] 单元：Schema 解码坏数据时回到 `None`；IndexedDB 里缺图时回到 `None`，并清掉失效的 `imageId`
  - [ ] 实机：依次切换 无、纯色、图片、移除图片、无，每步截图；浅色和深色各一遍；用带背景图的已发布主题确认优先级
  - [ ] 性能：切换背景不触发 React 整树重渲染（`report:client --renders` 对比）；缓存加载 JS 增加不超过 15 KiB
  - [ ] i18n：新文案手动加进 11 个语言文件，不跑 `vp run i18n:generate`（见 memory: nightly-rebase-catalog-conflicts），跑 `vp run i18n:check`

## LG-3 布局和材质令牌

- [ ] 依赖：LG-1、LG-2
- [ ] 文件：`index.css`，`my-frontend.css`，`components/ui/sidebar.tsx`，`components/AppSidebarLayout.tsx`，`components/ChatView.tsx`（只改标题栏和工作区容器的底色）
- [ ] 改动：先减后加。
  - 先减：去掉标题栏（`ChatView.tsx:3975`）、工作区（`:3949`）和侧栏容器的不透明底色；内容区改成内缩的圆角卡片，露出背景
  - 再加：`surface-glass`、`dropdown-glass`、`dialog-glass`、`alert-glass`、`dialog-backdrop` 这几个工具类改成 kit 的玻璃参数（GlassCard 和 GlassPopup 的 tint、frost、rim）。它们是 kit 首帧之前和 `data-glass-off` 下的外观，所以必须和 kit 的 CSS 外观一致
  - 侧栏改成悬浮玻璃面板，用 GlassCard 的 `tinted` 材质；行的悬停和选中改成玻璃高光
- [ ] 结果：所有弹层和面板在 WebGL 接管之前就已经是 kit 的样子；有背景时，侧栏透出背景。
- [ ] 验证
  - [ ] 单元：`vp run typecheck`
  - [ ] 实机：聊天、设置、diff、文件、终端、浏览器面板各截一张，浅色和深色各一遍，再加一张 `data-glass-off`
  - [ ] 性能
    - [ ] 滚动探针，用来回答 Q2：composer 用 `clear` 时，掉帧比基线多 5% 以上或单个长任务超过 50ms，就改用 `tinted`。两种材质的数字都写在这里
    - [ ] `report:client ab main liquid-glass`：切换 p75 不能超过 noise 下限

## LG-4 弹层 ⏸

- [ ] 依赖：LG-1、LG-3
- [ ] 文件：`components/ui/menu.tsx`，`components/ui/select.tsx`，`components/ui/combobox.tsx`，`components/ui/autocomplete.tsx`，`components/ui/popover.tsx`，`components/ui/preview-card.tsx`，`contextMenuFallback.ts`
- [ ] 改动：菜单用 grow，选择框和组合框用 stretch，popover 和 preview-card 用 morph。菜单项的高亮改成 kit 的选择光。先回答 Q3 和 Q5。
- [ ] 结果：菜单从按钮里长出来，选择框和按钮之间有一段会拉断的颈部，关闭时原路收回。
- [ ] 验证
  - [ ] 单元：现有 `combobox.test.tsx` 通过；键盘打开、方向键、Esc、typeahead 行为不变
  - [ ] 实机：标题栏菜单、模型选择、分支选择、项目菜单、右键菜单各录一段
  - [ ] 性能：打开菜单的 INP 不超过基线 + 16ms；静止 5 秒后 rAF 归零

## LG-5 按钮 ⏸

- [ ] 依赖：LG-1
- [ ] 文件：`components/ui/button.tsx`，`components/ui/toggle.tsx`，`components/ui/group.tsx`
- [ ] 改动：按钮变体对应到 kit 材质。default 用 `tinted` 加 primary 色，outline 和 glass 用 `clear`，ghost 平时透明、悬停和按下时出现玻璃。有拖拽的地方（侧栏线程行）关掉 `pull`。
- [ ] 结果：按钮悬停时鼓起，按下时变大，点下后有光。
- [ ] 验证
  - [ ] 单元：`vp run typecheck`；`button` 的 339 个使用处不改调用方式
  - [ ] 实机：侧栏、标题栏、设置页的按钮各录一段，再试一次侧栏拖拽
  - [ ] 性能，用来回答 Q1：数出最忙页面上存活的 GlassLayer 个数。挂载开销让切换 p75 超过 noise 下限、GC 后 heap 增加超过 10%，或滚动掉帧比基线多 5% 以上，就让 ghost 和 icon 按钮不挂 WebGL

## LG-6 分段控件和滑块 ⏸

- [ ] 依赖：LG-1
- [ ] 文件：`components/ui/toggle-group.tsx`，`components/GlideThumb.tsx`，`components/chat/ModelPickerSidebar.tsx`，`components/chat/ModelPickerContent.tsx`，`components/RightPanelTabs.tsx`
- [ ] 改动：`toggle-group` 的 segmented 变体改成单选 radio 语义（`role="radio"` 加 `aria-checked`），挂 GlassLens。右侧面板标签如果是 `role="tab"` 也挂上。侧栏线程列表不是单选组，GlideThumb 保留弹簧逻辑，只把滑块本身换成 kit 的玻璃胶囊。
- [ ] 结果：切换分段时选中块变成放大镜一样的玻璃滑过去。
- [ ] 验证
  - [ ] 单元：键盘左右切换和屏幕阅读器的角色正确
  - [ ] 实机：diff 面板、用量页、PR 详情、模型选择器各录一段
  - [ ] 性能：滑动结束 1 秒内 rAF 归零

## LG-7 开关、复选框、单选、档位滑块 ⏸

- [ ] 依赖：LG-1
- [ ] 文件：`components/ui/switch.tsx`，`components/ui/checkbox.tsx`，`components/ui/radio-group.tsx`，`components/chat/ComposerModelEffort.tsx`
- [ ] 改动：用 kit 的 `controls/glass/*` 渲染器画外观，交互仍然用 Base UI。kit 的 `controls/Switch.tsx` 等文件依赖 `@ui-sdk`，只能参考，不能复制。
- [ ] 结果：开关的旋钮移动时鼓成透明玻璃，勾选标记在透明盖子下画出来，档位滑块拖动时展开成镜头。
- [ ] 验证
  - [ ] 单元：表单值、`disabled`、键盘操作不变
  - [ ] 实机：设置页任选一屏，开关来回切 10 次并录屏
  - [ ] 性能：设置页一屏有几十个开关，静止时 rAF 归零，GC 后 heap 增加不超过 5%

## LG-8 对话框 ⏸

- [ ] 依赖：LG-1、LG-3
- [ ] 文件：`components/ui/dialog.tsx`，`components/ui/dialog-styles.ts`，`components/ui/alert-dialog.tsx`，`components/ui/sheet.tsx`，`components/ui/command.tsx`，`components/AppRouteModal.tsx`
- [ ] 改动：玻璃面板从页面上升起，背景变暗。alert-dialog 按 Apple 警告框布局：胶囊按钮，面板圆角是按钮圆角加上外边距，保持同心。
- [ ] 结果：命令面板、设置弹窗、确认框都用同一种升起动画。
- [ ] 验证
  - [ ] 单元：`dialog.browser.test.tsx` 通过，焦点锁定和 Esc 行为不变
  - [ ] 实机：命令面板、设置、删除确认、嵌套对话框各录一段
  - [ ] 性能：打开命令面板的 INP 不超过基线 + 16ms

## LG-9 toast、tooltip、alert、徽章、输入框

- [ ] 依赖：LG-1、LG-3
- [ ] 文件：`components/ui/toast.tsx`，`components/ui/tooltip.tsx`，`components/ui/shared-tooltip.tsx`，`components/ui/alert.tsx`，`components/ui/badge.tsx`，`components/ui/kbd.tsx`，`components/ui/input.tsx`，`components/ui/input-group.tsx`，`components/ui/textarea.tsx`，`components/ui/number-field.tsx`
- [ ] 改动
  - toast 保留 t3code 自己的堆叠逻辑，外观和升起动画换成 GlassToast 的；整页倾斜效果是否保留，看 Q4
  - tooltip 用 GlassCard 材质，不加展开动效，因为出现太频繁
  - alert 用带色调的玻璃，徽章和键帽用静止的 GlassBadge（见 D6）
  - 输入框用 GlassInput 的外观，清除按钮做成水滴
- [ ] 结果：提示类元素和 kit 外观一致。
- [ ] 验证
  - [ ] 单元：`toast.browser.test.tsx`、`tooltip.browser.test.tsx` 通过
  - [ ] 实机：复制成功提示、连续触发 5 个 toast、tooltip 快速划过一排按钮，各录一段
  - [ ] 性能，用来回答 Q4：连续 5 个 toast 时，掉帧比基线多 5% 以上或单个长任务超过 50ms，就去掉整页倾斜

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

## 不改的范围

服务器、`packages/contracts`、移动端（`apps/mobile`、`apps/mobile-nitro`）、provider、MCP 工具。背景设置只存在本机，不能通过 `t3_theme_set` 之类的 MCP 工具设置（见 memory: custom-frontend-only）。
