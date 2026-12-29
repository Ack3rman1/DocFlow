from pathlib import Path
import os, sys, json, shutil, tempfile, base64, subprocess, copy, zipfile
import openpyxl as xl
import pypdf
from lxml import etree as E

src = Path.home() / ".codex/skills/export-customs-docs"
root = Path(tempfile.mkdtemp(prefix="DocFlowQA-"))
tpl = root / "skill/assets/templates"
tpl.mkdir(parents=True)
for p in (src / "assets/templates").glob("*.*x*"):
    if p.suffix in [".docx", ".xlsx"]:
        shutil.copy2(p, tpl)
os.environ.update(
    DOCFLOW_ROOT=str(root / "data"),
    DOCFLOW_SKILL=str(root / "skill"),
    DOCFLOW_ARCHIVE=str(root / "archive"),
)
sys.path.insert(0, "engine")
import service


def call(op, **kw):
    data = {"op": op, **kw}
    if "--bundle" in sys.argv:
        r = subprocess.run(
            ["dist/DocFlow.app/Contents/Resources/docflow-engine/docflow-engine"],
            input=json.dumps(data),
            capture_output=True,
            text=True,
        )
        response = json.loads(r.stdout)
        if "error" in response:
            raise ValueError(response["error"])
        return response.get("result")
    return service.dispatch(data)


def attach(f):
    return call("upload", name=f.name, base64=base64.b64encode(f.read_bytes()).decode())


print(root, flush=True)
fixture = json.loads(Path("qa.local.json").read_text())
pi = Path(fixture["pi"])
inputs = [attach(pi)]
d = call("extract", inputs=inputs)["data"]
assert (
    d["items"][0]["gross"] == fixture["gross"]
    and d["expected"] == fixture["expected"]
    and d["tel"]
)
print("extracted", d["items"][0]["model"])
j = call("new", data=copy.deepcopy(d), inputs=inputs)
assert not j["errors"] and len(j["files"]) == 4, j["errors"]
