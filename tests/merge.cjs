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
    const data = JSON.parse(fs.readFileSync("build/merge-data.json"));
    if (process.env.DF_TEST_PAGES) {
      await click("模板管理");
      await click("模板设置与试填");
      await click("下一步");
      assert.equal(await label("单据排版").inputValue(), "smart");
      await label("单据排版").selectOption("force");
      await wait("打印预览每份单据限一页。内容多时文字会很小。");
      await click("关闭");
      data.items[0].battery = "有";
    } else data.printLayout = { mode: "template" };
    const j = engine({ op: "new", data });
    await p.reload();
    await p.locator(".tr:not(.head)").first().click();
    if (process.env.DF_TEST_PAGES) {
      const mode = label("单据排版");
      const counts = p.locator(".orderLayout small").first();
      assert.equal(await mode.inputValue(), "smart");
      const check = async (text) => {
        await p
          .getByText(text, { exact: true })
          .first()
          .waitFor({ timeout: 30000 });
        console.log(await counts.innerText());
      };
      const one = "发票 1 页 · 箱单 1 页 · 报关单 1 页 · 中文合同 1 页";
      await check(one);
      await mode.selectOption("template");
      await p.getByText(/箱单 2 页/).waitFor({ timeout: 30000 });
      await mode.selectOption("force");
      await check(one);
      await click("保存修改");
      await p.locator('[title="撤销"]:enabled').waitFor();
      await p.reload();
      await p.locator(".tr:not(.head)").first().click();
      await check(one);
      assert.equal(await mode.inputValue(), "force");
      assert.deepEqual(errors, []);
      console.log("Page mode persistence OK");
      return;
    }
    const row = (i) => p.locator('[data-row="' + i + '"]');
    async function point(i) {
      await row(i).scrollIntoViewIfNeeded();
      const box = await row(i).boundingBox();
      return [box.x + box.width * 0.37, box.y + box.height * 0.5];
    }
    async function drag(a, c) {
      await row(c).scrollIntoViewIfNeeded();
      const start = await point(a),
        end = await point(c);
      await p.mouse.move(...start);
      await p.mouse.down();
      await p.mouse.move(...end, { steps: 6 });
      await p.mouse.up();
    }
    await row(8).waitFor();
    await p
      .locator('.textHit[title="' + fixture.customer.split(" ")[0] + ' · B9"]')
      .click();
    await p.waitForFunction(
      () => document.activeElement.closest("label")?.dataset.field === "name",
    );
    await p.keyboard.down("Meta");
    for (const i of [0, 2]) await p.mouse.click(...(await point(i)));
    await p.keyboard.up("Meta");
    await p.getByText(/已选 2 行/).waitFor();
    await click("合并商品");
    assert.deepEqual(await p.locator(".bundleParts span").allTextContents(), [
      "Device 0",
      "Device 2",
    ]);
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    await p.locator(".docStrip button").nth(2).click();
    await p.locator(".printSheet img").waitFor();
    assert.equal(await p.locator(".productRegion").count(), 0);
    await p.locator(".docStrip button").first().click();
    await row(8).waitFor();
    console.log("Click, multi-select, scope OK");
    if (process.env.DF_TEST_SHORT) return;
    await drag(0, 2);
    await wait("合并商品");
    await p.keyboard.press("Escape");
    await p.locator(".bundleTools").waitFor({ state: "detached" });
    await drag(0, 1);
    await click("合并商品");
    await label("合并品名").fill("Instrument kit");
    await click("确认合并");
    await p.locator(".bundleBadge").waitFor();
    await p.locator('[title="撤销"]').click();
    await row(8).waitFor();
    await p.locator('[title="重做"]').click();
    await p.locator(".bundleBadge").waitFor();
    await click("保存修改");
    await p.locator(".bundleBadge").waitFor();
    await p.locator(".docStrip button").nth(1).click();
    await p.locator(".bundleBadge").waitFor();
    await p.locator(".bundleBadge").click();
    await click("解除合并");
    await row(7).waitFor();
    await drag(6, 7);
    await p.locator('[title="下一页"]').click();
    await row(8).waitFor();
    await p.keyboard.down("Shift");
    await p.mouse.click(...(await point(8)));
    await p.keyboard.up("Shift");
    await p.getByText(/已选 3 行/).waitFor();
    await click("合并商品");
    await click("确认合并");
    await p.locator(".bundleBadge").waitFor();
    assert.deepEqual(errors, []);
    console.log("merge UI OK");
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(-600));
    throw e;
  } finally {
    await b.close();
  }
})();
