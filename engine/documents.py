import layout
from pathlib import Path
import openpyxl as xl
from openpyxl.styles import Side, Border
from copy import copy, deepcopy
from datetime import datetime, date
from decimal import Decimal as D, ROUND_HALF_UP
from zipfile import ZipFile, ZIP_DEFLATED
import re, math, hashlib
import oox
from lxml import etree as ET
from num2words import num2words

FONT = "Times New Roman"
FILES = ["发票模版.xlsx", "箱单模版.xlsx", "报关单模板.xlsx", "中文合同海关模版.docx"]
KIND = ["发票", "箱单", "报关单", "中文合同"]


def safe(s):
    return re.sub(r'[\x00-\x1f/\\:*?"<>|]', "-", str(s)).strip(". ")[:70] or "未命名"


def dec(x):
    d = D(str(x or 0))
    if not d.is_finite() or abs(d) > D("1e13"):
        raise ValueError("数值超出范围")
    return d


def cash(x):
    return dec(x).quantize(D(".01"), rounding=ROUND_HALF_UP)


def pretty(x):
    return format(dec(x).normalize(), "f")


def words(x):
    n = int(x)
    t = num2words(n, lang="en").replace(",", "").upper()
    frac = int((x - n) * 100)
    return t + (f" AND {frac:02}/100" if frac else "")


def numbers(d):
    vals = [cash(dec(p["qty"]) * dec(p["unit"])) for p in d["items"]]
    fee = cash(d["fee"])
    rem = fee
    total = sum(vals)
    allocated = []
    for v in vals[:-1]:
        part = fee * v / total if total else D(0)
        step = D(
            100 if part >= 100 else 10 if part >= 10 else 1 if part >= 1 else ".01"
        )
        share = max(
            D(0),
            min(
                rem, ((v + part) / step).quantize(1, rounding=ROUND_HALF_UP) * step - v
            ),
        )
        allocated.append(v + share)
        rem -= share
    allocated.append(vals[-1] + rem)
    assert sum(allocated) == total + fee
    return vals, allocated, total + fee


def packing_rows(d):
    cartons = d.get("cartons")
    if not cartons:
        return d["items"]
    if len(cartons) > 1000:
        raise ValueError("装箱明细不能超过 1000 箱")
    totals = [0] * len(d["items"])
    rows = []
    for i, box in enumerate(cartons, 1):
        title = f"第 {i} 箱"
        quantities = box["quantities"]
        if len(quantities) != len(totals):
            raise ValueError("商品已变化，请重新核对装箱")
        names = []
        count = 0
        for n, (raw, p) in enumerate(zip(quantities, d["items"])):
            q = dec(raw)
            if q < 0 or q % 1:
                raise ValueError(title + "的装箱数量须为非负整数")
            if q:
                count += int(q)
                totals[n] += int(q)
                names.append(f'{p["item"]} × {int(q)}')
        if not count:
            raise ValueError(title + "没有商品，请分配数量或删除空箱")
        if not dec(box["gross"]) >= dec(box["net"]) > 0:
            raise ValueError(title + "的毛重须不小于净重，两者均须大于零")
        size = re.sub(r"\s*[*×xX]\s*", "*", box["size"].strip()).removesuffix("cm")
        if not box.get("pack") or not size:
            raise ValueError(title + "请补充包装和尺寸")
        rows.append(
            dict(
                item=f"Box {i}: " + "\n".join(names),
                qty=str(count),
                gross=box["gross"],
                net=box["net"],
                size=size,
                cases="1",
                pack=box["pack"],
            )
        )
    for i, (q, p) in enumerate(zip(totals, d["items"]), 1):
        if dec(p["qty"]) != q:
            raise ValueError(f'商品 {i} 装箱数量 {q} 与订单数量 {p["qty"]} 不一致')
    return rows


def summed(d, k):
    if d.get("cartons") and k in ("cases", "net", "gross"):
        return sum(dec(p[k]) for p in packing_rows(d))
    if all(str(p.get(k, "")).strip() for p in d["items"]):
        return sum(dec(p[k]) for p in d["items"])


