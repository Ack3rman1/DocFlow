"""Measurement and row handling shared by template filling and review."""

import math, re, unicodedata
from functools import lru_cache
from copy import copy, deepcopy
from PIL import ImageFont
from openpyxl.formula.translate import Translator
from openpyxl.formula.tokenizer import Tokenizer
from openpyxl.worksheet.pagebreak import Break, RowBreak
from openpyxl.worksheet.cell_range import CellRange
from openpyxl.cell.cell import MergedCell

DEFAULT = dict(
    address=0,
    item=0,
    keepAddress=False,
    keepItems=False,
    auto=True,
    minimum=18,
    repeat=True,
    onePage=False,
    pageMode="template",
    roles={},
    bindings={},
    calculations={},
    conditions={},
    groups={},
    checks=[],
    hideEmpty=True,
    totals=False,
)


def settings(options=None):
    o = {**DEFAULT, **(options or {})}
    if o["pageMode"] not in ("template", "smart", "force"):
        raise ValueError("未知排版模式")
    if o["onePage"]:
        o["pageMode"] = "force"
    o["onePage"] = o["pageMode"] == "force"
    for k in ("item", "address", "minimum"):
        o[k] = int(o[k] or 0)
        if not (5 <= o[k] <= 400 if k == "minimum" else 0 <= o[k] <= 1000):
            raise ValueError("行高应为 5–400 磅，指定上限应为 1–1000，留空表示按需扩展")
    return {k: o[k] for k in DEFAULT}


def check(o, key, n):
    if o[key] and n > o[key]:
        raise ValueError(
            ("地址行数" if key == "address" else "商品项数")
            + f"为 {n}，超过模板设置的 {o[key]}。请在模板管理中调整上限，内容未截断。"
        )


@lru_cache(128)
def face(name, size, bold, italic):
    suffix = (" Bold" if bold else "") + (" Italic" if italic else "")
    for font in (name + suffix, name, "Times New Roman" + suffix, "Arial"):
        if "/" in font:
            continue
        try:
            return ImageFont.truetype(
                "/System/Library/Fonts/Supplemental/" + font + ".ttf", size
            )
        except OSError:
            pass
    return ImageFont.load_default(size=size)


@lru_cache(8192)
def measure(word, name, size, bold, italic):
    if len(word) == 1 and unicodedata.east_asian_width(word) in "WF":
        return size / 4
    return face(name, size, bold, italic).getlength(word) / 4


def text_height(value, font, width):
    sz = font.sz or 11
    args = (font.name or "Arial", round(sz * 4), bool(font.b), bool(font.i))
    count = 0
    for part in str(value).replace("\r", "").split("\n"):
        count += 1
        used = 0
        for token in re.findall(r"[\x21-\x7e]+|.", part):
            length = measure(token, *args)
            if used and used + length > width and not token.isspace():
                count += 1
                used = 0
            if length > width:
                for c in token:
                    w = measure(c, *args)
                    if used and used + w > width:
                        count += 1
                        used = 0
                    used += w
            elif used or not token.isspace():
                used += length
    return math.ceil(count * sz * 1.32 + 4)


def width(ws, c):
    end = next(
        (
            a.max_col
            for a in ws.merged_cells
            if a.min_col == c.column and a.min_row == c.row
        ),
        c.column,
    )
    width = 0
    for i in range(c.column, end + 1):
        col = next(
            (v for v in ws.column_dimensions.values() if v.min and v.min <= i <= v.max),
            None,
        )
        if col and col.hidden:
            continue
        width += col.width if col else ws.sheet_format.defaultColWidth or 8.43
    return max(8, width * 5.03 - 5 - (c.alignment.indent or 0) * 8)


def fit(ws, row, options, cols=None, override=None, minimum=0):
    if not options["auto"]:
        return
    h = max(minimum, options["minimum"])
    for c in ws[row]:
        if isinstance(c, MergedCell) or (cols and c.column_letter not in cols):
            continue
        v = (override or {}).get(c.coordinate, c.value)
        if v is None or c.data_type == "f":
            continue
        if c.data_type not in ("n", "d"):
            a = copy(c.alignment)
            a.wrap_text = True
            a.shrinkToFit = False
            c.alignment = a
            ft = copy(c.font)
            if isinstance(v, list):
                ft.sz = max(
                    [ft.sz or 11]
                    + [getattr(getattr(b, "font", None), "sz", 0) or 0 for b in v]
                )
            h = max(h, text_height(v, ft, width(ws, c)))
        else:
            h = max(h, math.ceil((c.font.sz or 11) * 1.32 + 4))
    if h > 409:
        raise ValueError(
            f"{ws.title} 第 {row} 行文字过长，已超出 Excel 单行高度。请分行填写。"
        )
    ws.row_dimensions[row].height = h
    return h


