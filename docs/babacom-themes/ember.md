# 炉火 Ember (default)

Artboards: `D-Main` and `D-Voice` on the [design canvas](https://claude.ai/artifact/QkMwCGtR8Gay5TrTtmpkJ7).
Base: **dark**, warm. Continues the fork's Ember Den palette (same grounds, text and orange `#E8833A`); the teal second accent is gone.
Reference principles (round 1, Unter den Brücken, Red Dot Grand Prix 2018): one strong colour block per surface, large grotesk headline against small quiet text, a hard left grid line, lots of dark space.

## Strategy in one line

Quiet warm dark where nothing is boxed; each screen has exactly **one solid orange field**, and it marks the live thing (the active call in the text channel, the person speaking in voice).

## Palette

| Role                                                 | Hex                                        | Compound token                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Timeline / main canvas                               | `#1C1712`                                  | `--cpd-color-bg-canvas-default`                                                                                 |
| Room list + member panel                             | `#15110D`                                  | `--cpd-color-bg-subtle-secondary`                                                                               |
| Space bar                                            | `#110D0A`                                  | (space panel background override)                                                                               |
| Selected row (room, space)                           | `#3A2C20`                                  | `--cpd-color-bg-subtle-primary`                                                                                 |
| Hover row / ghost-button hover                       | `#261F19`                                  | `--cpd-color-bg-action-secondary-hovered`                                                                       |
| Composer fill, stage inner frame                     | `#211A14`                                  | (composer background); the layout uses `--cpd-color-bg-action-secondary-hovered` (`#261F19`), the nearest token |
| Stage (screen-share letterbox)                       | `#0D0A08`                                  | (call view background)                                                                                          |
| Text primary                                         | `#F3EDE4`                                  | `--cpd-color-text-primary`                                                                                      |
| Text secondary (topic, sender name, status)          | `#B8AA99`                                  | `--cpd-color-text-secondary`                                                                                    |
| Text tertiary (timestamps, Matrix IDs, group labels) | `#968878`                                  | legacy `tertiary-content`                                                                                       |
| Placeholder (also drawn on the selected-row fill)    | `#A39584`                                  | `--cpd-color-text-placeholder`                                                                                  |
| Accent / the orange field                            | `#E8833A`                                  | `--cpd-color-bg-action-primary-rest`                                                                            |
| Accent hovered / pressed                             | `#F0965A` / `#D4722C`                      | `--cpd-color-bg-action-primary-hovered` / `-pressed`                                                            |
| Text on the orange field                             | `#1C1712` (secondary `#3B2614`)            | `--cpd-color-text-on-solid-primary`                                                                             |
| Control boundary (composer, call controls)           | `#8F8170`                                  | `--cpd-color-border-interactive-secondary`                                                                      |
| Focus ring                                           | `#E8833A` (on the orange field: `#1C1712`) | `--cpd-color-border-focused`                                                                                    |
| Critical text / leave border / leave hover fill      | `#F07A6A` / `#D9604F` / `#B8432F`          | `--cpd-color-text-critical-primary` (and `bg-critical-primary` for the hover fill)                              |

Orange is used as a **fill only once per screen**. Elsewhere it appears only as small text or glyphs: unread count, @mention, speaking bars, focus ring.

## Type

Inter 400/500/600/700 (bundled) + Noto Sans SC / Microsoft YaHei from the system. Body 15/24. Room title 40/48 700, letter-spacing -0.02em. Field title 24/32 (text) and speaker name 28/36 (voice) 700. Sender 13/20 600 secondary. Timestamps and day labels 12/20, tabular numerals. Group labels 12/16, letter-spacing 0.08em.

## Layout

- **Text channel, three columns:** space bar 64 | room list 240 | timeline (fluid) | member panel 240, open by default and toggled by the member-count button in the room header (`aria-pressed`).
- **Room header:** no bar and no divider. A 40px room name with the topic under it, on the canvas.
- **Messages:** Element **Modern (`group`)** layout with avatars, Discord-style (Jack decided on 2026-12-18 that every theme shows avatar, name and time): the avatar sits in a **56px left gutter** and the text starts after it. Timestamps are always shown (`alwaysShowTimestamps` is on in `setting_defaults`; Element otherwise shows them on hover), on the sender row at the column's right edge. Day separators (`昨天`, `今天`) sit at the left edge as 12px labels instead of a full-width rule. The sender line shows the display name followed by the Matrix ID in tertiary text, 8px from the name (`Ming @ming_mod:server`), for every sender, as CLAUDE.md's identity rule requires. The line stays one 20px row: the ID is what shrinks, ending in an ellipsis, and the name keeps its width. The composer aligns to the text column.
- **Member panel:** every row shows the full Matrix ID under the name, in tertiary, so the two Mings are told apart.
- **Voice:** room list stays. Main area: header (40px name + `通话中 12:04 · 4 人 · 连接良好`), then **stage left** (fluid, letterboxed 16:9 share, caption and fullscreen in the letterbox band) and **speaker list right** (264). The speaking person's row becomes the orange field (name 28px, bars, `正在说话`, Matrix ID). The call toolbar sits under the speakers, bottom-aligned with the stage: mic / **camera** / share / headphones (56px squares), then `离开通话` full width.
- Calls open in Element Call's **spotlight** layout (`babacom.callLayout: "spotlight"`), the closest to stage plus speaker list; the user's own layout switch wins.
- In the room list, an active voice room shows its timer and nested participants. On the voice screen itself the nested list is hidden, because the speaker list shows the same people.

## Density, radii, borders

Comfortable: rows 44px, message gap 20px, day-group gap 36px. Radii: 6px on rows, fields and controls; 8px on the space tile. No card borders, no dividers. The only borders are on interactive controls (composer, call controls, leave), at ≥3:1.

## Signature elements

1. **The one orange field**: a solid `#E8833A` block with dark text that moves to whatever is live.
2. **Quiet tabular times**: every message shows its time in tabular figures at the column's right edge, and day labels sit at the left edge instead of a rule.
3. **Big quiet headline**: a 40px room name with no header bar.

## Motion

- Entrance (room content only; space bar and room list stay put): `rise` opacity 0→1 and translateY 10px→0, 480ms, `cubic-bezier(.2,.8,.2,1)`, staggered 60–340ms.
- Orange field "ignite": `clip-path: inset(0 100% 0 0)` → `inset(0)`, 640ms, `cubic-bezier(.65,0,.35,1)`. On load and whenever the field moves to a new speaker. Moving the field must not reorder rows.
- Speaking bars: scaleY .35↔1, 1.1s ease-in-out, infinite, phase-offset per bar. This is the only loop.
- Hover/focus: background and border-color 160ms ease. Composer border turns orange on focus.
- `prefers-reduced-motion: reduce`: all animations and transitions off.

## Contrast (WCAG)

Text: `#F3EDE4` on `#1C1712` 15.28, on `#15110D` 16.14, on `#3A2C20` 11.56 · `#B8AA99` on `#1C1712` 7.83, on `#15110D` 8.27 · `#968878` on `#1C1712` 5.16, on `#15110D` 5.45, on `#211A14` 4.98, on `#0D0A08` 5.72 · placeholder `#A39584` on `#1C1712` 6.09, on `#3A2C20` 4.61 · `#E8833A` text on `#1C1712` 6.55, on `#15110D` 6.92, on `#3A2C20` 4.96 · `#1C1712` on `#E8833A` 6.55 · `#3B2614` on `#E8833A` 5.25 · `#F07A6A` on `#1C1712` 6.52 · `#FFF7F2` on `#B8432F` 5.11.
Boundaries and icons: control border `#8F8170` on `#1C1712` 4.69, on `#15110D` 4.96, on `#3A2C20` 3.55 · leave border `#D9604F` 4.86 · icons `#B8AA99` ≥7.8 · focus ring `#E8833A` 6.55 (and `#1C1712` on orange 6.55).
Primary controls are ≥44px (call controls 56, leave 52).
