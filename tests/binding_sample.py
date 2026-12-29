"""Produce disposable Office fixtures without touching the template library."""

from pathlib import Path
from zipfile import ZipFile
import sys, openpyxl as xl
from openpyxl.styles import Font
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont

folder = Path(sys.argv[1])
w = xl.Workbook()
s = w.active
s.title = "Invoice"
s.append(["买方", "公司"])
s.append(["买方 / 收件人", "地址", "地址"])
s.append(["品名", "型号", "数量"])
for cell, rgb in [
    ("B1", "FF0000"),
    ("B2", "FF0000"),
    ("C2", "0000FF"),
    ("A3", "FF9900"),
    ("B3", "0070C0"),
    ("C3", "00B050"),
]:
    s[cell].font = Font(color=rgb)
for col in "ABC":
    s.column_dimensions[col].width = 23
s["A4"] = CellRichText("电话 ", TextBlock(InlineFont(color="734FAB"), "电话"))
if "--rules" in sys.argv:
    for ref, label in {
        "D3": "单价",
        "E3": "金额",
        "A5": "运费",
        "A6": "合计",
        "A7": "制单日期",
        "A8": "业务编号",
    }.items():
        s[ref] = label
        s[ref].font = Font(color="FF0000")
    s.column_dimensions["A"].width = 44
w.save(folder / "Invoice.xlsx")
base = (
    Path.home()
    / ".codex/skills/export-customs-docs/assets/templates/中文合同海关模版.docx"
)
doc = """<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:r><w:t>采购方</w:t></w:r><w:r><w:rPr><w:color w:val="EE0000"/></w:rPr><w:t>Buyer</w:t></w:r></w:p>
<w:p><w:r><w:rPr><w:color w:val="0070C0"/></w:rPr><w:t>Model</w:t></w:r></w:p>
<w:p><w:r><w:rPr><w:color w:val="008000"/></w:rPr><w:t>说明</w:t></w:r></w:p>
<w:sectPr/></w:body></w:document>"""
with ZipFile(base) as z, ZipFile(folder / "Contract.docx", "w") as out:
    for n in z.namelist():
        out.writestr(n, doc if n == "word/document.xml" else z.read(n))
