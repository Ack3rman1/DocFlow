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
    execFileSync(".venv/bin/python", ["engine/service.py"], {
      env,
      input: JSON.stringify(args),
      maxBuffer: 1024 * 1024 * 10,
    }),
  );
  if (res.error) throw Error(res.error);
  return res.result;
};
(async () => {
  let b = await chromium.launch({ channel: "chrome" });
  try {
    let p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    p.setDefaultTimeout(14000);
    p.on("pageerror", (e) => console.error(e));
    let errors = [],
      opened = [],
      last;
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await p.exposeFunction("worker", (a) => {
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
          return engine(a);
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
    let btn = (name) =>
        p.getByRole("button", { name, exact: true }).first().click(),
      text = (s) => p.getByText(s, { exact: true }).first().waitFor();
    const seed = JSON.parse(
      execFileSync(
        ".venv/bin/python",
        [
          "-c",
          "import sys;sys.path.insert(0,'tests');from qa_order import *;print(json.dumps(d))",
        ],
        { encoding: "utf8" },
      )
        .trim()
        .split("\n")
        .pop(),
    );
    const job = engine({ op: "new", data: seed });
    engine({ op: "archive", id: job.id, rev: job.rev });
    const home = engine({ op: "home" });
    const archived = home.jobs.find((j) => j.archive);
    await p.reload();
    await text("新建资料");
    const rows = p.locator(".list .tr:not(.head)");
    const entry = rows.filter({ hasText: archived.number });
    const activate = () =>
      p.evaluate(() => window.dispatchEvent(new Event("docflow-active")));
    const relocated = path.join(work, "relocated");
    const filter = p.locator(".filters select");
    await entry.waitFor();
    fs.renameSync(archived.archive, relocated);
    await activate();
    await entry.waitFor({ state: "detached" });
    await btn("历史记录");
    await filter.selectOption({ label: "已完成" });
    assert.equal(await entry.count(), 0);
    await filter.selectOption({ label: "文件缺失" });
    await btn("查看详情");
    await text("找不到归档文件夹");
    assert.equal(
      await p.getByText("打开审查与打印", { exact: true }).count(),
      0,
    );
    fs.renameSync(relocated, archived.archive);
    await btn("重新检查");
    await text("资料已恢复到已完成列表");
    await filter.selectOption({ label: "已完成" });
    await entry.waitFor();
    const file = path.join(archived.archive, archived.files[0]);
    fs.renameSync(file, relocated);
    await entry.click();
    await entry.waitFor({ state: "detached" });
    await filter.selectOption({ label: "文件缺失" });
    await btn("查看详情");
    await text(archived.files[0]);
    fs.renameSync(relocated, file);
    await btn("重新检查");
    await entry.waitFor({ state: "detached" });
    await filter.selectOption({ label: "已完成" });
    await entry.click();
    await text("再次打印");
    await p.locator(".studio .side").waitFor();
    fs.renameSync(archived.archive, relocated);
    await activate();
    await text("新建资料");
    assert.equal(await entry.count(), 0);
    fs.renameSync(relocated, archived.archive);
    await activate();
    await entry.waitFor();
    console.log("Missing archives hidden, blocked and restored OK");
    console.log("PASS", errors);
    assert(!errors.length);
  } catch (e) {
    console.error(e);
    await b.contexts()[0].pages()[0].screenshot({ path: "build/ui-error.png" });
    console.log(
      (await b.contexts()[0].pages()[0].locator("body").innerText()).slice(
        -440,
      ),
    );
    throw e;
  } finally {
    await b.close();
  }
})();
