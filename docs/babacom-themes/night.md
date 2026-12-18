# 夜航 Night

Cool dark base, soft layered depth, 16px rounding. The timeline sits on a floating sheet above a near-black window ground. Mint is the only accent and always means "live": speaking, an active call, unread items, mentions and the primary action.

Artboards: `C-Main` (text channel) and `C-Voice` (voice channel) on the [design canvas](https://claude.ai/artifact/QkMwCGtR8Gay5TrTtmpkJ7). Reference principles: Igloo Inc (Awwwards Site of the Year 2024). Night borrows its layered depth, single cold accent, oversized display type and short ease-out entrances. It copies none of the site's assets or identity.

## Palette (dark base)

| Role                                                                       | Hex                                | Compound token                                                            |
| -------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------- |
| Window ground (space bar, room list, member rail)                          | `#08090B`                          | `--cpd-color-bg-subtle-secondary`                                         |
| Timeline sheet (floating)                                                  | `#0E1014`                          | `--cpd-color-bg-canvas-default`                                           |
| Raised layer: others' bubbles, call event, tiles, selected room row, hover | `#171A20`                          | `--cpd-color-bg-subtle-primary`                                           |
| Own bubble                                                                 | `#212C3A`                          | `colors.own-bubble-background`, read by the bubble layout                 |
| Dimmed tile (muted participant)                                            | `#13161B`                          | none                                                                      |
| Tooltip, space tile, kbd                                                   | `#232831` / `#2A303A`              | none                                                                      |
| Text primary                                                               | `#F1F2F5`                          | `--cpd-color-text-primary`                                                |
| Bubble body text                                                           | `#E6E8EC`                          | none (text-primary at 94%)                                                |
| Text secondary                                                             | `#A3A9B5`                          | `--cpd-color-text-secondary`                                              |
| Meta: times, IDs, section labels, placeholder                              | `#8B919E`                          | `--cpd-color-text-placeholder`                                            |
| Accent (mint) rest / hovered / pressed                                     | `#62F2C4` / `#8EF7D5` / `#4FD9AE`  | `--cpd-color-bg-action-primary-rest/hovered/pressed`                      |
| Text on mint                                                               | `#04110C`                          | `--cpd-color-text-on-solid-primary`                                       |
| Control and input boundary (1.5px on call controls, 1px on composer)       | `#666D7A`                          | `--cpd-color-border-interactive-secondary`                                |
| Focus ring (2px, offset 2px)                                               | `#62F2C4`                          | `--cpd-color-border-focused`                                              |
| Critical text and icon (Leave)                                             | `#FF8F8B`                          | `--cpd-color-text-critical-primary`                                       |
| Critical boundary / hover fill                                             | `#E5484D` / `#C9363C` (white text) | `--cpd-color-border-critical-primary` / `--cpd-color-bg-critical-primary` |

## Type

- Inter 400/500/600 for UI and Latin text, Noto Sans SC 400/500/600 for Chinese, IBM Plex Mono 400/500 for times, Matrix IDs, counts and the call timer.
- Scale: room title 48/56 600 (−0.02em); voice tile names 28/36 (speaking tile 32/40); bubble text 16/26; UI 14/20; sender line 13 600; meta 11–12 mono; section labels 12 500, +0.06em.

## Layout

- Shell (Element structure kept): space bar 64px, then room list 240px, both on the ground. The timeline is a sheet with 20px radius and an 8px inset top and bottom (on the right too in the voice view). The right panel sits on the ground.
- Text channel: room list + timeline + slim member rail (168px) on the right, **open by default**. The header member button (`4`, `aria-expanded`) toggles it. Each row is a `<button>` showing the name with the full Matrix ID under it in muted mono, truncated to the rail width; the untruncated ID appears in a tooltip on hover and focus.
- Message layout: **Modern** (`group`), not compact. Jack decided on 2026-12-18 that all four themes use Discord-style messages (avatar, name, time, consecutive messages grouped). The bubble description that follows applies only when a user picks Message bubbles by hand (「跟随主题」 is then off); the CSS for it is scoped to the bubble layout and kept for that case. **Bubble layout:** Others on the left with corner radii 20/20/20/6, own messages on the right with 20/20/6/20 in `#212C3A`. No avatars: hide `mx_EventTile_avatar` in bubble layout. The sender line is one 18px row above the bubble, left to right: the name, the Matrix ID (every sender, muted mono 11px, 8px after the name; it gives way first and ends in an ellipsis on a narrow bubble), then the time at the bubble's right edge. Own messages show only the time. Call events are centred cards (max 540px) with the mint `加入语音` button.
- Header: large title with the topic below it. The timeline is bottom-anchored with a 24px gap between groups.
- Composer: 56px tall, radius 16, 1px `#666D7A` boundary that turns mint on focus. The send button is ghost.
- Voice channel: shell unchanged. The room list is kept and the call room is the selected row with its live timer. The main sheet holds a 3-column participant **tile grid**, rows `3fr 2fr`, gap 12. The **share tile spans two columns** and carries a `全屏` button and a caption chip (`Lena 正在共享屏幕 · 含游戏声音 / 管理员可接管共享`). Each tile shows the name large, a state line, and state icons top-right. The **speaking tile gets a 2px mint inset ring**, a pulsing halo and level bars. Controls sit centred below the grid: mic, headphones, camera, share, then Leave, all 56px with 16px radius (no pills).
- Calls open in Element Call's **grid** layout (`babacom.callLayout: "grid"`), the closest to the tile grid; the user's own layout switch wins.
- Density: comfortable. Rows are 40px, every control is at least 44px, call controls are 56px.
- Radii: 20 for sheet and bubbles, 16 for tiles, composer and call controls, 12 for rows, buttons and chips, 14 for space tile and CTA. Bubble tail corner is 6.
- No borders anywhere except the composer and the call controls, where the 3:1 boundary is the accessibility requirement.

## Signature elements

1. **Floating night sheet**: the timeline and call area float as one rounded layer above the near-black ground. Depth comes from layering, not lines.
2. **Mint means live**: one accent, used only for speaking, active call, unread, mentions and the primary action.
3. **Large names instead of avatars**: a 48px room title, 28–32px names on voice tiles, no initial circles anywhere.

## Motion (CSS only, `prefers-reduced-motion` turns it all off)

- Entrance, easing `cubic-bezier(.2,.8,.2,1)`:
    - ground columns fade in over 400ms (0 / 40 / 200ms);
    - the sheet rises 14px over 560ms (80ms delay);
    - the date marker and call card rise 8px over 440ms;
    - others' bubbles slide in 12px from the left and own bubbles from the right, each over 440ms, staggered 40–60ms (180–410ms);
    - the composer rises last (460ms);
    - voice tiles scale from 0.97 over 500ms (160–360ms stagger), then the control row rises (420ms).
- Hover: background and colour transitions of 180ms. The member ID tooltip fades and slides 4px over 160ms.
- Loops (speaking only): level bars scale over 0.9s with `cubic-bezier(.45,0,.55,1)`; a mint halo `0 → 10px` repeats every 1.6s.

## Contrast (WCAG, computed)

Text:

- `#F1F2F5`: 17.8 on ground, 17.0 on sheet, 15.6 on raised, 12.6 on own bubble.
- `#E6E8EC` bubble text: 14.2.
- `#A3A9B5`: 8.4 / 8.1 / 7.4.
- `#8B919E` meta: 6.3 / 6.0 / 5.5.
- Mint `#62F2C4`: 14.2 / 13.6 / 12.5.
- `#04110C` on mint: 13.8 (10.9 pressed).
- Leave text `#FF8F8B` on its fill: 8.5. White on hover `#C9363C`: 5.2.
- Share caption chip: 17.3 and 8.2.
- Tooltip: 13.2.

Boundaries and icons:

- Call controls `#666D7A` ring: 3.7 vs sheet (was 1.22 in round 1).
- Composer border: 3.7.
- Leave boundary `#E5484D`: 4.9.
- Mint speaking ring vs tile: 12.5.
- Icons `#A3A9B5`: ≥7.4 everywhere.
