from qa_order import *

data = copy.deepcopy(d)
data.update(
    addr="1 street\n2 city",
    expected="",
    items=[dict(d["items"][0], detail="", item="Kit", battery="无")],
)
nxt = call("home")["next"]
opt = call("templateOpen", project="export")["options"]
for i, extra in enumerate(
    [
        dict(item=8, address=6, keepAddress=True, keepItems=True, minimum=25),
        dict(onePage=True, repeat=False),
        dict(totals=True),
        dict(minimum=30, auto=False),
    ]
):
    version = len(call("templateOpen", project="export")["history"])
    call("templateSave", project="export", options=dict(opt, **extra), version=version)
    if i in (1, 2):
        data["items"] = [
            dict(
                data["items"][0],
                item="Long product name with extra information " + str(n),
            )
            for n in range(20)
        ]
    else:
        data["items"] = data["items"][:1]
    j = call("new", data=copy.deepcopy(data))
    assert not j["errors"], j["errors"]
    s = xl.load_workbook(service.paths(j)[0]).active
    if i == 0:
        assert (
            s["B20"].value == "Kit"
            and s["B16"].value
            and s["B27"].value is None
            and s["A29"].value.strip() == "TOTAL"
        )
        assert s.row_dimensions[9].height >= 25
    if i == 1:
        assert s.print_title_rows is None and s.page_setup.fitToHeight == 1
        assert all(len(pypdf.PdfReader(f).pages) == 1 for f in service.preview(j))
    if i == 2:
        assert "Total" in s.oddFooter.right.text
        for pg in pypdf.PdfReader(service.preview(j)[0]).pages:
            assert "Total CNY" in pg.extract_text()
    if i == 3:
        assert s.row_dimensions[9].height < 30
    print("PASS", i)
raw = (
    "To: Co.\n"
    + "\n".join("address " + str(i) for i in range(7))
    + "\nUnit Price\nTotal"
)
assert len(call("extract", note=raw)["data"]["addr"].splitlines()) == 7
print("Input PASS")
