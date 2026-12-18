# 信号 Signal

A dense, dark HUD theme. Square corners, monospaced metadata, Discord-style messages, and one signal colour (lime) that appears only where something is live or needs action. Artboards: `B-Main` and `B-Voice` on the [design canvas](https://claude.ai/artifact/QkMwCGtR8Gay5TrTtmpkJ7).

Reference (principles only, no look or UI borrowed): _Return of the Obra Dinn_, BAFTA Games Award for Artistic Achievement 2019. What we took from it:

1. **Strict colour discipline.** One ink on one ground, plus a single signal colour. No second accent.
2. **A ledger of identities.** Every person is resolved against a fixed column, so the member list and the participant list are tables keyed by Matrix ID.
3. **One fixed column grid** shared by every row type. Here that grid is `time 44 / name 192 / text`, gap 12.
4. **Hierarchy from contrast and weight, not decoration.** No cards, no shadows, no avatars in the room list, header and member list (message avatars stay).

## Base

- Dark base.
- Fonts: Geist 400/500/600 for UI and messages; Geist Mono 400/500 for times, Matrix IDs, counts, key hints and the call timer; Noto Sans SC for CJK. Body 14/20; timer 20/24 mono.
- `font-feature-settings: 'tnum'` everywhere, so times and counts line up in their columns.

## Palette

| Role                                                       | Hex                                                  | Compound token                                          |
| ---------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------- |
| Timeline / main canvas                                     | `#111417`                                            | `--cpd-color-bg-canvas-default`                         |
| Room list, right panel, pinned bar                         | `#0C0F11`                                            | `--cpd-color-bg-subtle-secondary`                       |
| Raised: call band, speaking row, selected room (`#1A1F23`) | `#181C20`                                            | `--cpd-color-bg-subtle-primary`                         |
| Space bar, user footer                                     | `#08090A`                                            | custom `--sg-bg-void`                                   |
| Text primary                                               | `#E9ECEE`                                            | `--cpd-color-text-primary`                              |
| Text secondary: names, IDs, topic                          | `#A3ACB4`                                            | `--cpd-color-text-secondary`                            |
| Meta: times, labels, section heads                         | `#8A949C`                                            | custom `--sg-text-meta` (passes 4.5:1 on every surface) |
| Signal (action + live)                                     | `#C6F24E` rest / `#D4F76F` hover / `#B0DA3A` pressed | `--cpd-color-bg-action-primary-rest/hovered/pressed`    |
| Text on signal                                             | `#0A0C0E`                                            | `--cpd-color-text-on-solid-primary`                     |
| Control boundary: composer, toolbar buttons                | `#646D74`                                            | `--cpd-color-border-interactive-secondary`              |
| Focus ring (2px, offset 2)                                 | `#C6F24E`                                            | `--cpd-color-border-focused`                            |
| Critical: muted, leave                                     | `#FF8A7D`                                            | `--cpd-color-text-critical-primary`                     |
| Hairlines: header and table-head rules only                | `#1E2428` / `#252B30`                                | custom separator, decorative                            |
| Meter segment off                                          | `#2B3237`                                            | custom, decorative                                      |

Lime is used only for: the unread count, the current-room glyph, active-voice glyphs, the speaking meters and "正在说话", the 加入语音 button, the space-bar marker, and focus. Nothing else may use it.

## Layout and density

- **Message layout: Modern (`group`), not compact.** Jack decided on 2026-12-18 that all four themes use Discord-style messages (avatar, name, time, consecutive messages grouped), so Signal takes Element's Modern layout. The IRC description that follows applies only when a user picks IRC by hand (the Appearance setting 「跟随主题」 is then off); the theme CSS for it hangs from `.mx_IRCLayout` and is kept for that case. **IRC layout:** One line per message in three columns: mono time (44px), name right-aligned in a 192px column (the IRC name width), with the sender's Matrix ID after it, then text. Rows are 28px (20px line + 4px padding top and bottom). Long text wraps under the text column. **The Matrix ID follows every name** (CLAUDE.md's identity rule): after the name, in mono 12px and the meta colour, ending in an ellipsis when it does not fit. The name column is 192px in every room, so the text column starts at the same x on every line and the ID never has to be tooltip-only. The row stays 28px: name and ID share one 20px line. Cost: the name column takes 120px of text width more than a bare name would need.
- **The same grid carries the other row types.** Day separators put their label on the text column. The pinned bar puts its icon in the time column and "置顶" in the name column. The live call band puts the meter in the time column and the timer in the name column. The composer prompt shows `>` and the sender in the first two columns.
- **State events** (topic change and the like) are 13px meta rows with a mono `*` in the name column.
- **Room list:** compact, 208px wide, 32px rows. The voice room lists its participants in 26px rows, each with a 5-segment meter when that person is speaking.
- **Header:** 48px, holding the room name (mono `#` prefix) and the topic. Under it sits Element's pinned-message banner, 36px, on `bg-subtle-secondary`.
- **Top of history:** Element's room intro ("这是 #大厅 的开端" plus the creation line), followed by the real history. Together these fill the space above today's messages that was empty in round 1.
- **Right panel default: member list open, always.** It is 248px wide and built as a real `<table>`: columns 名称 / Matrix ID, grouped 管理员 / 普通成员. IDs show only the localpart (`@ming_mod`, `@ming`), so the two Mings are told apart. The shared homeserver is stated once in a caption under the table. A member on another homeserver shows the full ID.
- **Voice:** the shell (space bar and room list) stays. The main area stacks, top to bottom:
    1. A header with the name, 通话中, a 20px mono timer, 连接良好, and a member-list toggle (`aria-expanded`). The right panel is collapsed here.
    2. The screen share, filling all remaining height, 16:9 and letterboxed. A 36px caption bar along its bottom edge reads "Lena 正在共享屏幕 · 含游戏声音 · 管理员可接管共享".
    3. A participant table: 电平 / 参与者 / Matrix ID / 状态, rows 36px. The speaking row is raised and has a live meter. A muted person shows a critical mic glyph in place of the meter.
    4. A toolbar of bordered 44px buttons, each with icon, label and key hint: 麦克风 `M`, 耳机 `D`, 摄像头 `C`, 共享屏幕 `S`. 离开通话 sits apart at the far right as a critical outline button.
- Calls open in Element Call's **table** layout (`babacom.callLayout: "table"`): the share above, then a table of every participant with a stepped meter, name, full Matrix ID and state in words. Element Call only knows whether someone is speaking, not how loudly, so the meter moves while they speak instead of following the level. Push-to-talk hints and the deafen state are left out because Element Call has no such data; the user's own layout switch wins.
- **Radii:** 2px on buttons, rows and inputs; 0 on everything else. No pills or circles anywhere.
- **Borders:** only on controls (3.25:1 or more) plus three hairlines (header bottom, pinned bar, table head). Surfaces are separated by tone, not lines.

## Signature elements

1. **The column grid.** Every timeline row type snaps to `time / name / text`, so the screen reads like a ledger.
2. **The segmented level meter.** Five square segments, each twice as wide as the gap, stepped rather than smooth. The same component appears in the room list, the call band and the participant table.
3. **Identity tables.** Members and participants appear as tables keyed by Matrix ID localpart, with the server named once.
4. **Key hints** on the voice toolbar, in mono meta grey.

## Motion (CSS only)

- **Entrance:** the panes fade in (`opacity`, 160ms, linear; space bar 0ms, room list 30ms, header 40ms, right panel 60ms). Rows then rise (`translateY(4px)` to 0 plus fade, 220ms, `cubic-bezier(.2,.8,.2,1)`), staggered from top to bottom. Main ends at about 310ms; Voice runs from the share at 80ms through the table rows (120 to 180ms) to the toolbar at 200ms.
- **Speaking meter:** this is the only loop. A lime overlay is clipped with `clip-path: inset(0 X% 0 0)` across 7 keyframes over 1.4s with `steps(1,end)`, so the level jumps between discrete segment counts instead of gliding.
- **Hover:** row and room background goes to `#15191C`, the signal button to its hover shade, with no transition (instant, HUD-like).
- **`prefers-reduced-motion: reduce`:** no entrance animation, and the meter freezes at 3 of 5 segments.

## Contrast (WCAG, computed)

| Pair                                                                        | Ratio                                 |
| --------------------------------------------------------------------------- | ------------------------------------- |
| Text `#E9ECEE` on `#111417` / `#0C0F11` / `#181C20` / `#1A1F23` / `#08090A` | 15.58 / 16.21 / 14.44 / 14.00 / 16.79 |
| Secondary `#A3ACB4` on the same                                             | 8.02 / 8.35 / 7.44 / 7.21 / 8.65      |
| Meta `#8A949C` on the same                                                  | 5.98 / 6.22 / 5.54 / 5.38 / 6.45      |
| Signal `#C6F24E` on `#111417` / `#0C0F11` / `#181C20`                       | 14.27 / 14.85 / 13.23                 |
| `#0A0C0E` on signal rest / hover / pressed                                  | 15.13 / 16.17 / 12.07                 |
| Critical `#FF8A7D` on `#111417` / `#181C20`                                 | 8.08 / 7.49                           |
| Control boundary `#646D74` on `#111417` / `#0C0F11` / `#181C20`             | 3.50 / 3.65 / 3.25                    |
| Lit meter segment on unlit segment                                          | 10.04                                 |

## Notes for engineers

- Only when the user picks IRC by hand: use Element's IRC layout with `--name-width: 192px`. Right-align the display name, follow it with the Matrix ID, and drop the avatar column.
- For ambiguous display names, Element's disambiguation (`Ming (@ming:…)`) should be shortened to the localpart in the name tooltip and in the member table.
- Room-list rows are 32px (desktop density). Primary controls (join, toolbar, send, settings, space buttons) stay at 44px or more.
- The composer is a bordered box (`border-interactive-secondary`). On focus-within the border turns `border-focused`.
- Built (layout PR): the 192px name width is forced with `!important` in `_signal.pcss`, because Element writes `--name-width` inline from a setting that config defaults cannot reach; the drag handle is hidden. Pills are squared by `--cpd-radius-pill-effect: 2px` in the theme's `compound` block. Room-list filter chips keep Element's pill shape (no `mx_` class to hang a rule on), the `#` prefix on the header name is not drawn (it would also appear on DMs), and the member panel keeps Element's list, not the Matrix ID table.