def describe(p):
    if p["battery"] != "有":
        return p["item"]
    return (
        p.get("detail", "").strip()
        or f"{p['item']}, HS code: {p.get('shortHS') or p['hs']}, material: {p['material']}, purpose: {p['purpose']}"
    )


def display_items(d, doc):
    source = d["items"]
    amounts = numbers(d)[0]
    rows = {
        i: dict(p, _ref=f"items.{i}", _ids=[i], _amount=amounts[i])
        for i, p in enumerate(source)
    }
    used = set()
    for index, b in enumerate(d.get("bundles", [])):
        ids = sorted(b["ids"])
        if (
            len(set(ids)) != len(ids)
            or len(ids) < 2
            or used.intersection(ids)
            or b["main"] not in ids
            or ids[0] < 0
            or ids[-1] >= len(source)
        ):
            raise ValueError("合并的商品已变化或重复，请重新选择")
        used.update(ids)
        if not b.get({"发票": "ci", "箱单": "pl", "中文合同": "contract"}[doc]) or (
            doc == "箱单" and d.get("cartons")
        ):
            continue
        parts = [source[i] for i in ids]
        qty = dec(b["qty"])
        name = b["name"].strip()
        if qty <= 0 or qty % 1 or not name or name.startswith("="):
            raise ValueError("请填写合并品名和有效数量")
        amount = sum(amounts[i] for i in ids)
        price = (amount / qty).quantize(D(".000001"), rounding=ROUND_HALF_UP)
        if doc == "发票" and cash(qty * price) != amount:
            raise ValueError("合并单价保留六位后与总额不符，请调整数量")
        notes = [describe(p) for p in parts if p["battery"] == "有"]
        sizes = [
            p["size"] + "cm" + ("*" + str(p["cases"]) if dec(p["cases"]) > 1 else "")
            for p in parts
            if p["size"]
        ]
        row = dict(
            source[b["main"]],
            item=name,
            qty=str(qty),
            unit=format(price, "f"),
            _ref=f"bundles.{index}",
            _ids=ids,
            _amount=amount,
            _sizes="\n".join(sizes),
            battery="有" if notes else "无",
            detail="\n".join([name] + notes),
            zh="、".join(dict.fromkeys(p["zh"] for p in parts if p.get("zh"))),
        )
        for k in ("net", "gross"):
            total = summed(dict(items=parts), k)
            row[k] = "" if total is None else str(total)
        rows[ids[0]] = row
        for i in ids[1:]:
            del rows[i]
    return list(rows.values())


def packing_total(d, k):
    if k == "qty" and d.get("bundles") and not d.get("cartons"):
        return summed(dict(items=display_items(d, "箱单")), k)
    return summed(d, k)


def fields(d):
    for p in d["items"]:
        p["size"] = re.sub(r"\s*[*×xX]\s*", "*", p["size"].strip()).removesuffix("cm")
        p["hs"] = p["hs"].strip()
    if not d.get("term"):
        d["term"] = "CFR" if dec(d["fee"]) else "FOB"


