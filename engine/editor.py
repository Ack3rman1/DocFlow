"""Edit selected Office XML parts only. Preserve drawings, print setup and unrelated runs."""

from documents import *
from difflib import SequenceMatcher
from openpyxl.utils.datetime import to_excel
import posixpath

SPACE = "{http://www.w3.org/XML/1998/namespace}space"
X = oox.q


def ensure(parent, tag, first=False):
    e = parent.find(tag)
    if e is None:
        e = ET.Element(tag)
        parent.insert(0 if first else len(parent), e)
    return e


def rewrite(nodes, value):
    # Assign new characters to the surrounding run, retaining unchanged runs.
    original = "".join(n.text or "" for n in nodes)
    if original == value:
        return
    owners = [i for i, n in enumerate(nodes) for ch in (n.text or "")]
    out = [""] * len(nodes)
    a = b = 0
    for match in SequenceMatcher(
        None, original, value, autojunk=len(value) > 2000
    ).get_matching_blocks():
        if match.b > b:
            owner = owners[min(a, len(owners) - 1)] if owners else 0
            out[owner] += value[b : match.b]
        for i in range(match.a, match.a + match.size):
            out[owners[i]] += original[i]
        a, b = match.a + match.size, match.b + match.size
    for e, s in zip(nodes, out):
        e.text = s
        e.set(SPACE, "preserve")


def style_run(prop, change, word):
    q = wq if word else X
    val = wq("val") if word else "val"
    if "font" in change:
        font = ensure(prop, q("rFonts" if word else "rFont"), True)
        if word:
            font.attrib.clear()
            for k in ("ascii", "hAnsi", "cs", "eastAsia"):
                font.set(q(k), change["font"])
        else:
            font.set("val", change["font"])
    if "size" in change:
        ensure(prop, q("sz")).set(
            val, str(round(change["size"] * 2)) if word else str(change["size"])
        )
    if "bold" in change:
        ensure(prop, q("b")).set(val, "1" if change["bold"] else "0")


def word_document(src, dst, edits):
    part = "word/document.xml"
    with ZipFile(src) as z:
        root = xml(z.read(part))
    pars = list(root.iter(wq("p")))
    q = wq
    for ref, change in edits.items():
        p = pars[int(ref[2:]) - 1]
        if "text" in change:
            nodes = list(p.iter(q("t")))
            if not nodes:
                raise ValueError("此段没有可编辑的文字")
            for br in list(p.iter(q("br"))):
                if br.get(q("type"), "textWrapping") == "textWrapping":
                    br.getparent().remove(br)
            rewrite(nodes, change["text"])
            for n in nodes:
                lines = (n.text or "").split("\n")
                n.text = lines[0]
                for line in lines[1:]:
                    br = ET.Element(q("br"))
                    n.addnext(br)
                    n = ET.Element(q("t"), {SPACE: "preserve"})
                    br.addnext(n)
                    n.text = line
        if set(change) & {"font", "bold", "size"}:
            for r in p.iter(q("r")):
                if r.find(q("t")) is not None:
                    style_run(ensure(r, q("rPr"), True), change, True)
        pp = ensure(p, q("pPr"), True)
        if "align" in change:
            ensure(pp, q("jc")).set(q("val"), change["align"])
        if "height" in change:
            sp = ensure(pp, q("spacing"))
            sp.set(q("line"), str(round(change["height"] * 20)))
            sp.set(q("lineRule"), "exact")
            ensure(pp, q("snapToGrid")).set(q("val"), "0")
        if "border" in change:
            parent = p.getparent()
            if parent.tag == q("tc"):
                bd = ensure(ensure(parent, q("tcPr"), True), q("tcBorders"))
            else:
                bd = ensure(pp, q("pBdr"))
            for side in ("top", "left", "bottom", "right"):
                edge = ensure(bd, q(side))
                edge.set(q("val"), "single" if change["border"] else "nil")
                edge.set(q("sz"), "6")
                edge.set(q("color"), "000000")
    zipchange(src, dst, {part: dump(root)})


def add_style(parent, element):
    idx = len(parent)
    parent.append(element)
    parent.set("count", str(idx + 1))
    return str(idx)


def excel_style(styles, c, change):
    xfs = styles.find(X("cellXfs"))
    xf = deepcopy(xfs[int(c.get("s", "0"))])
    if set(change) & {"font", "bold", "size"}:
        fonts = styles.find(X("fonts"))
        font = deepcopy(fonts[int(xf.get("fontId", "0"))])
        if "font" in change:
            ensure(font, X("name")).set("val", change["font"])
            if font.find(X("scheme")) is not None:
                font.remove(font.find(X("scheme")))
        style_run(font, {k: v for k, v in change.items() if k != "font"}, False)
        xf.set("fontId", add_style(fonts, font))
        xf.set("applyFont", "1")
    if change.get("wrap"):
        ensure(xf, X("alignment"), True).set("wrapText", "1")
        xf.set("applyAlignment", "1")
    if "align" in change:
        ensure(xf, X("alignment"), True).set("horizontal", change["align"])
        xf.set("applyAlignment", "1")
    if "border" in change:
        borders = styles.find(X("borders"))
        border = deepcopy(borders[int(xf.get("borderId", "0"))])
        for side in ("left", "right", "top", "bottom"):
            edge = ensure(border, X(side))
            edge.clear()
            if change["border"]:
                edge.set("style", "thin")
                ET.SubElement(edge, X("color"), rgb="FF000000")
        xf.set("borderId", add_style(borders, border))
        xf.set("applyBorder", "1")
    c.set("s", add_style(xfs, xf))


