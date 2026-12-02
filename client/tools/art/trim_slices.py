#!/usr/bin/env python3
"""九宫格 / 三宫格部件去掉多余的中段（2026-12-02，主人发现「设置」「选关」键上下有一块马赛克）。

原因：Codex 第 3 版部件按 3 倍画、中段很宽（按钮 936 宽、中段 762）。窄按钮（140×156 的设置键）把中段横向压到约 1/7，
GPU 按压得最狠的方向挑贴图层级，中段整块变糊、糊到按钮上下边外面，看着像一块马赛克；卡片、弹窗同理。
九宫格只该拉伸、不该压缩：中段（边距以内）留 KEEP 像素就够（中段是横向 / 纵向一致的渐变或纯色），其余切掉。
边距（slices_skin.json）不变。用法：python3 client/tools/art/trim_slices.py（改完跑 ./run.sh art-compress）
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
UI = ROOT / 'assets/resources/ui'
SLICES = json.loads((Path(__file__).parent / 'slices_skin.json').read_text())
KEEP = 24
# 九宫格（两个方向都拉）：只裁这几张
NINE = {'f_block', 'f_block_s', 'f_block_gold', 'f_block_gold_s', 'f_card', 'f_card_s', 'f_inset', 'f_popup', 'f_slot', 'f_slot_warn'}
# 三宫格（按高等比缩放、只横向拉）：只裁横向，高不能动（动了整张的缩放比例就变了）
PLATE = {'f_plate_blue', 'f_ribbon', 'f_dock', 'f_hud', 'f_tag_hard', 'f_tag_boss', 'entry_label', 'tag_red', 'tag_amber',
         'j_btn_green', 'j_btn_blue', 'j_btn_amber', 'j_btn_red', 'j_btn_gray',
         'f_bar_blue', 'f_bar_green', 'f_bar_purple', 'f_bar_track', 'f_bar_track_light', 'f_bar_yellow'}


def trim(path: Path, top: int, bottom: int, left: int, right: int) -> str:
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    out = im
    if left + right and w - left - right > KEEP:
        a = out.crop((0, 0, left + KEEP // 2, out.height))
        c = out.crop((w - right - (KEEP - KEEP // 2), 0, w, out.height))
        n = Image.new('RGBA', (a.width + c.width, out.height))
        n.paste(a, (0, 0))
        n.paste(c, (a.width, 0))
        out = n
    if top + bottom and out.height - top - bottom > KEEP:
        hh = out.height
        a = out.crop((0, 0, out.width, top + KEEP // 2))
        c = out.crop((0, hh - bottom - (KEEP - KEEP // 2), out.width, hh))
        n = Image.new('RGBA', (out.width, a.height + c.height))
        n.paste(a, (0, 0))
        n.paste(c, (0, a.height))
        out = n
    if out.size == im.size:
        return ''
    out.save(path)
    return f'{path.relative_to(UI)} {im.size} -> {out.size}'


def main() -> None:
    for name, (t, b, l, r) in sorted(SLICES.items()):
        if name in PLATE:
            t = b = 0
        elif name not in NINE:
            continue
        for d in ('skin', 'kit'):
            p = UI / d / f'{name}.png'
            if p.exists():
                msg = trim(p, t, b, l, r)
                if msg:
                    print(msg)


if __name__ == '__main__':
    main()
