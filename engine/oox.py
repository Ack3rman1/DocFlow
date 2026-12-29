"""Preserve template runs/drawings and physically remove unused rows.

Artifact Tool authors values, formulas and formatting. Its documented public
surface does not expose row deletion or mixed-color text runs, so these narrow
operations are applied directly to the XLSX package after its export.
"""

from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from copy import deepcopy
import re
from lxml import etree as E

BASE = TPL = None
M = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
P = "http://schemas.openxmlformats.org/package/2006/relationships"
X = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"
CT = "http://schemas.openxmlformats.org/package/2006/content-types"
NS = {"m": M, "r": R, "p": P, "x": X}


def q(tag):
    return f"{{{M}}}{tag}"


def xml(b):
    return E.fromstring(b)


def dump(el):
    return E.tostring(el, xml_declaration=True, encoding="UTF-8", standalone=True)


def make_rich(source, ref, replacements, input_font):
    sheet = xml(source["xl/worksheets/sheet1.xml"])
    cell = sheet.xpath(f'.//m:c[@r="{ref}"]', namespaces=NS)[0]
    shared = xml(source["xl/sharedStrings.xml"])
    si = shared[int(cell.find(q("v")).text)]
    styles = xml(source["xl/styles.xml"])
    xf = styles.find(q("cellXfs"))[int(cell.get("s", "0"))]
    font = styles.find(q("fonts"))[int(xf.get("fontId", "0"))]
    default_name = font.find(q("name")).get("val")
    default_size = font.find(q("sz")).get("val")
    result = E.Element(q("is"))
    for run in si.findall(q("r")):
        run = deepcopy(run)
        prop = run.find(q("rPr"))
        t = run.find(q("t"))
        color = prop.find(q("color")) if prop is not None else None
        red = color is not None and color.get("rgb", "").upper()[-6:] in (
            "FF0000",
            "EE0000",
        )
        if prop is None:
            prop = E.Element(q("rPr"))
            run.insert(0, prop)
        if red:
            text = t.text or ""
            for token, value in replacements.items():
                text = text.replace(token, value)
            if any(token in text for token in replacements):
                raise ValueError("Unreplaced red placeholder")
            t.text = text
            for old in list(prop):
                if E.QName(old).localname in ("color", "rFont", "charset", "family"):
                    prop.remove(old)
            E.SubElement(prop, q("color"), rgb="FF000000")
            E.SubElement(prop, q("rFont"), val=input_font)
            E.SubElement(prop, q("family"), val="2")
        else:
            if (
                ref == "A27"
                and t.text == "SAY U.S. DOLLARS "
                and "SAY U.S. DOLLARS " in replacements
            ):
                t.text = replacements["SAY U.S. DOLLARS "]
            # Runs without a font inherit the original template font, not the
            # Arial font that was applied to the replacement cell.
            if prop.find(q("rFont")) is None:
                E.SubElement(prop, q("rFont"), val=default_name)
            if prop.find(q("sz")) is None:
                E.SubElement(prop, q("sz"), val=default_size)
        result.append(run)
    return result