def issues(d):
    errors = []
    if not d.get("name") or not d.get("country"):
        errors.append("补充客户和国家")
    if not d["addr"].strip():
        errors.append("补充客户地址")
    if not d["tel"].strip():
        errors.append("请确认电话，确实没有请填“无电话”")
    if d["currency"] not in ("CNY", "USD"):
        errors.append("仅支持 CNY 或 USD")
    if (
        d["term"] == "FOB"
        and dec(d["fee"]) != 0
        or d["term"] == "CFR"
        and not dec(d["fee"])
        or dec(d["fee"]) < 0
    ):
        errors.append("请核对运费和成交方式")
    if str(d["fee"]).strip() == "" or cash(d["fee"]) != dec(d["fee"]):
        errors.append("请确认运费，最多两位小数")
    for i, p in enumerate(d["items"]):
        a = f"商品 {i+1} · "
        if not all(p.get(k, "").strip() for k in ("zh", "item", "model")):
            errors.append(a + "补全品名与型号")
        if not re.fullmatch(r"\d{10}", p["hs"]):
            errors.append(a + "HS 编码需为 10 位数字")
        if dec(p["qty"]) <= 0 or dec(p["qty"]) % 1 or dec(p["unit"]) <= 0:
            errors.append(a + "数量需为正整数，单价需大于零")
        if not d.get("cartons") and (
            dec(p["cases"]) <= 0
            or dec(p["cases"]) % 1
            or not p["pack"]
            or not p["size"]
        ):
            errors.append(a + "补全包装信息")
        if not d.get("cartons") and not (dec(p["gross"]) >= dec(p["net"]) > 0):
            errors.append(a + "毛重不得小于净重，两者均应大于零")
        if p["battery"] not in ("有", "无"):
            errors.append(a + "确认是否带电")
        if p["battery"] == "有":
            if not all(
                re.search(k + r"\s*:?\s*[^,\s:]", describe(p), re.I)
                for k in ["HS code", "material", "purpose"]
            ):
                errors.append(a + "补全带电产品的发票货描")
    if d.get("expected") and cash(d["expected"]) != numbers(d)[2]:
        errors.append("订单总额与 PI 不同，请核对原件")
    return errors


def put(s, ref, v, align="left", bold=False):
    c = s[ref]
    c.value = v
    if isinstance(v, str):
        c.data_type = "s"
    f = copy(c.font)
    f.name = FONT
    f.scheme = None
    f.bold = bold
    f.color = "000000"
    c.font = f
    a = copy(c.alignment)
    a.horizontal = align
    a.vertical = "center"
    a.wrap_text = True
    c.alignment = a


def edge(s, r, cols):
    e = Side(style="thin", color="000000")
    for col in cols:
        s[col + str(r)].border = Border(left=e, right=e, top=e, bottom=e)


def wq(tag):
    return "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}" + tag


def zipchange(src, dst, mods):
    with ZipFile(src) as z, ZipFile(dst, "w", ZIP_DEFLATED) as out:
        for n in z.namelist():
            out.writestr(n, mods[n] if n in mods else z.read(n))


def xml(b):
    return ET.fromstring(b, ET.XMLParser(resolve_entities=False, no_network=True))


def dump(n):
    return ET.tostring(n, encoding="UTF-8", xml_declaration=True, standalone=True)


def compact_contract(root, table, mode):
    if mode == "template":
        return
    q = wq
    # Estimate wrapped lines in the product column (180 pt) and allow for signatures.
    cells = [row.find(q("tc")) for row in table.findall(q("tr"))[1:-2]]
    lines = sum(
        sum(
            max(1, math.ceil(sum(2 if ord(c) > 127 else 1 for c in line) / 31))
            for line in "".join(x.text or "" for x in cell.iter(q("t"))).split("\n")
        )
        for cell in cells
    )
    if lines <= 5 and mode == "smart":
        return
    margin = root.find(".//" + q("pgMar"))
    if margin is not None:
        for attr in ("top", "bottom"):
            margin.set(q(attr), str(min(int(margin.get(q(attr), "1440")), 660)))

    def ensure(parent, key, first=False):
        el = parent.find(q(key))
        if el is None:
            el = ET.Element(q(key))
            parent.insert(0 if first else len(parent), el)
        return el

    size = 21 if lines <= 14 else 19 if lines <= 21 else 18
    if mode == "force" and lines > 22:
        size = max(4, min(18, int(1150 / (lines + 32))))
    for p in root.iter(q("p")):
        if any(
            next(p.iter(q(k)), None) is not None for k in ("drawing", "object", "pict")
        ):
            continue
        blank = not any((t.text or "").strip() for t in p.iter(q("t")))
        prop = ensure(p, "pPr", True)
        ensure(prop, "snapToGrid").set(q("val"), "0")
        sp = ensure(prop, "spacing")
        for k in ("before", "after"):
            sp.set(q(k), "0")
        sp.set(q("lineRule"), "exact" if blank else "auto")
        sp.set(q("line"), str(190 if lines <= 14 else 85) if blank else "240")
        if not blank and size < 21:
            for r in p.iter(q("r")):
                styles = ensure(r, "rPr", True)
                for k in ("sz", "szCs"):
                    el = ensure(styles, k)
                    old = int(el.get(q("val"), "21"))
                    el.set(q("val"), str(min(old, size + (2 if old >= 28 else 0))))
    grid = root.find(".//" + q("docGrid"))
    if grid is not None:
        grid.getparent().remove(grid)


