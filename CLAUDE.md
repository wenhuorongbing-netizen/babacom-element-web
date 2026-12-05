@AGENTS.md

# BabaCom 设计规范

本 fork 的通用规则在 `AGENTS.md`，这里只写 BabaCom 的外观约定，名为 Ember Den。深色是默认主题，以下数值以深色为准。
来源：Jack 于 2026-12-05 确认的设计原型（[画布](https://claude.ai/artifact/QkMwCGtR8Gay5TrTtmpkJ7)，仅 Jack 可见）。

## 怎么用

- 样式值一律写 Compound 令牌（`var(--cpd-color-…)`、`var(--cpd-space-…)`），不写死颜色。
- BabaCom 配色通过自定义主题覆盖 Compound 令牌实现：`custom_themes` 设置项里每个主题的 `compound` 字段，由 `apps/web/src/theme.ts` 的 `generateCustomCompoundCSS` 注入。主题写在 `apps/web/config.babacom.json` 的 `setting_defaults.custom_themes`，再用 `default_theme: "custom-Ember Den"` 和 `use_system_theme: false` 设为默认；旧版 Element 组件的颜色写在同一主题的 `colors` 里。改颜色时，本文件和配置文件一起改。`playwright/e2e/settings/appearance-user-settings-tab/babacom-ember-den.spec.ts` 检查主题确实生效。
- 不覆盖 Compound 组件的内部样式。要改外观，就改令牌。

## 配色

令牌名省略前缀 `--cpd-color-`。

| 用途                                   | 值        | Compound 令牌                                                    |
| -------------------------------------- | --------- | ---------------------------------------------------------------- |
| 底层：社区栏、通话背景                 | `#15110D` | 无，只用于 BabaCom 自有组件                                      |
| 主背景                                 | `#1C1712` | `bg-canvas-default`                                              |
| 侧栏、成员列表                         | `#211A14` | `bg-subtle-secondary`                                            |
| 卡片、输入框容器                       | `#251E18` | `bg-subtle-primary`                                              |
| 选中项、@提及底色                      | `#3A2C20` | 无，只用于 BabaCom 自有组件                                      |
| 边框                                   | `#3D3229` | `border-interactive-secondary`                                   |
| 正文                                   | `#F3EDE4` | `text-primary`                                                   |
| 次要文字                               | `#B8AA99` | `text-secondary`                                                 |
| 弱化文字：时间、Matrix ID              | `#968878` | 无，只用于 BabaCom 自有组件                                      |
| 主色：主按钮、未读数、选中的单选和开关 | `#E8833A` | `bg-action-primary-rest`、`bg-accent-rest`、`text-action-accent` |
| 主色悬停                               | `#F0965A` | `bg-action-primary-hovered`、`bg-accent-hovered`                 |
| 主色按下                               | `#D4722C` | `bg-action-primary-pressed`、`bg-accent-pressed`                 |
| 主色上的文字                           | `#1C1712` | `text-on-solid-primary`                                          |
| 强调：正在说话、焦点框                 | `#4FB3BF` | `border-focused`                                                 |
| 危险文字：闭麦                         | `#F07A6A` | `text-critical-primary`                                          |
| 危险底色：离开通话                     | `#B8432F` | 无，只用于 BabaCom 自有组件，配白字                              |
| 旧版强调色：Element 旧组件的大按钮     | `#B35A1B` | 无，写在主题 `colors.accent-color`，配白字                       |

- 主色只用于主要操作、未读数和选中状态。一屏最多一个主按钮。
- 状态不能只靠颜色区分：正在说话、闭麦、共享屏幕都要配图标或文字。
- 正文对比度至少 4.5:1。新加颜色前先算一下。
- Compound 的危险按钮在 `bg-critical-primary` 上配深色字，`#B8432F` 只有 3.3:1，所以这个令牌保留 Compound 自带的红色。
- Element 旧组件在强调色上固定配白字，主色 `#E8833A` 配白字只有 2.7:1，所以旧版强调色用更深的 `#B35A1B`（4.8:1）。

## 圆角

Compound 没有圆角令牌，只能用下面五档。

| 值      | 用于                   |
| ------- | ---------------------- |
| `4px`   | 标签、按键提示         |
| `8px`   | 按钮、输入框、列表项   |
| `12px`  | 卡片、面板、社区图标   |
| `16px`  | 对话框                 |
| `999px` | 头像、通话控制键、徽章 |

## 间距

只用 4 的倍数，写作 `var(--cpd-space-Nx)`（1x = 4px）。

| 值   | 令牌 | 用于                 |
| ---- | ---- | -------------------- |
| 4px  | `1x` | 图标与文字           |
| 8px  | `2x` | 列表项之间、按钮内   |
| 12px | `3x` | 头像与名字           |
| 16px | `4x` | 消息之间、卡片内边距 |
| 24px | `6x` | 区块之间、页面边距   |
| 32px | `8x` | 设置页边距           |

## 文字

- 字体：Inter + Noto Sans SC，Windows 回退 Microsoft YaHei。
- 字号/行高：28/36（700，大标题）、20/28（600，页标题）、16/24（600，区块标题）、14/20（400，正文）、12/16（400，辅助）。
- 字重只用 400、500、600、700。优先用 Compound 的排版组件，选最接近的一档。

## 组件

- **默认用 Compound**：按钮、输入框、开关、菜单、对话框、提示都用 `@vector-im/compound-web`。
- **BabaCom 自有组件**：只有 Compound 没有的才自己做，目前包括语音参与者卡、通话控制条、语音频道里的在线成员和邀请卡。按 `AGENTS.md` 的 MVVM 结构放进对应的领域目录，参照已有的 `packages/shared-components/src/room/VoiceControlView/`。样式只用本文件的值。通话界面本身在打过补丁的 Element Call 里（`patches/babacom-element-call-v0.26.0.patch`），同样遵守本文件。
- **身份**：凡是涉及身份的地方（消息发送者、成员列表、提及候选、权限设置），名字旁都要显示 Matrix ID。昵称不能代替身份，`playwright/e2e/room/babacom-stable-identity.spec.ts` 会检查这一点。
- **图标**：用线性图标，2px 描边，尺寸 16、20 或 24，不用 emoji。只有图标的按钮必须有无障碍名称。
- **可点区域**：至少 36px，主要操作 44px。