def process(
    template,
    filename,
    deleted,
    sheet_name,
    print_end,
    rich,
    input_font="Times New Roman",
    origins=None,
    moves=(),
    use_margins=False,
):
    with ZipFile(TPL / template) as z:
        source = {name: z.read(name) for name in z.namelist()}
    with ZipFile(BASE / "stage" / filename) as z:
        package = {name: z.read(name) for name in z.namelist()}
    sh = xml(package["xl/worksheets/sheet1.xml"])
    for ref, replace in rich.items():
        cell = sh.xpath(f'.//m:c[@r="{ref}"]', namespaces=NS)[0]
        for child in list(cell):
            if E.QName(child).localname in ("v", "is", "f"):
                cell.remove(child)
        cell.set("t", "inlineStr")
        cell.append(
            make_rich(source, (origins or {}).get(ref, ref), replace, input_font)
        )

    def rowmap(n):
        return n - sum(d <= n for d in deleted)

    def refmap(ref):
        return re.sub(
            r"(\$?[A-Z]{1,3})(\$?)(\d+)",
            lambda m: f"{m[1]}{m[2]}{rowmap(int(m[3]))}",
            ref,
        )

    data = sh.find(q("sheetData"))
    for row in list(data):
        old = int(row.get("r"))
        if old in deleted:
            data.remove(row)
            continue
        row.set("r", str(rowmap(old)))
        for cell in row:
            cell.set("r", refmap(cell.get("r")))
            formula = cell.find(q("f"))
            if formula is not None and formula.text:
                formula.text = refmap(formula.text)
    merges = sh.find(q("mergeCells"))
    if merges is not None:
        for merge in list(merges):
            old = merge.get("ref")
            rows = [int(x) for x in re.findall(r"\d+", old)]
            if all(r in deleted for r in range(min(rows), max(rows) + 1)):
                merges.remove(merge)
            else:
                merge.set("ref", refmap(old))
        merges.set("count", str(len(merges)))
    dimension = sh.find(q("dimension"))
    if dimension is not None:
        dimension.set("ref", f"A1:{print_end}")
    # Retain the template's margins, headers, footers and paper orientation.
    source_sheet = xml(source["xl/worksheets/sheet1.xml"])
    for tag in ["pageMargins", "pageSetup", "headerFooter", "printOptions"]:
        old = sh.find(q(tag))
        if old is not None and (
            tag == "headerFooter" or (tag == "pageMargins" and use_margins)
        ):
            continue
        if old is not None:
            sh.remove(old)
        original = source_sheet.find(q(tag))
        if original is not None:
            el = deepcopy(original)
            if tag == "pageSetup":
                el.attrib.pop(f"{{{R}}}id", None)
                el.set("fitToWidth", "1")
                el.set(
                    "fitToHeight",
                    old.get("fitToHeight", "0") if old is not None else "0",
                )
            sh.append(el)
    sheetpr = sh.find(q("sheetPr"))
    if sheetpr is None:
        sheetpr = E.Element(q("sheetPr"))
        sh.insert(0, sheetpr)
    setuppr = sheetpr.find(q("pageSetUpPr"))
    if setuppr is None:
        setuppr = E.SubElement(sheetpr, q("pageSetUpPr"))
    setuppr.set("fitToPage", "1")
    # Preserve original drawing shapes/images and move their anchors with rows.
    source_drawing = source_sheet.find(q("drawing"))
    if source_drawing is not None:
        relfile = "xl/worksheets/_rels/sheet1.xml.rels"
        rels = (
            xml(package[relfile])
            if relfile in package
            else E.Element(f"{{{P}}}Relationships", nsmap={None: P})
        )
        for rel in list(rels):
            if rel.get("Type", "").endswith("/drawing"):
                rels.remove(rel)
        rel_id = "rIdTemplateDrawing"
        E.SubElement(
            rels,
            f"{{{P}}}Relationship",
            Id=rel_id,
            Type=R + "/drawing",
            Target="../drawings/template_drawing1.xml",
        )
        existing = sh.find(q("drawing"))
        if existing is not None:
            sh.remove(existing)
        E.SubElement(sh, q("drawing"), attrib={f"{{{R}}}id": rel_id})
        draw = xml(source["xl/drawings/drawing1.xml"])
        for el in draw.xpath(".//x:from/x:row | .//x:to/x:row", namespaces=NS):
            anchor = int(el.text) + 1
            el.text = str(
                rowmap(anchor + sum(n for after, n in moves if anchor > after)) - 1
            )
        package["xl/drawings/template_drawing1.xml"] = dump(draw)
        drawing_rels = "xl/drawings/_rels/drawing1.xml.rels"
        if drawing_rels in source:
            package["xl/drawings/_rels/template_drawing1.xml.rels"] = source[
                drawing_rels
            ]
        for path, value in source.items():
            if path.startswith("xl/media/"):
                package[path] = value
        package[relfile] = dump(rels)
        ct = xml(package["[Content_Types].xml"])
        E.SubElement(
            ct,
            f"{{{CT}}}Override",
            PartName="/xl/drawings/template_drawing1.xml",
            ContentType="application/vnd.openxmlformats-officedocument.drawing+xml",
        )
        # A preserved template image needs its original default content type.
        original_ct = xml(source["[Content_Types].xml"])
        current_ext = {
            e.get("Extension") for e in ct if E.QName(e).localname == "Default"
        }
        for el in original_ct:
            if (
                E.QName(el).localname == "Default"
                and el.get("Extension") not in current_ext
            ):
                ct.append(deepcopy(el))
                current_ext.add(el.get("Extension"))
        package["[Content_Types].xml"] = dump(ct)
    # Keep worksheet child order conforming to the OOXML schema.
    order = [
        "sheetPr",
        "dimension",
        "sheetViews",
        "sheetFormatPr",
        "cols",
        "sheetData",
        "sheetCalcPr",
        "sheetProtection",
        "protectedRanges",
        "scenarios",
        "autoFilter",
        "sortState",
        "dataConsolidate",
        "customSheetViews",
        "mergeCells",
        "phoneticPr",
        "conditionalFormatting",
        "dataValidations",
        "hyperlinks",
        "printOptions",
        "pageMargins",
        "pageSetup",
        "headerFooter",
        "rowBreaks",
        "colBreaks",
        "customProperties",
        "cellWatches",
        "ignoredErrors",
        "smartTags",
        "drawing",
        "legacyDrawing",
        "legacyDrawingHF",
        "picture",
        "oleObjects",
        "controls",
        "webPublishItems",
        "tableParts",
        "extLst",
    ]
    sh[:] = sorted(
        list(sh),
        key=lambda e: (
            order.index(E.QName(e).localname)
            if E.QName(e).localname in order
            else len(order)
        ),
    )
    package["xl/worksheets/sheet1.xml"] = dump(sh)
    workbook = xml(package["xl/workbook.xml"])
    defined = workbook.find(q("definedNames"))
    if defined is None:
        defined = E.Element(q("definedNames"))
        calc = workbook.find(q("calcPr"))
        workbook.insert(
            list(workbook).index(calc) if calc is not None else len(workbook), defined
        )
    for el in list(defined):
        if el.get("name") == "_xlnm.Print_Area":
            defined.remove(el)
    col, rr = re.match(r"([A-Z]+)(\d+)", print_end).groups()
    E.SubElement(
        defined, q("definedName"), name="_xlnm.Print_Area", localSheetId="0"
    ).text = f"'{sheet_name}'!$A$1:${col}${rr}"
    package["xl/workbook.xml"] = dump(workbook)
    final = BASE / "final"
    final.mkdir(exist_ok=True)
    dest = final / filename
    with ZipFile(dest, "w", compression=ZIP_DEFLATED) as z:
        for path, value in package.items():
            z.writestr(path, value)
    return dest
