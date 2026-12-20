# 纸墨 Ink

Light, editorial, typographic. It is the only light theme. Paper ground, ink type, one vermilion (朱) accent that means "live or needs attention". There are no cards, and no avatars in the room list, header and member list. Structure comes from type size and three heavy ink rules.

Artboards: `A-Main` (text channel) and `A-Voice` (voice channel) on the [design canvas](https://claude.ai/artifact/QkMwCGtR8Gay5TrTtmpkJ7). Round-1 reference: THE LINE Studio (Awwwards Site of the Month, Nov 2024). Only its principles are borrowed: oversized display type as the hero, strict colour discipline (paper, ink, one accent), heavy rules in place of boxes, and generous negative space.

## Palette (light base)

| Role                                                        | Hex                                                               | Compound token                                                                 |
| ----------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Paper, app canvas                                           | `#F4F3EE`                                                         | `--cpd-color-bg-canvas-default`                                                |
| Space bar, in-timeline call field, hover row                | `#E9E8E1`                                                         | `--cpd-color-bg-subtle-secondary`                                              |
| Active room row, `kbd` tint, off-toggle hover               | `#E4E3DB`                                                         | `--cpd-color-bg-subtle-primary`                                                |
| Ink: body text, rules, outlines                             | `#141412`                                                         | `--cpd-color-text-primary`                                                     |
| Secondary text: times, IDs, kickers, topic                  | `#5E5D57`                                                         | `--cpd-color-text-secondary`                                                   |
| Primary action (send, join voice, toggle on)                | `#141412` rest / `#3A3A36` hovered / `#000000` pressed            | `--cpd-color-bg-action-primary-rest/hovered/pressed`                           |
| Text and icons on ink                                       | `#F4F3EE`                                                         | `--cpd-color-text-on-solid-primary`                                            |
| Control outline, 2px                                        | `#141412` (a lighter outline must not go below `#8C8B84`, 3.08:1) | `--cpd-color-border-interactive-secondary`                                     |
| Focus ring, 2px, offset 2px                                 | `#141412`                                                         | `--cpd-color-border-focused`                                                   |
| Vermilion accent: speaking, unread count, space mark, leave | `#B8270F`                                                         | `--cpd-color-text-critical-primary` (also the accent; no separate brand token) |
| Screen-share frame ground                                   | `#141413`                                                         | (media surface)                                                                |
| Text and icons on the share frame                           | `#D6D5CD`                                                         | (media surface)                                                                |

Rules for vermilion: it marks only live or attention states (the speaking bars, "正在说话", the unread number, the leave outline) plus the space mark. Never use it on large fills other than the 44px space mark.

## Type

- UI and body: Inter Tight 400/500/600/700, with Noto Sans SC for CJK. Use tabular figures everywhere (`font-feature-settings:'tnum' 1`).
- Display: Noto Serif SC 900 (Song style) where installed, falling back to Songti SC and SimSun; Chinese fonts are not bundled. Use it only for the room title (64/72), the voice room title (32/40), the member drawer title (28/36) and the in-timeline call title (20/28 at 700).
- Call timer: Inter Tight 500, 136/136, letter-spacing -0.055em.
- Body text in the timeline: 16/28. Meta text: 13/20. Kickers: 12/16, weight 500, tracking 0.08em, secondary colour.

## Layout

- **Space bar**: 64px wide on `bg-subtle-secondary`. The space mark is a 44px vermilion square with the serif character. "Add" is a bare 44px icon button.
- **Room list**: 256px with no fill. The active row gets `bg-subtle-primary` and has no left bar. An unread room is bold, with its count in vermilion. A live voice room shows the elapsed time on the right and its participants indented below it, the speaker with 3 vermilion bars and the sharer with a screen icon.
- **Text channel**: the room list plus ONE centred reading column, `max-width: 680px`, with 48px side padding.
    - Masthead: kicker "文字频道", the serif room title, the topic, then a 2px ink rule. Only the text channel has it: a room showing its call keeps Element's own header bar, because the masthead's extra height would leave the call 600px high or less in a 720px window, and Element Call shows such a flat window in spotlight rather than the stage.
    - Timeline: bottom-anchored (`justify-content:flex-end`), so slack goes above the oldest message and never between the last message and the composer. This fixes the empty bottom from round 1.
    - Composer: a 2px ink rule on top, a borderless 48px input and a 48px ink send button.
- **Right panel**: collapsed by default (this is Element's own default for a room, so no code is needed; it opens from the room header's member facepile, not a "4 位成员" toggle). It opens from the "4 位成员" toggle at the top right of the masthead (`aria-expanded`). Pressed state: ink fill with paper text. The panel is 300px with a 2px ink left rule and the same paper ground. When it opens, the reading column re-centres in the remaining width (it pushes and does not overlay). Each member shows the full Matrix ID under the name, so the two "Ming"s are told apart.
- **Message layout**: Modern (`group`) with avatars, Discord-style (Jack decided on 2026-12-18 that every theme shows avatar, name and time): the avatar sits in a 56px gutter and the text starts after it. Byline: name in bold, the time right-aligned at the column edge in secondary colour. The Matrix ID follows every name ("Ming @ming_mod:server"), 8px from it, in secondary colour and regular weight. The byline stays one 20px row and stops 80px short of the column's edge, which keeps the time clear: the ID is what shrinks, ending in an ellipsis, and the name keeps its width. Gap between events: 32px.
- **Live call in the timeline**: a full-bleed `bg-subtle-secondary` field (bleeds 24px past the column on both sides; the speaking bars align to the column edge). It holds the serif title, "Ming、Lena / 12 分钟" and an ink "加入语音" button.
- **Voice channel**: the room list collapses to the space bar while in a call. The back link "← 大厅" returns to the room. From top to bottom:
    1. Top row: back link, kicker, connection state.
    2. Screen share as the full-width hero, flexing to fill. The frame is `#141413`, with a fullscreen button in the corner. The placeholder art is a monochrome topographic map with a player marker, which fixes the plain placeholder from round 1. It is captioned below like a figure: "Lena 正在共享屏幕 / 含游戏声音 … 管理员可接管共享".
    3. A three-column band: serif room title + "已通话" over the 136px timer; participants as a typographic list (2px ink rule under the "参与者 4" heading; rows of 40px with indicator, name at 20px bold, handle only where it disambiguates, and the state right-aligned); controls.
- Calls open in Element Call's **stage** layout (`babacom.callLayout: "stage"`): the share across the full width, then a large tabular timer and the participants as a typographic list, each with name, full Matrix ID and state in words. The timer counts from when you joined, because Element Call does not know when the call began. The vermilion speaking colour is not a token, so speaking is shown with the theme accent, bold type and the word; the user's own layout switch wins.
- **Controls**: a 2×2 grid of 52px toggles plus a full-width leave button. "On" = ink fill with paper text. "Off" = 2px ink outline. Leave = 2px vermilion outline with vermilion text, which fills vermilion on hover. Every control boundary is at least 3:1 (ink 16.6:1, vermilion 5.7:1).
- **Density**: relaxed. Primary targets are 44px or more (room rows 40px).
- **Radii**: 0 everywhere. Only the microphone glyph inside the icon is rounded.
- **Borders**: no 1px borders anywhere. There are exactly three kinds of 2px ink rule: under the masthead, above the composer, and under the participants heading. The member panel's left rule is the same weight.

## Signature elements

1. A serif (Song) display title over a sans UI, with a huge tabular call timer as the voice hero.
2. Heavy 2px ink rules instead of boxes or cards.
3. A single vermilion accent that only ever means "live or attention", plus the vermilion space mark.

## Motion (CSS only)

- Entrance: elements rise 8px and fade in over 560ms with `cubic-bezier(.2,.8,.2,1)`, staggered 20–40ms from 0 to 300ms.
- Share frame: wipes in top to bottom (`clip-path` inset) over 800ms on the same curve, after an 80ms delay.
- Member panel: slides in 16px from the right with a fade, 320ms, same curve.
- Speaking: 3 bars `scaleY(.3→1)`, 900ms `cubic-bezier(.45,0,.55,1)`, alternating, staggered by -0.3s. This is the only loop.
- `prefers-reduced-motion: reduce` turns all of these off.

## Contrast (WCAG, computed)

| Pair                                       | Ratio |
| ------------------------------------------ | ----- |
| Ink on paper                               | 16.60 |
| Secondary on paper                         | 5.95  |
| Secondary on space bar / call field        | 5.38  |
| Secondary on active row                    | 5.13  |
| Vermilion text on paper (unread, 正在说话) | 5.67  |
| Vermilion text on active row               | 4.89  |
| Vermilion bars on call field               | 5.13  |
| Paper on ink buttons                       | 16.60 |
| Paper on hovered ink                       | 10.28 |
| Paper on the vermilion space mark          | 5.67  |
| Share-frame text and icons                 | 12.52 |
| Control outlines: ink                      | 16.60 |
| Control outlines: vermilion                | 5.67  |
| Focus ring                                 | 16.60 |