def contract(tpl, path, d, amounts, total, opts):
    q = wq
    with ZipFile(tpl) as z:
        root = xml(z.read("word/document.xml"))
    body = root.find(q("body"))
    ps = body.findall(q("p"))
    table = body.find(q("tbl"))
    rows = table.findall(q("tr"))

    def replace(e, v):
        slots = []
        for r in e.iter(q("r")):
            prop = r.find(q("rPr"))
            color = r.find(q("rPr") + "/" + q("color"))
            if color is None or color.get(q("val")) not in ("EE0000", "FF0000"):
                continue
            color.set(q("val"), "000000")
            fonts = prop.find(q("rFonts"))
            if fonts is None:
                fonts = ET.Element(q("rFonts"))
                prop.insert(0, fonts)
            fonts.attrib.clear()
            for k in ["ascii", "hAnsi", "eastAsia", "cs"]:
                fonts.set(q(k), FONT)
            slots += r.findall(q("t"))
        if not slots:
            raise ValueError("合同模板红字位置变化，请检查")
        for i, t in enumerate(slots):
            t.text = str(v) if not i else ""

    for i, v in [
        (2, d["number"]),
        (3, d["date"]),
        (8, d["name"]),
        (9, d["name"]),
        (31, d["name"]),
    ]:
        replace(ps[i], v)
    for t in table.iter(q("t")):
        if t.text and "USD" in t.text:
            t.text = t.text.replace("USD", d["currency"])
    for p, v in zip(d["items"], amounts):
        row = deepcopy(rows[1])
        rows[1].addprevious(row)
        for c, val in zip(
            row.findall(q("tc")), [p["item"] + " " + p["zh"], p["qty"], " " + pretty(v)]
        ):
            replace(c, val)
    table.remove(rows[1])
    for r, v in zip(rows[2:], [d["fee"], total]):
        replace(r.findall(q("tc"))[-1], pretty(v))

    def flag(el, parent, tag):
        prop = el.find(q(parent))
        if prop is None:
            prop = ET.Element(q(parent))
            el.insert(0, prop)
        if prop.find(q(tag)) is None:
            prop.insert(0, ET.Element(q(tag)))

    lines = table.findall(q("tr"))
    if opts["repeat"]:
        flag(lines[0], "trPr", "tblHeader")
    for i, row in enumerate(lines):
        flag(row, "trPr", "cantSplit")
        if opts["auto"] and 0 < i <= len(amounts):
            for ht in row.iter(q("trHeight")):
                ht.set(q("hRule"), "atLeast")
        if i == 0 or len(amounts) <= i < len(lines) - 1:
            for para in row.iter(q("p")):
                flag(para, "pPr", "keepNext")
    for para in ps[26:-1]:
        flag(para, "pPr", "keepNext")
    compact_contract(root, table, opts["pageMode"])
    zipchange(tpl, path, {"word/document.xml": dump(root)})


def grow(s, n):
    if n <= 3:
        return
    extra = (n - 3) * 3
    mm = [copy(m) for m in s.merged_cells.ranges if m.min_row >= 29]
    for m in mm:
        if m.min_row >= 32:
            s.unmerge_cells(str(m))
    old = s.max_row
    for r in range(old, 31, -1):
        s.row_dimensions[r + extra].height = s.row_dimensions[r].height
    s.insert_rows(32, extra)
    for delta in range(3, extra + 1, 3):
        for r in range(29, 32):
            s.row_dimensions[r + delta].height = s.row_dimensions[r].height
            for c in s[r]:
                t = s.cell(r + delta, c.column)
                t.value = c.value
                t._style = copy(c._style)
        for m in mm:
            if m.min_row < 32 or delta == extra:
                k = copy(m)
                k.shift(row_shift=delta)
                s.merge_cells(str(k))


