const fixture = require("../qa.local.json");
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
    const wait = (text) => p.getByText(text, { exact: true }).first().waitFor();
    const close = () =>
      p.locator('.modal header [title="关闭"]').last().click();
    await click("自定义信息库");
    await click("新建信息库");
    await label("信息库名称").fill("公司账户");
    await label("列名1").fill("银行");
    await label("列名2").fill("账号");
    await label("记录1列1").fill("Bank A");
    await label("记录1列2").fill("00123");
    await click("保存信息库");
    await p.locator(".modal").waitFor({ state: "detached" });
    assert.equal(engine({ op: "home" }).libraries.length, 1);
    execFileSync(".venv/bin/python", [
      "-c",
      `
import openpyxl as xl,sys
for i in [1,2]:
 w=xl.Workbook();s=w.active;s["A1"]="Bill"
 for cell,key in [(f'B{i+1}',"客户名称"),(f'C{i+1}',"账号")]:
  s[cell]=key;s[cell].font=xl.styles.Font(color="FF0000")
 w.save(sys.argv[1]+f"/account{i}.xlsx")
`,
      work,
    ]);
    await click("新建项目");
    await p.locator(".modal label input").first().fill("收款");
    await p
      .locator(".modal input[type=file]")
      .setInputFiles(work + "/account1.xlsx");
    await click("识别并配置");
    await click("本机推荐绑定");
    await click("应用选中推荐");
    await p.screenshot({ path: "build/p3-board.png" });
    const save = async () => {
      await click("下一步");
      await click("下一步");
      await click("生成样张");
      await click("保存设置");
      await p.locator(".modal").waitFor({ state: "detached" });
    };
    await save();
    await click("模板管理");
    await click("更新模板");
    await p
      .locator(".modal input[type=file]")
      .setInputFiles(work + "/account2.xlsx");
    await click("比较并匹配");
    await p.locator(".matchReport").waitFor();
    assert((await p.locator(".matchReport").innerText()).includes("移动 2"));
    await save();
    await click("工作台");
    await click("生成资料");
    await label("选择公司账户").selectOption("0");
    assert.equal(
      await p.locator('label:has-text("账号") input').last().inputValue(),
      "00123",
    );
    await close();
    await click("出口报关资料");
    await p.locator("input[type=file]").first().setInputFiles(fixture.pi);
    await wait("已添加 1 个附件");
    await click("生成资料");
    await click("按商品预分箱");
    assert((await p.locator(".carton").count()) > 0);
    await click("生成草稿并审查");
    await wait("自动检查通过");
    await p.locator('[title="返回工作台"]').click();
    await wait("待审查");
    await p.locator('.tr [title="查看操作"]').first().click();
    await click("复制为新订单");
    await click("核对新订单");
    await wait("核对资料");
    assert.equal(
      await p.locator("[data-field=qty] input").first().inputValue(),
      "",
    );
    assert.equal(
      await p.locator("[data-field=pi] input").first().inputValue(),
      "",
    );
    assert.equal(await p.locator(".carton").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "UI PASS custom data, suggestions, matching, packing and reuse",
    );
  } catch (e) {
    await p.screenshot({ path: "build/p3-error.png" });
    console.error(e);
    throw e;
  } finally {
    await b.close();
  }
})();