def resize(ws, r, count):
    """Replace a one-row prototype by count rows, moving footer references."""
    delta = count - 1
    if not delta:
        return
    merges = list(ws.merged_cells)
    if any(m.min_row <= r <= m.max_row and m.min_row != m.max_row for m in merges):
        raise ValueError(
            f"{ws.title} 第 {r} 行存在跨行合并，请为重复区域选择独立的一行"
        )
    ws.merged_cells.ranges = set()
    dim = copy(ws.row_dimensions[r])
    old = list(ws[r])
    area = ws.print_area
    if delta > 0:
        ws.insert_rows(r + 1, delta)
    else:
        ws.delete_rows(r)
    if not count:
        del ws.row_dimensions[r]
    for i in sorted([i for i in ws.row_dimensions if i > r], reverse=delta > 0):
        d = ws.row_dimensions.pop(i)
        d.index = i + delta
        ws.row_dimensions[d.index] = d
    for m in merges:
        if m.min_row > r:
            m.shift(row_shift=delta)
        elif m.min_row == r and not count:
            continue
        ws.merged_cells.add(m)
    for c in list(ws._cells.values()):
        if c.data_type != "f":
            continue
        tokens = Tokenizer(c.value).items
        for token in tokens:
            if token.subtype != "RANGE":
                continue
            match = re.fullmatch(
                r"(\$?[A-Z]{1,3}\$?)(\d+)(?::(\$?[A-Z]{1,3}\$?)(\d+))?", token.value
            )
            if not match:
                continue
            a, i, b, j = match.groups()
            i = int(i)
            if delta < 0 and i == r and (not j or int(j) == r):
                token.value = "0"
                continue
            v = a + str(i + delta if i > r else i)
            if j:
                j = int(j)
                v += (
                    ":"
                    + b
                    + str(
                        j + delta
                        if j > r or (j == r and (delta < 0 or c.row > r))
                        else j
                    )
                )
            token.value = v
        c.value = "=" + "".join(t.value for t in tokens)
    for offset in range(1, count):
        new = copy(dim)
        new.index = r + offset
        ws.row_dimensions[new.index] = new
        for c in old:
            t = ws.cell(r + offset, c.column)
            t._style = copy(c._style)
            if isinstance(c, MergedCell):
                continue
            t.value = (
                Translator(c.value, origin=c.coordinate).translate_formula(t.coordinate)
                if c.data_type == "f"
                else deepcopy(c.value)
            )
            t.data_type = c.data_type
        for m in merges:
            if m.min_row == r:
                k = copy(m)
                k.shift(row_shift=offset)
                ws.merge_cells(str(k))
    if area:
        ranges = []
        for a in area.split(","):
            rg = CellRange(a.rsplit("!", 1)[-1])
            if rg.min_row > r:
                rg.shift(row_shift=delta)
            elif rg.max_row >= r:
                rg.max_row = max(rg.min_row, rg.max_row + delta)
            ranges.append(str(rg))
        ws.print_area = ranges


def paginate(ws, opts, first, count, end, deleted=(), step=1, footer=None):
    pos = lambda r: r - sum(d < r for d in deleted)
    head = first - 1
    ws.row_breaks = RowBreak()
    ws.print_title_rows = (
        f"{pos(head)}:{pos(head)}" if opts["repeat"] and head > 0 else None
    )
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = int(opts["onePage"])
    if opts["onePage"]:
        return

    def height(a, b):
        return sum(
            (ws.row_dimensions[i].height or ws.sheet_format.defaultRowHeight or 15)
            for i in range(a, b + 1)
            if i not in deleted and not ws.row_dimensions[i].hidden
        )

    if opts.get("pageMode") == "smart":
        landscape = ws.page_setup.orientation == "landscape"
        available = 595 if landscape else 842
        margins = ws.page_margins
        total = height(1, end)
        # Compact only when needed. Respect explicit minimums and template headings.
        if total > available - 108:
            if opts["auto"] and step == 1:
                for r in range(first, first + count):
                    dim = ws.row_dimensions[r]
                    if r not in deleted and dim.height:
                        dim.height = max(opts["minimum"], dim.height - 2)
            if opts["auto"] and step == 3:
                # Each customs item has two reserved lines under its description.
                for r in range(first, first + count * step, step):
                    for i in (r + 1, r + 2):
                        dim = ws.row_dimensions[i]
                        if dim.height and not any(c.value is not None for c in ws[i]):
                            dim.height = min(dim.height, 7.5)
            margins.top = min(margins.top, 0.38)
            margins.bottom = min(margins.bottom, 0.38)
            margins.header = min(margins.header, 0.2)
            margins.footer = min(margins.footer, 0.2)
            total = height(1, end)
        if total * 0.80 <= available - 72 * (margins.top + margins.bottom) - 8:
            ws.page_setup.fitToHeight = 1
            return
    cap = 465 if ws.page_setup.orientation == "landscape" else 690
    used = height(1, head)
    for i in range(count):
        row = first + step * i
        size = height(row, end if i == count - 1 else row + step - 1)
        if used + size > cap and (i or used > cap * 0.72):
            ws.row_breaks.append(Break(id=pos(row) - 1))
            used = height(head, head) if opts["repeat"] and head else 0
        used += size
    if ws.row_breaks.brk:
        ws.oddFooter.center.text = "Page &P / &N"
        if footer and opts["totals"]:
            ws.oddFooter.right.text = footer
