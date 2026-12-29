from qa_order import *


def checkpdf(j):
    total = service.pretty(fixture["expected"])
    contract = Path(j["dir"]) / j["files"][3]
    original = contract.read_bytes()
    p = call("preview", id=j["id"])
    assert contract.read_bytes() == original
    print("PDF", p["pages"], p["printers"], flush=True)
    for i, f in enumerate(p["files"]):
        t = " ".join(
            " ".join(p.extract_text() for p in pypdf.PdfReader(f).pages).split()
        )
        if i == 0:
            assert (
                "Freight cost" in t and total in t.replace(",", "") and "SAY CNY" in t
            ), t[-600:]
        if i == 1:
            assert "TWO CARTONS" in t and "material" not in t, t[-500:]
        if i == 2:
            assert total + "CNY" in t and fixture["fee"] + "/3" in t, t[-540:]
        if i == 3:
            assert total in t and "CNY" in t, t[-460:]
            assert p["pages"][i] == 1 and "Delivery Time" in t
            assert t.replace(" ", "").count("SIGN&STAMP") == 2


def check_contract_breaks(j):
    # Work on an isolated QA order. Preserve both natural and manual page breaks.
    src = Path(j["dir"]) / j["files"][3]
    part = "word/document.xml"
    q = service.wq
    with zipfile.ZipFile(src) as z:
        doc = service.xml(z.read(part))
    body = doc.find(q("body"))
    end = body.find(q("sectPr"))
    for i in range(52):
        para = E.Element(q("p"))
        E.SubElement(E.SubElement(para, q("r")), q("t")).text = f"Remark-{i:02d}"
        end.addprevious(para)
    last = E.Element(q("p"))
    run = E.SubElement(last, q("r"))
    E.SubElement(run, q("br"), {q("type"): "page"})
    E.SubElement(run, q("t")).text = "Final-Appendix"
    end.addprevious(last)
    tmp = root / "long.docx"
    service.zipchange(src, tmp, {part: service.dump(doc)})
    tmp.replace(src)
    original = src.read_bytes()
    p = call("preview", id=j["id"])
    assert src.read_bytes() == original
    pages = [page.extract_text() for page in pypdf.PdfReader(p["files"][3]).pages]
    assert len(pages) >= 3 and "Remark-51" in pages[-2]
    assert "Final-Appendix" in pages[-1] and "Remark-" not in pages[-1]
    assert "".join(pages).count("Remark-") == 52
    print("Multi-page contract", len(pages))


checkpdf(j)


def must_reject(op, message, **args):
    try:
        call(op, **args)
    except ValueError as e:
        assert message in str(e), str(e)
    else:
        raise AssertionError(f"{op} should have been rejected")


draft = dict(id=j["id"], rev=j["rev"])
must_reject("deleteDraft", "版本已更新", id=j["id"], rev="stale")
files = [Path(j["dir"]) / name for name in j["files"]] + list(
    map(Path, j["sourceFiles"])
)
before = [service.sha(p) for p in files]
next_number = call("home")["next"]
assert call("deleteDraft", **draft)
home = call("home")
assert home["jobs"] == [] and home["deleted"][0]["id"] == j["id"]
assert home["next"] == j["number"]
assert call("prepare", data=copy.deepcopy(d))["next"] == j["number"]
for op in ["open", "archive", "preview", "revise", "deleteDraft"]:
    must_reject(op, "已删除", **draft)
assert call("restoreDraft", **draft)
assert call("home")["deleted"] == []
assert call("home")["next"] == next_number
assert call("open", id=j["id"])["number"] == j["number"]
assert before == [service.sha(p) for p in files]
print("Draft deletion, number release and recovery OK")
f = Path(j["dir"]) / j["files"][0]
w = xl.load_workbook(f, rich_text=True)
s = w.active
cell = next(c for c in s["B"] if "HS code" in str(c.value))
align = copy.copy(cell.alignment)
align.horizontal = "center"
cell.alignment = align
w.save(f)
poll = call("poll", id=j["id"], rev=j["rev"])
print("changed", len(poll["changes"]))
assert len(poll["changes"]) == 1 and poll["changes"][0]["auto"]
try:
    call("archive", id=j["id"], rev=j["rev"])
    raise AssertionError()
except ValueError:
    pass
