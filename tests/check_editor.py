from qa_order import *


def peek(j, **args):
    return call("editorPreview", id=j["id"], rev=j["rev"], **args)


def commit(j, r):
    return call("editorSave", id=j["id"], rev=j["rev"], token=r["token"])


def once(j):
    return call(
        "decide",
        id=j["id"],
        ids=[x["id"] for x in j["changes"] if not x.get("mode")],
        mode="仅本次",
    )


def history(j, way):
    return call("editorHistory", id=j["id"], rev=j["rev"], direction=way)


r = peek(j)
assert r["pages"] == [1] * 4
print("preview", len(r["cells"][0]), r["files"][0])
original = Path(j["dir"]) / j["files"][0]
checksum = service.sha(original)
data = copy.deepcopy(j["data"])
data["name"] = "New QA Trading"
data["addr"] = "Updated Address"
r = peek(j, data=data)
assert not r.get("previewError") and not r["errors"], r.get("errors")
assert call("open", id=j["id"])["title"] == j["title"]
k = commit(j, r)
assert k["title"] == data["name"] and len(k["changes"]) >= 2
for name in k["files"]:
    assert data["name"] in service.extract(Path(k["dir"]) / name)
assert service.sha(original) == checksum
k = once(k)
back = history(k, "undo")
assert back["title"] == j["title"]
k = history(back, "redo")
assert k["title"] == data["name"]
print("linked and undo OK")
contractRef = next(x for x in r["cells"][3] if "Within" in x["text"])
patches = {
    k["files"][0]: {
        "B9": {
            "bold": False,
            "align": "center",
            "size": 15,
            "font": "Arial",
            "border": True,
            "height": 38,
        }
    },
    k["files"][3]: {
        contractRef["ref"]: {
            "text": "Within 3 weeks 3 周",
            "font": "Arial",
            "align": "right",
            "size": 11,
            "bold": True,
            "height": 19,
            "border": True,
        }
    },
}
r = peek(k, patches=patches)
print("local preview", r.get("previewError"), r["pages"])
saved = commit(k, r)
w = xl.load_workbook(Path(saved["dir"]) / saved["files"][0], rich_text=True)
c = w.active["B9"]
assert (
    c.font.name == "Arial"
    and c.font.sz == 15
    and not c.font.bold
    and c.alignment.horizontal == "center"
)
assert w.active.row_dimensions[9].height == 38 and c.border.top.style == "thin"
with zipfile.ZipFile(Path(saved["dir"]) / saved["files"][0]) as z:
    assert any("drawing" in f for f in z.namelist())
assert "Within 3 weeks" in service.extract(Path(saved["dir"]) / saved["files"][3])
assert "Within 3 weeks" in pypdf.PdfReader(r["files"][3]).pages[0].extract_text()
r2 = call("preview", id=saved["id"])
assert r2["hash"] == [service.sha(Path(f)) for f in r2["files"]]
saved = once(saved)
data["tel"] = "987654"
r = peek(saved, data=data)
assert not r["errors"], r["errors"]
restored = commit(saved, r)
assert "Within 3 weeks" in service.extract(Path(restored["dir"]) / restored["files"][3])
assert (
    xl.load_workbook(Path(restored["dir"]) / restored["files"][0])
    .active["B9"]
    .font.name
    == "Arial"
)
restored = once(restored)
arch = call("archive", id=restored["id"], rev=restored["rev"])
try:
    peek(arch, data=data)
    raise AssertionError()
except ValueError:
    pass
print("PASS")
