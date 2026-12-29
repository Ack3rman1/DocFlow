const { chromium } = require("playwright"),
  fs = require("fs"),
  path = require("path"),
  { execFileSync } = require("child_process"),
  assert = require("assert");
fs.mkdirSync("build", { recursive: true });
execFileSync("swiftc", [
  "-swift-version",
  "5",
  "tests/main.swift",
  "native/PdfPage.swift",
  "-o",
  "build/readpage",
]);
const work = fs.mkdtempSync("/tmp/df-flow-"),
  env = {
    ...process.env,
    DOCFLOW_SKILL: work + "/skill",
    DOCFLOW_ARCHIVE: work + "/archive",
    DOCFLOW_ROOT: work + "/data",
  };
fs.mkdirSync(work + "/skill/assets/templates", { recursive: true });
let templates =
  process.env.HOME + "/.codex/skills/export-customs-docs/assets/templates/";
for (let n of fs.readdirSync(templates))
  if (/\.(xlsx|docx)$/.test(n))
    fs.copyFileSync(templates + n, work + "/skill/assets/templates/" + n);
const engine = (args) => {
  let res = JSON.parse(
    execFileSync(
      process.env.DF_TEST_ENGINE || ".venv/bin/python",
      process.env.DF_TEST_ENGINE ? [] : ["engine/service.py"],
      {
        env,
        input: JSON.stringify(args),
        maxBuffer: 1024 * 1024 * 10,
      },
    ),
  );
  if (res.error) throw Error(res.error);
  return res.result;
};
(async () => {
  let p,
    b = await chromium.launch({ channel: "chrome" });
  try {
    p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    p.setDefaultTimeout(14000);
    p.on("pageerror", (e) => console.error(e));
    let errors = [],
      opened = [],
      last;
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await p.exposeFunction("worker", async (a) => {
      console.log(a.op);
      switch (a.op) {
        case "panel":
        case "unsaved":
        case "watch":
          return true;
        case "office":
          opened.push(a.path);
          return true;
        case "print":
          throw Error("Print blocked");
        case "editorPage":
          return JSON.parse(
            execFileSync("build/readpage", [a.path, String(a.page)], {
              maxBuffer: 16000000,
            }),
          );
        case "thumb":
          return (
            "data:image/png;base64," + fs.readFileSync("folder.png", "base64")
          );
        default:
          const res = engine(a);
          if (a.op === "new")
            await p.evaluate((v) => (window.__jobId = v), res);
          return res;
      }
    });
    await p.addInitScript(
      () =>
        (window.webkit = {
          messageHandlers: {
            docflow: { postMessage: (a) => window.worker(a) },
          },
        }),
    );
    await p.goto(
      require("url").pathToFileURL(process.cwd() + "/build/workspace.html")
        .href,
    );
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const label = (name) => p.getByLabel(name, { exact: true }).first();
    const slot = (pos) =>
      p.locator(".mapRow button").filter({ hasText: pos }).first();
    const bind = async (pos, src) => {
      await slot(pos).click();
      await label("数据来源").selectOption(src);
    };
    const rules = !!process.env.DF_RULES;
    execFileSync(".venv/bin/python", [
      "tests/binding_sample.py",
      work,
      ...(rules ? ["--rules"] : []),
    ]);
    await click("新建项目");
    await p.locator(".modal label input").first().fill("绑定测试");
    await p
      .locator(".modal input[type=file]")
      .setInputFiles([work + "/Invoice.xlsx", work + "/Contract.docx"]);
    await click("识别并配置");
    await slot("B1").waitFor();
    assert.equal(await p.locator(".mapRow button").count(), rules ? 13 : 7);
    assert((await slot("C2").textContent()).includes("地址 · 2"));
    await p
      .getByRole("button", { name: "客户名称", exact: true })
      .dragTo(slot("B1"));
    assert((await slot("B1").textContent()).includes("客户名称"));
    await bind("B2", "customer.addr");
    await slot("C2").click();
    await label("填写名称").fill("收件人地址");
    await bind("A3", "product.zh");
    await bind("B3", "product.model");
    await bind("A4", "customer.tel");
    await p.screenshot({ path: "build/binding-board.png" });
    await click("Contract.docx");
    await slot("Buyer").click();
    await label("共用字段").selectOption("客户名称");
    await click("拆分为独立填写");
    assert.equal(await label("数据来源").inputValue(), "");
    await bind("Buyer", "customer.name");
    await label("段落 2").selectOption("item");
    await bind("Model", "product.model");
    await bind("说明", "ignore");
    await click("下一步");
    if (rules) {
      const add = (key) => label("添加计算规则").selectOption(key);
      await add("金额");
      await label("金额第一项").selectOption("数量");
      await label("金额第二项").selectOption("单价");
      await add("合计");
      await label("合计第一项").selectOption("金额");
      await add("制单日期");
      await label("制单日期生成方式").selectOption("date");
      await add("业务编号");
      await label("业务编号生成方式").selectOption("number");
      await p.getByPlaceholder("编号前缀").fill("INV-");
      await label("添加显示条件").selectOption(
        "Invoice.xlsx|Invoice · 第 5 行",
      );
      await label("条件字段").selectOption("运费");
      await label("判断方式").selectOption("gt");
      await p.getByPlaceholder("比较值").fill("0");
      for (const input of await p.getByPlaceholder("分组名称").all())
        await input.fill("整单商品");
      await p.screenshot({ path: "build/p2-rules.png" });
    }
    await click("下一步");
    if (rules) {
      await click("批量试填检查");
      await p
        .locator(".sampleRuns button")
        .first()
        .waitFor({ timeout: 120000 });
      assert.equal(await p.locator(".sampleRuns button").count(), 8);
      console.log(await p.locator(".sampleRuns").innerText());
      assert.equal(await p.locator(".sampleRuns button:disabled").count(), 0);
      await p.screenshot({ path: "build/p2-batch.png" });
    } else await click("生成样张");
    await click("保存设置");
    await p.locator(".mapBoard").waitFor({ state: "detached" });
    await p.locator(".modal").waitFor({ state: "detached" });
    const state = engine({ op: "home" }),
      cfg = state.projects.find((o) => o.name === "绑定测试");
    assert(cfg.keys.includes("收件人地址") && cfg.keys.includes("客户地址"));
    assert.equal(cfg.keys.length, rules ? 13 : 7);
    const saved = engine({ op: "templateOpen", project: cfg.id });
    assert.deepEqual(saved.options.bindings, cfg.layout.bindings);
    await click("生成资料");
    await label("选择客户库").selectOption("0");
    await label("选择产品库").selectOption("0");
    await label("追加产品库").selectOption("1");
    await p.locator('label:has-text("收件人地址") textarea').fill("SECOND");
    await p.locator('label:has-text("数量") textarea').fill("1\n2");
    if (rules) {
      await p
        .locator('label:has-text("单价") textarea:not([readonly])')
        .first()
        .fill("1.25\n4");
      await p.locator('label:has-text("运费") input').first().fill("0");
      await p.waitForFunction(() =>
        Array.from(document.querySelectorAll("input[readonly]")).some(
          (x) => x.value === "9.25",
        ),
      );
    }
    await click("生成草稿并审查");
    await p.waitForFunction(() => window.__jobId, {}, { timeout: 15000 });
    const job = await p.evaluate(() => window.__jobId);
    assert(!job.errors.length, job.errors);
    assert.equal(job.data.values["客户名称"], state.customers[0].name);
    const out = work + "/data/orders/" + job.id + "/" + job.rev + "/final";
    execFileSync(
      ".venv/bin/python",
      [
        "-c",
        `
import sys,json,openpyxl as xl,zipfile
from pathlib import Path
from lxml import etree as E
out=Path(sys.argv[1])
data=json.load(sys.stdin)
s=xl.load_workbook(next(out.glob('*.xlsx'))).active
assert s['B1'].value==data['客户名称']
assert s['B2'].value==data['客户地址'].splitlines()[0]
assert s['C2'].value=='SECOND'
r=2+len(data['客户地址'].splitlines())
assert [s.cell(r+i,2).value for i in range(2)]==data['产品型号'].splitlines()
assert [s.cell(r+i,3).value for i in range(2)]==[1,2]
assert s.cell(r+2,1).value=='电话 '+data['客户电话']
with zipfile.ZipFile(next(out.glob('*.docx'))) as z:
 doc=E.fromstring(z.read('word/document.xml'))
 assert [t.text for t in doc.iter('{*}t')]==['采购方',data['客户名称'],*data['产品型号'].splitlines(),'说明']
`,
        out,
      ],
      { input: JSON.stringify(job.data.values) },
    );
    if (rules) {
      const vals = job.data.values;
      assert.equal(vals["合计"], "9.25");
      assert.equal(vals["金额"], "1.25\n8.00");
      assert.equal(vals["业务编号"], "INV-" + job.number);
      assert.equal(vals["制单日期"], job.date);
      assert.equal(job.trace.hidden.length, 1);
      assert(job.data.origins["产品型号"].includes("产品库"));
      const data = structuredClone(job.data);
      data.values["运费"] = "10";
      data.values["数量"] = "2\n3";
      const rerun = engine({
        op: "editorPreview",
        id: job.id,
        rev: job.rev,
        data,
      });
      assert.deepEqual(rerun.errors, []);
      const next = engine({
        op: "editorSave",
        id: job.id,
        rev: job.rev,
        token: rerun.token,
      });
      assert.equal(next.data.values["合计"], "14.50");
      assert.equal(next.trace.hidden.length, 0);
      const dir = work + "/data/orders/" + job.id + "/" + next.rev + "/final";
      execFileSync(".venv/bin/python", [
        "-c",
        `
from pathlib import Path
import sys,openpyxl,zipfile
from lxml import etree as E
p=Path(sys.argv[1])
f=next(p.glob("*.xlsx"));w=openpyxl.load_workbook(f)
assert any(str(c.value)=="10" for c in w.active["A"])
w.active["B1"]="WRONG";w.save(f)
g=next(p.glob("*.docx"))
with zipfile.ZipFile(g) as z:files={n:z.read(n) for n in z.namelist()}
r=E.fromstring(files["word/document.xml"]);list(r.iter("{*}t"))[1].text="CHANGED";files["word/document.xml"]=E.tostring(r)
with zipfile.ZipFile(g,"w") as z:
 for n,b in files.items():z.writestr(n,b)
`,
        dir,
      ]);
      const changed = engine({ op: "open", id: job.id });
      assert(
        changed.errors.some((e) => e.includes("B1") && e.includes("WRONG")),
      );
      assert(
        changed.errors.some(
          (e) => e.includes("段落1") && e.includes("CHANGED"),
        ),
      );
      console.log(
        "Calculation, trace, group, conditional, external edits PASS",
      );
    }
    assert.deepEqual(errors, []);
    console.log("Multi-colour, catalog, duplicate, linked Office output PASS");
  } catch (e) {
    await p.screenshot({ path: "build/bind-error.png" }).catch(() => {});
    throw e;
  } finally {
    await b.close();
  }
})();