call(
    "decide", id=j["id"], ids=[poll["changes"][0]["id"]], mode="永久保存", scope="项目"
)
j2 = call("new", data=copy.deepcopy(d))
check_contract_breaks(j2)
assert (
    xl.load_workbook(Path(j2["dir"]) / j2["files"][0])
    .active[cell.coordinate]
    .alignment.horizontal
    == "center"
)
j = call("archive", id=j["id"], rev=j["rev"])
must_reject("deleteDraft", "已归档", id=j["id"], rev=j["rev"])
must_reject("restoreDraft", "已归档", id=j["id"], rev=j["rev"])
assert Path(j["archive"]).is_dir()
assert len(list(Path(j["archive"]).iterdir())) == 4
# Deleting a middle draft releases its number, even with later drafts.
later = call("new", data=copy.deepcopy(d))
old = dict(id=j2["id"], rev=j2["rev"])
old_files = [Path(j2["dir"]) / name for name in j2["files"]]
hashes = [service.sha(p) for p in old_files]
assert call("deleteDraft", **old)
assert call("home")["next"] == j2["number"]
replacement = call("new", data=copy.deepcopy(d))
assert replacement["number"] == j2["number"] and not replacement["errors"]
assert replacement["id"] != j2["id"]
conflict = call("restoreDraft", **old)
assert conflict["conflict"] and conflict["next"] == call("home")["next"]
must_reject("open", "已删除", **old)
competing = call("new", data=copy.deepcopy(d))
assert competing["number"] == conflict["next"]
retry = call("restoreDraft", **old, confirmedNumber=conflict["next"])
assert retry["conflict"] and retry["next"] != conflict["next"]
assert (
    call("restoreDraft", **old, confirmedNumber=retry["next"])["number"]
    == retry["next"]
)
restored = call("open", id=j2["id"])
assert not restored["errors"] and restored["rev"] != j2["rev"]
assert restored["date"] == retry["date"] and restored["number"] == retry["next"]
assert all(retry["next"].replace("/", "-") in f for f in restored["files"])
assert [service.sha(p) for p in old_files] == hashes
active = call("home")["jobs"]
assert len({job["number"] for job in active}) == len(active)
print("Number reuse, conflict handling, old files and new revision OK")
d.update(fee="0", term="FOB", expected="", tel="无电话", addr="INDIA")
d["items"][0].update(battery="无", detail="")
for n in (1, 2, 5):
    d["items"] = [copy.deepcopy(d["items"][0]) for i in range(n)]
    r = call("new", data=copy.deepcopy(d))
    assert len(r["files"]) == 3 and not r["errors"], r["errors"]
    s = xl.load_workbook(Path(r["dir"]) / r["files"][2]).active
    assert (
        s["X16"].value is None
        and s["C" + str(23 + 3 * (n - 1))].value == d["items"][0]["hs"]
    )
    if n == 5:
        assert s["D38"].value
    print("FOB", n, r["number"])
d["items"][0]["battery"] = "有"
d.update(fee="315", term="CFR")
r = call("new", data=copy.deepcopy(d))
assert not r["errors"], r["errors"]
print("multi cfr", r["number"])
data = copy.deepcopy(d)
data["tel"] = "123123"
r = call("revise", id=r["id"], data=data)
assert r["changes"][0]["field"] == "tel"
call("decide", id=r["id"], ids=[r["changes"][0]["id"]], scope="客户", mode="永久保存")
assert call("extract", inputs=inputs)["data"]["tel"] == "123123"
w = xl.Workbook()
s = w.active
s["A1"] = "公司"
s["A1"].font = xl.styles.Font(color="FF0000")
s["B1"] = "不变"
w.save(root / "abc.xlsx")
p = call("project", name="合同", color="红色", inputs=[attach(root / "abc.xlsx")])
assert p["keys"] == ["公司"]
r = call("new", project=p["id"], data={"name": "abc", "values": {"公司": "Example"}})
s = xl.load_workbook(Path(r["dir"]) / r["files"][0]).active
assert s["A1"].value == "Example" and s["B1"].value == "不变"
call(
    "catalog",
    row=dict(name="Test", addr="Road", tel="003", country="UK"),
    kind="customer",
)
assert call("home")["customers"][-1]["tel"] == "003"
print("PASS")
