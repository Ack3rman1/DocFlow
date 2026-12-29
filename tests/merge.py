from qa_order import *

d["items"] = [
    dict(
        d["items"][0],
        item="Device " + str(i),
        model="MODEL" + str(i),
        detail="",
        battery="无",
        qty=str(i + 1),
        unit="13.2",
    )
    for i in range(9)
]
d["expected"] = ""
Path("build/merge-data.json").write_text(json.dumps(d))
for groups in [
    [],
    [dict(ids=[0, 1], main=0, qty="1", name="Device kit", ci=True, pl=True)],
]:
    j = call("new", data=dict(d, bundles=groups))
    print(j["errors"])
    t = call("editorPreview", id=j["id"], rev=j["rev"])["tables"]
    print([(k, len(v), v[:1]) for k, v in t.items()], flush=True)
    assert not j["errors"] and all(len(t[i]) == 9 - len(groups) for i in [0, 1])
original = copy.deepcopy(d["items"])
original[1].update(
    battery="有", detail="Accessory, HS code: 123456, material: metal, purpose: test"
)
bundle = dict(
    ids=[0, 1], main=0, qty="1", name="Device kit", ci=True, pl=True, contract=True
)
boxes = [
    dict(
        pack="纸箱",
        size="12*20*20",
        gross="30",
        net="25",
        quantities=[p["qty"] for p in original],
    )
]
data = dict(d, items=original, bundles=[bundle], cartons=boxes)
job = call("new", data=data)
print(job["errors"])
assert not job["errors"]
assert job["data"]["items"] == original
q = call("editorPreview", id=job["id"], rev=job["rev"])
assert len(q["tables"][0]) == 8 and 1 not in q["tables"]
order = Path(job["dir"])


def sheet(i):
    return xl.load_workbook(order / job["files"][i]).active


assert "material: metal" in next(
    c.value for c in sheet(0)["B"] if "Device kit" in str(c.value)
)
assert "Device 0 × 1" in next(c.value for c in sheet(1)["B"] if "Box 1" in str(c.value))
with zipfile.ZipFile(order / job["files"][3]) as z:
    assert b"Device kit" in z.read("word/document.xml")
assert len(
    [k for k in job["positions"]["报关单"].values() if k.endswith(".hs")]
) == len(original), job["positions"]["报关单"]
print("Detailed boxes, battery, contract, customs OK")
