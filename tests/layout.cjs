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
    p.setDefaultTimeout(8000);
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
    await text("新建资料");
    await btn("模板管理");
    await btn("模板设置与试填");

    await btn("下一步");
    await p.screenshot({ path: "build/config.png" });
    await btn("下一步");
    await btn("10 项");
    await btn("生成样张");
    await p.locator("img[alt=试填样张]").waitFor({ timeout: 35000 });
    await p.screenshot({ path: "build/sample.png" });
    await p.getByTitle("下一页").click();
    await btn("保存设置");
    await btn("模板设置与试填");
    await p.getByLabel("恢复历史设置").selectOption("0");
    await btn("关闭");
    await btn("新建项目");
    await p.getByLabel("项目名称").fill("测试模板");
    execFileSync(".venv/bin/python", [
      "-c",
      "import openpyxl as x;w=x.Workbook();s=w.active;s.append(['地址']);s.append(['Name','Qty']);s.append(['品名','数量']);s['A1'].font=s['A3'].font=s['B3'].font=x.styles.Font(color='FF0000');w.save('build/custom.xlsx')",
    ]);
    await p
      .locator(".modal input[type=file]")
      .setInputFiles("build/custom.xlsx");
    await btn("识别并配置");
    await btn("下一步");
    await btn("下一步");
    await btn("生成样张");
    await p.locator("img[alt=试填样张]").waitFor({ timeout: 35000 });
    await btn("保存设置");
    await text("测试模板");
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
