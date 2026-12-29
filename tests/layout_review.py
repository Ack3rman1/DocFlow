from qa_order import *

data = copy.deepcopy(d)
data.update(
    expected="",
    addr="\n".join("Test Address " + str(n) for n in range(1, 9)),
    items=[dict(data["items"][0], item=f"Sample {i}", detail="") for i in range(8)],
)
r = call("editorPreview", id=j["id"], rev=j["rev"], data=data)
assert not r.get("previewError") and not r["errors"], r.get("errors")
k = call("editorSave", id=j["id"], rev=j["rev"], token=r["token"])
for f in service.paths(k)[:2]:
    s = xl.load_workbook(f).active
    assert all(
        any(c.value == line for c in s["B"]) for line in data["addr"].splitlines()
    )
    assert sum("Sample" in str(c.value) for c in s["B"]) == 8
print("8 lines 8 items saved")
src = service.paths(k)[0]
target = root / "test.xlsx"
service.editor.change_file(
    src,
    target,
    {"B10": {"text": "Long text for auto wrap and font size " * 4, "size": 18}},
    service.snap(src),
)
sh = xl.load_workbook(target).active
assert sh.row_dimensions[10].height > 70 and sh["B10"].alignment.wrap_text
print("auto height", sh.row_dimensions[10].height)
q = service.wq
with zipfile.ZipFile(tpl / service.FILES[3]) as z:
    doc = service.xml(z.read("word/document.xml"))
body = doc.find(q("body"))
table = body.find(q("tbl"))
for el in list(body):
    if el is not table and el.tag != q("sectPr"):
        body.remove(el)
for tr in table.findall(q("tr"))[2:]:
    table.remove(tr)
for field, tc in zip(
    ["商品名称", "数量", "金额"], table.findall(q("tr"))[1].findall(q("tc"))
):
    for n, run in enumerate(tc.iter(q("t"))):
        run.text = field if n == 0 else ""
f = root / "表格.docx"
service.zipchange(tpl / service.FILES[3], f, {"word/document.xml": service.dump(doc)})
cfg = call("project", draft=True, name="表格", inputs=[attach(f)], color="红色")
pid = cfg["cfg"]["id"]
print(cfg["areas"])
opts = cfg["options"]
call("templateSave", project=pid, options=opts, version=0)
job = call(
    "new",
    project=pid,
    data=dict(
        name="Example",
        values={"商品名称": "A\nB\nC", "数量": "1\n2\n3", "金额": "10\n20\n30"},
    ),
)
with zipfile.ZipFile(service.paths(job)[0]) as z:
    doc = service.xml(z.read("word/document.xml"))
assert len(list(doc.iter(q("tr")))) == 4
assert len(list(doc.iter(q("tblHeader")))) == 1
print("Word PASS")