def excel_document(src, dst, edits, values, options, locks):
    measured = {}
    if options["auto"]:
        wb = xl.load_workbook(src)
        fixed = set()
        for ref in set(locks) | set(edits):
            name, _, addr = ref.rpartition("!")
            ws = wb[name] if name else wb.worksheets[0]
            cell = ws[addr]
            ch = edits.get(ref, {})
            key = (name, cell.row)
            if ref in locks or "height" in ch:
                fixed.add(key)
            if set(ch) & {"font", "bold", "size", "text"} and cell.data_type not in (
                "f",
                "n",
                "d",
            ):
                ft = copy(cell.font)
                ft.name = ch.get("font", ft.name)
                ft.sz = ch.get("size", ft.sz)
                ft.b = ch.get("bold", ft.b)
                cell.font = ft
                if "text" in ch:
                    cell.value = ch["text"]
                    cell.data_type = "s"
                measured[key] = ws
        measured = {
            k: layout.fit(ws, k[1], options)
            for k, ws in measured.items()
            if k not in fixed
        }
    mods = {}
    with ZipFile(src) as z:
        book = xml(z.read("xl/workbook.xml"))
        rel = {
            r.get("Id"): r.get("Target")
            for r in xml(z.read("xl/_rels/workbook.xml.rels"))
        }
        parts = {}
        for i, s in enumerate(book.find(X("sheets"))):
            target = rel[s.get("{" + oox.R + "}id")]
            parts[s.get("name") if i else ""] = posixpath.normpath(
                posixpath.join("xl", target)
            ).lstrip("/")
        styles = xml(z.read("xl/styles.xml"))
        shared = None
        sheets = {}
        for ref, change in edits.items():
            name, _, addr = ref.rpartition("!")
            part = parts[name]
            if part not in sheets:
                sheets[part] = xml(z.read(part))
            sheet = sheets[part]
            c = sheet.find(f".//{X('c')}[@r='{addr}']")
            if c is None:
                raise ValueError("找不到原单元格，请刷新")
            row = c.getparent()
            key = (name, int(row.get("r")))
            if key in measured:
                row.set("ht", str(measured[key]))
                row.set("customHeight", "1")
                change = dict(change, wrap=True)
            if "height" in change:
                row.set("ht", str(change["height"]))
                row.set("customHeight", "1")
            if "border" in change:
                areas = sheet.find(X("mergeCells"))
                if areas is not None:
                    for area in areas:
                        if area.get("ref", "").split(":")[0] != addr:
                            continue
                        rg = xl.worksheet.cell_range.CellRange(area.get("ref"))
                        for other in sheet.iter(X("c")):
                            if other is not c and other.get("r") in rg:
                                excel_style(styles, other, {"border": change["border"]})
            if set(change) & {"bold", "font", "size", "align", "border", "wrap"}:
                excel_style(styles, c, change)
            if not set(change) & {"text", "font", "size", "bold"}:
                continue
            t = c.get("t", "n")
            if c.find(X("f")) is not None:
                if "text" in change:
                    raise ValueError("公式由模板计算，请修改常规模式中的源数据")
                continue
            val = c.find(X("v"))
            if t == "n" and val is not None and val.text:
                if "text" in change:
                    v = change["text"].strip()
                    if not v:
                        c.remove(val)
                    elif re.fullmatch(r"\d{4}-\d\d-\d\d", values[ref][0]):
                        date1904 = book.find(X("workbookPr"))
                        epoch = (
                            xl.utils.datetime.MAC_EPOCH
                            if date1904 is not None
                            and date1904.get("date1904") in ("1", "true")
                            else xl.utils.datetime.WINDOWS_EPOCH
                        )
                        val.text = str(to_excel(datetime.fromisoformat(v), epoch))
                    else:
                        try:
                            val.text = str(dec(v.replace(",", "")))
                        except Exception:
                            raise ValueError("数值单元格请填写有效数字")
                continue
            if t == "s":
                if shared is None:
                    shared = xml(z.read("xl/sharedStrings.xml"))
                inline = deepcopy(shared[int(val.text)])
                inline.tag = X("is")
                c.remove(val)
                c.append(inline)
                c.set("t", "inlineStr")
            elif t == "inlineStr":
                inline = ensure(c, X("is"))
            elif "text" in change:
                if val is not None:
                    c.remove(val)
                c.set("t", "inlineStr")
                inline = ensure(c, X("is"))
            else:
                continue
            if "text" in change:
                nodes = list(inline.iter(X("t"))) or [ensure(inline, X("t"))]
                rewrite(nodes, change["text"])
            if set(change) & {"font", "size", "bold"}:
                for r in inline.findall(X("r")):
                    style_run(ensure(r, X("rPr"), True), change, False)
        mods = {part: dump(sheet) for part, sheet in sheets.items()}
        mods["xl/styles.xml"] = dump(styles)
    zipchange(src, dst, mods)


def change_file(src, dst, edits, values, options=None, locks=()):
    for ref, change in edits.items():
        if (
            ref not in values
            or not change
            or set(change)
            - {"text", "font", "size", "align", "bold", "height", "border"}
        ):
            raise ValueError("请重新选择要修改的位置")
        if "align" in change and change["align"] not in ("left", "center", "right"):
            raise ValueError("请选择对齐方式")
        for key, low, high in (("size", 5, 96), ("height", 5, 400)):
            if key in change and not low <= change[key] <= high:
                raise ValueError("请检查字号或行高")
        if "text" in change and len(change["text"]) > 32767:
            raise ValueError("文字过长")
    if src.suffix.lower() == ".docx":
        word_document(src, dst, edits)
    else:
        excel_document(src, dst, edits, values, layout.settings(options), locks)
