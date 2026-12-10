@AGENTS.md

# BabaCom 设计规范

本 fork 的通用规则在 `AGENTS.md`，这里只写 BabaCom 的外观约定。用户在 设置 → 外观 里从四个主题中选一个，各主题的颜色、字体、布局和动效都不一样。
来源：Jack 于 2026-12-06 确认的设计原型（[画布](https://claude.ai/artifact/QkMwCGtR8Gay5TrTtmpkJ7)，仅 Jack 可见）。

## 主题

| 主题             | 配置里的名字 | `babacom.id` | 底色 | 消息布局      | 规格                                                           |
| ---------------- | ------------ | ------------ | ---- | ------------- | -------------------------------------------------------------- |
| 炉火 Ember，默认 | `Ember Den`  | `ember`      | 深色 | 现代 `group`  | [docs/babacom-themes/ember.md](docs/babacom-themes/ember.md)   |
| 纸墨 Ink         | `Ink`        | `ink`        | 浅色 | 现代 `group`  | [docs/babacom-themes/ink.md](docs/babacom-themes/ink.md)       |
| 信号 Signal      | `Signal`     | `signal`     | 深色 | IRC `irc`     | [docs/babacom-themes/signal.md](docs/babacom-themes/signal.md) |
| 夜航 Night       | `Night`      | `night`      | 深色 | 气泡 `bubble` | [docs/babacom-themes/night.md](docs/babacom-themes/night.md)   |

改某个主题前先读它的规格。规格写颜色、字体、布局、圆角、密度、动效和对比度；改了值就同时改规格和配置。

## 怎么用

- **颜色和字体**写在 `apps/web/config.babacom.json` 的 `setting_defaults.custom_themes`：`compound` 覆盖 Compound 令牌（由 `apps/web/src/theme.ts` 的 `generateCustomCompoundCSS` 注入），`colors` 给 Element 旧组件，`fonts.general` 设正文字体。默认主题由 `default_theme: "custom-Ember Den"` 和 `use_system_theme: false` 决定。
- **样式值**一律写令牌（`var(--cpd-color-…)`、`var(--cpd-space-…)`）。只有令牌表达不了的布局（列宽、圆角、密度、隐藏头像等）才写主题专属 CSS。
- **主题专属 CSS** 放在 `apps/web/res/css/babacom/_<id>.pcss`，每条规则都挂在 `[data-babacom-theme="<id>"]` 下（`setTheme()` 把当前主题的 `babacom.id` 写到 `<body>` 上）。只改 Element 自己的 `mx_` 类，Compound 组件的内部样式保持原样。
- **通话界面**：Element Web 把当前自定义主题的 Compound 令牌、字体、深浅和 `babacom` 块随主题消息发给通话小部件（`theme.ts` 的 `getWidgetTheme`），打过补丁的 Element Call 照着显示，并把 `babacom.id` 写到它的根元素上。`babacom.callLayout`（`spotlight`/`grid`/`table`/`stage`）决定通话默认打开的布局，用户手动切换后以用户为准；不写就用 Element Call 自己的默认。`table`（每人一行的表格，共享画面在上）和 `stage`（共享画面通栏、大计时器、参与者排成文字列表）是 Element Call 里按描述命名的通用布局，不认主题 id；切换开关里它们顶替“聚焦”一侧，另一侧仍是网格。
- **主题选择器和消息布局**：`config.babacom.json` 顶层的 `custom_themes_only: true` 让设置里只列出这四个主题，按配置顺序，不带 Element 自带主题和高对比度主题；不设它就保持 Element 原样。每个主题的 `babacom` 块里 `layout`（`group`/`irc`/`bubble`）和 `compact` 决定换主题时的消息布局，由 `theme.ts` 的 `getBabacomLayout` 读取，写入逻辑在 `apps/web/src/themeLayout.ts`。设备设置 `babacom.layoutFollowsTheme`（默认开，界面里是「跟随主题」）为开时，换主题才会写 `layout` 和 `useCompactLayout`；手动选现代、IRC 或气泡，或改紧凑开关，会把它关掉。只在换主题时生效，启动时不改。
- **检查**：`apps/web/src/babacom-themes.test.ts` 逐对检查四个主题的对比度，加颜色或改颜色后跑它；`playwright/e2e/settings/appearance-user-settings-tab/babacom-themes.spec.ts` 在真实页面里切换主题并检查令牌、字体和 `data-babacom-theme`。

## 颜色约定

- 正文、次要文字、占位符、危险文字对每种底色至少 4.5:1；边框和焦点框至少 3:1。测试覆盖的就是这些组合。
- 每个主题只有一个强调色，只用于主要操作、未读数、正在说话和焦点。一屏最多一个主按钮。
- 状态不能只靠颜色区分：正在说话、闭麦、共享屏幕都要配图标或文字。
- `bg-critical-primary` 保留 Compound 自带的红色：Compound 在它上面配深色字，主题里较深的红色达不到 4.5:1。
- 旧版 `colors.accent-color` 上 Element 固定配白字，所以它要和白色达到 4.5:1，可能比主题的强调色更深（Ember 用 `#B35A1B`）。

## 字体

- 拉丁字体随应用打包，用 `@fontsource` 包，在 `theme.ts` 里只导入 latin 子集：Inter、Inter Tight、Geist、Geist Mono、IBM Plex Mono。
- 中文用系统字体：Noto Sans SC，Windows 回退 Microsoft YaHei；Ink 的宋体标题回退 Songti SC、SimSun。中文字体不打包（几十 MB），运行时也不从 Google Fonts 加载（国内访问不了）。
- 字重只用 400、500、600、700。优先用 Compound 的排版组件，选最接近的一档。

## 间距

只用 4 的倍数，写作 `var(--cpd-space-Nx)`（1x = 4px）。各主题的行高和间距见规格。

## 组件

- **默认用 Compound**：按钮、输入框、开关、菜单、对话框、提示都用 `@vector-im/compound-web`。
- **BabaCom 自有组件**：只有 Compound 没有的才自己做，目前包括语音参与者卡、通话控制条、语音频道里的在线成员和邀请卡。按 `AGENTS.md` 的 MVVM 结构放进对应的领域目录，参照已有的 `packages/shared-components/src/room/VoiceControlView/`。样式只用令牌，在四个主题下都要能看。通话界面本身在打过补丁的 Element Call 里（`patches/babacom-element-call-v0.26.0.patch`），同样遵守本文件。
- **身份**：凡是涉及身份的地方（消息发送者、成员列表、提及候选、权限设置），名字旁都要显示 Matrix ID。昵称不能代替身份，`playwright/e2e/room/babacom-stable-identity.spec.ts` 会检查这一点。
- **图标**：用线性图标，2px 描边，尺寸 16、20 或 24，不用 emoji。只有图标的按钮必须有无障碍名称。
- **可点区域**：至少 36px，主要操作 44px。
