# BabaCom 主题规格

用户在 设置 → 外观 里选的四个主题。每份规格写颜色和对应的 Compound 令牌、字体、布局、圆角、密度、动效和对比度。原型在[设计画布](https://claude.ai/artifact/QkMwCGtR8Gay5TrTtmpkJ7)上，每个主题一张文字频道图（`*-Main`）和一张语音频道图（`*-Voice`）。

- [炉火 Ember](ember.md)：默认，暖色深底，每屏一块橙色。
- [纸墨 Ink](ink.md)：唯一的浅色主题，纸面、墨线、一点朱红。
- [信号 Signal](signal.md)：密集的深色 HUD，IRC 布局，荧光绿只标“正在发生”。
- [夜航 Night](night.md)：冷色深底，浮起的时间线，气泡布局，薄荷绿。

规格比应用走得远。哪些部分已经做进应用、怎么做，见仓库根目录的 `CLAUDE.md`。颜色以 `apps/web/config.babacom.json` 为准；规格里的值和它不一致时，以配置为准并改规格。