def generate(tpl, base, d, rules=(), options=None):
    opts = layout.settings(options)
    if d.get("printLayout"):
        opts = layout.settings(
            dict(opts, pageMode=d["printLayout"]["mode"], onePage=False)
        )
    oox.BASE = base
    oox.TPL = tpl
    stage = base / "stage"
    stage.mkdir(parents=True, exist_ok=True)
    out = base / "final"
    out.mkdir(exist_ok=True)
    suffix = (
        "_"
        + safe(d["number"])
        + "_"
        + safe(d["pi"] or d["name"].split()[0] + d["date"].replace("-", ""))
    )
    cur = d["currency"]
    items = d["items"]
    n = len(items)
    fee = cash(d["fee"])
    if not n:
        raise ValueError("请至少添加一种商品")
    layout.check(opts, "item", n)
    vals, alloc, total = numbers(d)
    packed = packing_rows(d)
    layout.check(opts, "item", len(packed))
    pack = list(dict.fromkeys(p["pack"] for p in packed if p["pack"]))
    boxes = summed(d, "cases")
    addr = [v.strip() for v in d["addr"].splitlines() if v.strip()] or [""]
    layout.check(opts, "address", len(addr))
    na = max(len(addr), (opts["address"] or 4) if opts["keepAddress"] else 0)
    da = max(0, na - 4)
    meta = {}
    dt = datetime.fromisoformat(d["date"])

    def mapped(name, source, key, kind="value"):
        meta[name][source] = [key, kind]

    for idx in [0, 1, 2]:
        detailed = idx == 1 and bool(d.get("cartons"))
        items = (
            packed
            if detailed
            else display_items(d, KIND[idx]) if idx < 2 else d["items"]
        )
        n = len(items)
        ni = max(n, (opts["item"] or 5) if opts["keepItems"] else 0)
        di = max(0, ni - 5)
        shift = da + di
        name = KIND[idx]
        meta[name] = {}
        source = FILES[idx]
        file = name + suffix + ".xlsx"
        w = xl.load_workbook(tpl / source, rich_text=True)
        s = w.active
        deleted = set()
        rich = {}
        origins = {}
        moves = []
        if idx < 2:
            inv = idx == 0
            start = 9 if inv else 8
            first = start + 9
            fr = 23 + shift
            tr = (24 if inv else 22) + shift
            foot = 27 + shift
            if "公司" not in str(s["B" + str(start)].value) or "产品" not in str(
                s["B" + str(first)].value
            ):
                raise ValueError("模板位置已改变，请先确认字段")
            moves = [(start + 13, di), (start + 4, da)]
            for after, inc in moves:
                if inc:
                    layout.resize(s, after, inc + 1)
            first += da
            for j, v in enumerate([d["name"]] + addr + [""] * (na - len(addr))):
                put(s, "B" + str(start + j), v, bold=j == 0)
            put(s, "G" + str(start), d["number"])
            put(s, "G" + str(start + 2), dt)
            s["G" + str(start + 2)].number_format = "[$-409]d-mmm-yy"
            deleted.update(range(start + 1 + na, start + 5))
            # 日期与编号在地址行右侧，删除地址行时保留右侧标签和日期。
            if start + 2 in deleted:
                for col in "FG":
                    old = s[col + str(start + 2)]
                    new = s[col + str(start + 1)]
                    new.value = old.value
                    new._style = copy(old._style)
                deleted.discard(start + 1)
            tel = start + 5 + da
            origins[f"B{tel}"] = f"B{start+5}"
            origins[f"A{foot}"] = "A27"
            if d["tel"] == "无电话":
                deleted.add(tel)
            else:
                rich["B" + str(tel)] = {"电话": d["tel"]}
            deleted.update(range(first + ni, first + 5))
            for r in range(first + n, first + ni):
                for col in ("BEFG" if inv else "BDEFG"):
                    s[f"{col}{r}"].value = None
                edge(s, r, "ABEFG" if inv else "ABDEFG")

            def pos(r):
                return r - sum(t < r for t in deleted)

            mapped(name, "B" + str(start), "name")
            if tel not in deleted:
                mapped(name, "B" + str(pos(tel)), "tel", "tel")
            for j in range(len(addr)):
                mapped(name, "B" + str(start + 1 + j), "addr." + str(j))
            edge(s, first - 1, "ABEFG" if inv else "ABDEFG")
            for j, p in enumerate(items):
                r = first + j
                desc = describe(p) if inv else p["item"]
                put(s, "B" + str(r), desc)
                size = (
                    p["size"]
                    + ("cm" if p["size"] else "")
                    + (("*" + str(p["cases"])) if dec(p["cases"]) > 1 else "")
                )
                size = p.get("_sizes", size)
                values = (
                    [p["qty"], p["unit"], p["_amount"]]
                    if inv
                    else [p["qty"], p["gross"], p["net"], size]
                )
                for col, v in zip("EFG" if inv else "DEFG", values):
                    put(
                        s,
                        col + str(r),
                        None if v == "" else v if col == "G" and not inv else dec(v),
                        "center",
                    )
                edge(s, r, "ABEFG" if inv else "ABDEFG")
                for col, k in zip(
                    "BEF" if inv else "BDEFG",
                    (
                        ["detail" if p["battery"] == "有" else "item", "qty", "unit"]
                        if inv
                        else ["item", "qty", "gross", "net", "size"]
                    ),
                ):
                    mapped(
                        name,
                        col + str(pos(r)),
                        f"cartons.{j}.{k}" if detailed else p["_ref"] + "." + k,
                        "size" if k == "size" else "value",
                    )
            if inv:
                if fee:
                    put(s, f"G{fr}", fee, "center")
                    mapped(name, "G" + str(pos(fr)), "fee")
                else:
                    deleted.add(fr)
                for r in (fr, tr):
                    c = s["A" + str(r)]
                    f = copy(c.font)
                    f.bold = r == tr
                    c.font = f
                    a = copy(c.alignment)
                    a.horizontal = "right"
                    c.alignment = a
                    edge(s, r, "AG")
                put(s, f"G{tr}", total, "center", True)
                for r in range(first, tr + 1):
                    for col in ("FG" if r < fr else "G"):
                        s[col + str(r)].number_format = (
                            ('"$"' if cur == "USD" else '"' + cur + ' "')
                            + "#,##0.00"
                            + ("####" if col == "F" else "")
                        )
                rich[f"A{foot}"] = {
                    "大写英文总计价格": words(total),
                    "SAY U.S. DOLLARS ": (
                        "SAY U.S. DOLLARS " if cur == "USD" else "SAY " + cur + " "
                    ),
                }
            else:
                for col, k in zip("DEF", ["qty", "gross", "net"]):
                    put(s, col + str(tr), packing_total(d, k), "center", True)
                edge(s, tr, "ADEFG")
                f = copy(s[f"A{tr}"].font)
                f.bold = True
                s[f"A{tr}"].font = f
                noun = {"纸箱": "CARTON", "木箱": "WOODEN CASE"}
                label = (
                    (noun.get(pack[0], pack[0]) + ("S" if boxes != 1 else ""))
                    if len(pack) == 1
                    else "PACKAGES"
                )
                rich[f"A{foot}"] = {
                    "总箱子数量(英文大写)": words(boxes) if boxes else "",
                    "WOODEN CASE/CARTON": label,
                }
            if not inv:
                deleted.update([tr + 3, tr + 4])
            for col in "ABCDEFG":
                s[col + str(foot)].border = Border()
            s.row_dimensions[foot].height = max(32, s.row_dimensions[foot].height or 0)
            limit = "G" + str(pos(foot + int(inv)))
            for rule in rules:
                if rule.get("doc") != name or not rule.get("attr"):
                    continue
                for ref, (k, _) in meta[name].items():
                    if rule["scope"] == "产品" and k.startswith("items."):
                        if (
                            k.split(".")[-1] != rule["field"].split(".")[-1]
                            or d["items"][int(k.split(".")[1])]["model"]
                            != rule["match"]
                        ):
                            continue
                    elif k != rule["field"]:
                        continue
                    orig = next(
                        (
                            r
                            for r in range(start, tr + 1)
                            if r not in deleted and pos(r) == int(ref[1:])
                        ),
                        None,
                    )
                    if orig:
                        style_rule(s[ref[0] + str(orig)], rule)
            resolved = {}
            for ref, subs in rich.items():
                resolved[ref] = str(s[ref].value)
                for key, val in subs.items():
                    resolved[ref] = resolved[ref].replace(key, str(val))
            for r in [*range(start, tel + 1), *range(first - 1, tr + 1), foot]:
                if r not in deleted:
                    layout.fit(
                        s,
                        r,
                        opts,
                        override=resolved,
                        minimum=(
                            32 if r == foot else 22 if first <= r < first + ni else 0
                        ),
                    )
            layout.paginate(
                s,
                opts,
                first,
                ni,
                foot + int(inv),
                deleted,
                footer=(
                    f"Total {cur} {pretty(total)}"
                    if inv
                    else f"Total {pretty(boxes)} packages"
                ),
            )
        else:
            if s["C23"].value != "HS code":
                raise ValueError("报关单模板字段位置有变")
            grow(s, n)
            for key, v in dict(
                B10=d["name"],
                J14=d["trade"] or d["country"],
                P14=d["country"],
                B16="、".join(pack),
                J16=boxes,
                L16=summed(d, "gross"),
                P16=summed(d, "net"),
                U16=d["term"],
                X16=f"{cur}/{pretty(fee)}/3" if fee else None,
            ).items():
                put(s, key, v)
            for k, v in {
                "B10": "name",
                "P14": "country",
                "J14": "trade",
                "U16": "term",
            }.items():
                mapped(name, k, v)
            for r, cols in [
                (10, ["B"]),
                (14, ["J", "P"]),
                (16, ["B", "J", "L", "P", "U", "X"]),
            ]:
                layout.fit(s, r, opts, cols)
            for j in range(max(3, n)):
                r = 23 + 3 * j
                if j >= n:
                    for cell in s[r]:
                        if cell.value is not None:
                            cell.value = None
                    continue
                p = items[j]
                for col, v in zip(
                    ["C", "E", "P", "T", "Y"],
                    [
                        p["hs"],
                        p["zh"],
                        str(p["qty"]) + p["uom"],
                        pretty(alloc[j]) + cur,
                        d["country"],
                    ],
                ):
                    put(s, col + str(r), v, "center")
                mapped(name, f"C{r}", f"items.{j}.hs")
                mapped(name, f"E{r}", f"items.{j}.zh")
                layout.fit(s, r, opts, ["C", "E", "P", "T", "Y"])
            layout.paginate(
                s,
                dict(
                    opts,
                    onePage=opts["onePage"]
                    or (
                        n <= 3
                        and sum(s.row_dimensions[i].height or 15 for i in range(1, 36))
                        < 555
                    ),
                ),
                23,
                max(3, n),
                35 + 3 * max(0, n - 3),
                step=3,
            )
            limit = "AJ" + str(35 + 3 * max(0, n - 3))
        w.save(stage / file)
        oox.process(
            source,
            file,
            deleted,
            s.title,
            limit,
            rich,
            FONT,
            origins,
            moves,
            use_margins=opts["pageMode"] == "smart",
        )
    if any(p["battery"] == "有" for p in items):
        contract_items = display_items(d, "中文合同")
        contract(
            tpl / FILES[3],
            out / (KIND[3] + suffix + ".docx"),
            dict(d, items=contract_items),
            [p["_amount"] for p in contract_items],
            total,
            opts,
        )
    return meta


def style_rule(c, r):
    attr, v = r["attr"], r["v"]
    if attr == "对齐":
        a = copy(c.alignment)
        a.horizontal = v or None
        c.alignment = a
    elif attr in ("字体", "粗体", "字号"):
        f = copy(c.font)
        setattr(f, {"字体": "name", "粗体": "bold", "字号": "size"}[attr], v)
        c.font = f
