from qa_order import *


def attempt(fn, msg):
    try:
        fn()
    except ValueError as e:
        assert msg in str(e), str(e)
    else:
        raise AssertionError(msg)


data = copy.deepcopy(d)
x = data["items"][0]
x.update(qty="2", unit="50")
data["items"].append(dict(x, model="TEST2", item="Accessory", qty="1"))
data.update(
    expected="",
    cartons=[
        dict(quantities=["1", "1"], gross="7.5", net="6", size="30x40x50", pack="纸箱"),
        dict(quantities=["1", ""], gross="5", net="4", size="40*50*60", pack="木箱"),
    ],
)
job = call("new", data=copy.deepcopy(data))
assert not job["errors"], job["errors"]


def sheet(prefix):
    return xl.load_workbook(next(Path(job["dir"]).glob(prefix + "*.xlsx"))).active


s = sheet("报关单")
assert [s[k].value for k in ("J16", "L16", "P16")] == [2, 12.5, 10]
assert any(
    "Accessory" in str(c.value) and "Box 1" in str(c.value) for c in sheet("箱单")["B"]
)
reused = call("reuse", id=job["id"])
assert (
    not reused.get("number")
    and not reused.get("cartons")
    and not reused["items"][0]["qty"]
)
assert (
    call("reuse", id=job["id"], trade=True, packing=True)["cartons"] == data["cartons"]
)
data["cartons"][0]["quantities"][0] = "2"
attempt(lambda: call("new", data=data), "装箱数量")
print("packing + reuse PASS")
csv = root / "table.csv"
csv.write_text("银行,账号\nBank A,00123\n")
lib = call("libraryImport", file=attach(csv))
lib = call("librarySave", library=lib)
assert lib["rows"][0][1] == "00123"


def make(n):
    w = xl.Workbook()
    s = w.active
    s["A1"] = "Header"
    s[f"B{n}"] = "账号"
    s[f"B{n}"].font = xl.styles.Font(color="FF0000")
    f = root / "Test.xlsx"
    w.save(f)
    return attach(f)


draft = call("project", draft=True, name="Test", inputs=[make(2)], color=["全部"])
pid = draft["cfg"]["id"]
slot = draft["areas"][0]["slots"][0]["id"]
opts = draft["options"]
opts["bindings"][slot] = dict(key="收款账号", source=lib["id"] + ".c1")
call("templateSave", project=pid, version=0, options=opts)
old = call("new", project=pid, data=dict(name="Example", values={"收款账号": "00123"}))
updated = call("templateUpdate", project=pid, target="Test.xlsx", file=make(4))
assert updated["report"][0]["status"] == "移动", updated["report"]
assert list(updated["options"]["bindings"].values())[0] == opts["bindings"][slot]
new = call(
    "templateSave", project=updated["cfg"]["id"], version=0, options=updated["options"]
)
assert new["id"] == pid
job = call("new", project=pid, data=dict(name="Example", values={"收款账号": "00555"}))
assert sheet("Test")["B4"].value == "00555"
job = call("revise", id=old["id"], data=dict(name="Old", values={"收款账号": "00333"}))
assert sheet("Test")["B2"].value == "00333"
print("custom libraries + template revisions PASS")
hist = call("templateOpen", project=pid)["history"]
assert hist[1]["different"]
draft = call("templateRestore", project=pid, index=1, version=len(hist))
call("templateSave", project=draft["cfg"]["id"], options=draft["options"], version=0)
job = call("new", project=pid, data=dict(name="Example", values={"收款账号": "00124"}))
assert sheet("Test")["B2"].value == "00124"
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

sent = []


class Local(BaseHTTPRequestHandler):
    def do_POST(self):
        msg = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        sent.append(json.loads(msg["messages"][1]["content"]))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(
            json.dumps(
                {
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {"0": "customer.name", "1": "unknown"}
                                )
                            }
                        }
                    ]
                }
            ).encode()
        )


with HTTPServer(("127.0.0.1", 0), Local) as server:
    thread = Thread(target=server.handle_request, daemon=True)
    thread.start()
    response = call(
        "templateModel",
        project=pid,
        bindingsOnly=True,
        requested=[slot],
        api={
            "model": "local-test",
            "url": "http://127.0.0.1:" + str(server.server_port),
        },
    )
    thread.join(2)
    assert response == {slot: "customer.name"} and sent == [[{"i": 0, "label": "账号"}]]
print("Restore and mock AI transport PASS")

split = copy.deepcopy(d)
split["items"][0].update(qty="6", unit="10")
split.update(
    expected="",
    cartons=[
        dict(quantities=["1"], gross="3", net="2", size="10*20*30", pack="纸箱")
        for i in range(6)
    ],
)
job = call("new", data=split)
assert not job["errors"], job["errors"]
assert sheet("报关单")["J16"].value == 6
assert sum(str(c.value).startswith("Box ") for c in sheet("箱单")["B"]) == 6
assert sum("Box " in str(c.value) for c in sheet("发票")["B"]) == 0
assert all(call("preview", id=job["id"])["pages"])
print("single SKU split across six cartons PASS")
