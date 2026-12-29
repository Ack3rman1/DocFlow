from qa_order import *

op = call("templateOpen", project="export")
o = op["options"]
for i in [1, 5, 10, 20]:
    files = call(
        "templateTest", project="export", options=o, n=i, long=i > 1, free=i % 2 == 1
    )
    print(i, [f["pages"] for f in files])
    for f in files:
        pages = [p.extract_text() for p in pypdf.PdfReader(f["path"]).pages]
        if "发票" in f["file"]:
            assert ("Freight cost" in "".join(pages)) == (i % 2 == 0)
            assert all("DESCRIPTION" in pg for pg in pages), [pg[:180] for pg in pages]
        if "合同" in f["file"]:
            assert pages[-1].replace(" ", "").count("SIGN&STAMP") == 2
        if "报关单" in f["file"]:
            assert "".join(pages).count("试填仪器") == i
        if i == 1:
            assert len(pages) == 1
assert not call("home")["next"].startswith("TEST")
call("templateSave", project="export", options=dict(o, item=1), version=0)
try:
    call("new", data=dict(d, items=d["items"] * 6, expected=""))
except ValueError as e:
    assert "超过" in str(e)
else:
    raise AssertionError()
hist = call("templateOpen", project="export")["history"]
assert len(hist) == 2
call("templateSave", project="export", options=hist[0]["options"], version=len(hist))
f = root / "custom.xlsx"
w = xl.Workbook()
s = w.active
s.append(["Address"])
s.append(["Title", "Qty", "Price", "Amount"])
s.append(["Product", "Qty", "Price", "=B3*C3"])
s.append(["Freight"])
s.append(["Total", None, None, "=SUM(D3:D3)"])
s.column_dimensions["A"].width = 34
s.print_area = "A1:D5"
for ref in ["A1", "A3", "B3", "C3", "A4"]:
    s[ref].font = xl.styles.Font(color="FF0000", size=12)
w.save(f)
cfg = call("project", draft=True, name="Custom", color="红色", inputs=[attach(f)])
opts = cfg["options"]
pid = cfg["cfg"]["id"]
assert [*opts["roles"].values()] == ["address", "item", "condition"]
call("templateSave", project=pid, options=opts, version=0)
job = call(
    "new",
    project=pid,
    data=dict(
        name="Example",
        values=dict(
            Address="a\nb\nc\nd\ne\nf",
            Product="A\nB\nC",
            Qty="1\n2\n3",
            Price="100\n200\n300",
            Freight="",
        ),
    ),
)
s = xl.load_workbook(service.paths(job)[0]).active
print(s["D11"].value, s["D10"].value, s.print_area)
assert (
    s["D11"].value == "=SUM(D8:D10)"
    and s["D10"].value == "=B10*C10"
    and s["B9"].value == 2
)
print("PASS")
f = root / "multi.xlsx"
w = xl.Workbook()
s = w.active
for i in range(1, 5):
    s.append([f"地址{i}"])
s.append(["Product", "Amount"])
for i in range(1, 6):
    s.append([f"商品{i}", f"金额{i}"])
s.append(["Total", "=SUM(B6:B10)"])
for row in [1, 2, 3, 4, 6, 7, 8, 9, 10]:
    for c in s[row]:
        if c.value:
            c.font = xl.styles.Font(color="FF0000")
w.save(f)
cfg = call("project", draft=True, name="Multi", color="红色", inputs=[attach(f)])
opts = cfg["options"]
pid = cfg["cfg"]["id"]
print(opts["roles"])
assert list(opts["roles"].values()).count("spare") == 7
call("templateSave", project=pid, options=opts, version=0)
job = call(
    "new",
    project=pid,
    data=dict(
        name="Example",
        values={"地址1": "a\nb\nc\nd\ne\nf", "商品1": "A\nB\nC", "金额1": "1\n2\n3"},
    ),
)
s = xl.load_workbook(service.paths(job)[0]).active
assert (
    s["B11"].value == "=SUM(B8:B10)" and s["A6"].value == "f" and s["A10"].value == "C"
), list(s.values)
print("Repeated placeholders PASS")
