# 冷库纸件用字

两款字体依据 SIL Open Font License 1.1 本地裁字并重新命名。版权归原作者所有，许可随字体一并分发。

- Coldroom Carbon 源自 [Long Cang](https://github.com/google/fonts/tree/main/ofl/longcang) 的 LongCang-Regular.ttf，许可见 [LongCang-OFL.txt](./LongCang-OFL.txt)。
- Coldroom Chalk 源自 [小赖字体 v3.126](https://github.com/lxgw/kose-font/releases/tag/v3.126) 的 Xiaolai-Regular.ttf，许可见 [Xiaolai-OFL.txt](./Xiaolai-OFL.txt)。

离线重建时，将上述两份原字体和两份同名许可文件放在同一目录，使用安装了 FontTools 与 Brotli 的 Python 运行 `python tools/art/subset-evidence-fonts.py <目录>`。游戏运行时仅读取本地 WOFF2。
