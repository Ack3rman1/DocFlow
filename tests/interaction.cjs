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
    await text("新建资料");
    await p.locator("input[type=file]").setInputFiles(fixture.pi);
    await text("已添加 1 个附件");
    await btn("生成资料");
    await text("核对资料");
    assert.equal(
      await p.locator('label:has-text("电话") input').inputValue(),
      fixture.tel,
    );
    const customers = engine({ op: "home" }).customers;
    const chooser = p.locator('label:has-text("从客户库选择") select');
    const options = await chooser
      .locator("option")
      .evaluateAll((els) =>
        els.slice(1).map((el) => ({ name: el.textContent, id: el.value })),
      );
    const cmp = new Intl.Collator("en", {
      sensitivity: "base",
      ignorePunctuation: true,
      numeric: true,
    });
    assert.deepStrictEqual(
      options.map((x) => x.name),
      customers
        .map((x) => x.name)
        .sort((a, b) => cmp.compare(a.trim(), b.trim())),
    );
    assert.equal(new Set(options.map((x) => x.id)).size, customers.length);
    for (const entry of [
      ...options,
      options.find((x) => x.name === fixture.customer),
    ]) {
      const c = customers[Number(entry.id)];
      assert.equal(c.name, entry.name);
      await chooser.selectOption(entry.id);
      for (const [label, key] of [
        ["客户公司", "name"],
        ["地址", "addr"],
        ["电话", "tel"],
        ["运抵国", "country"],
      ]) {
        assert.equal(
          await p
            .locator(
              'label:has-text("' +
                label +
                '") ' +
                (key === "addr" ? "textarea" : "input"),
            )
            .first()
            .inputValue(),
          c[key].replace(/\r/g, ""),
        );
      }
    }
    console.log("Sorted customer selection OK", options.length);
    await btn("生成草稿并审查");
    await text("自动检查通过");
    await p.locator('[title="返回工作台"]').click();
    await text("待审查");
    const order = engine({ op: "home" }).jobs[0];
    const originalNumber = order.number;
    const search = p.locator(".toolbar .search input");
    const rows = p.locator(".list .tr:not(.head)");
    for (const keyword of [
      fixture.customer.split(" ")[0].toLowerCase(),
      fixture.model.replaceAll("-", "").toLowerCase(),
      fixture.model.replaceAll("-", "‑"),
      " " + fixture.model.replaceAll("-", " ") + " ",
      order.data.items[0].zh,
      fixture.product,
      "发票_",
      order.data.pi,
      originalNumber.replace("/", "-"),
      path.basename(fixture.pi),
    ]) {
      await search.fill(keyword);
      assert.equal(await rows.count(), 1, keyword);
    }
    await search.fill("no-matching-doc-zz");
    assert.equal(await rows.count(), 0);
    await search.fill(fixture.model.replaceAll("-", "").toLowerCase());
    await p
      .locator(".orderTitle small")
      .filter({ hasText: fixture.model })
      .first()
      .waitFor();
    await p.locator(".recent button").filter({ hasText: "产品信息" }).click();
    assert.equal(
      await search.inputValue(),
      fixture.model.replaceAll("-", "").toLowerCase(),
    );
    await p
      .locator(".list .line")
      .filter({ hasText: fixture.model })
      .first()
      .waitFor();
    await btn("工作台");
    const more = () => p.locator('.tr [title="查看操作"]').first().click();
    await more();
    await btn("删除草稿");
    await btn("取消");
    await text("待审查");
    await more();
    await btn("删除草稿");
    await btn("确认删除");
    await text("暂无匹配的资料");
    assert.equal(engine({ op: "home" }).next, originalNumber);
    await p.reload();
    await text("暂无匹配的资料");
    await btn("历史记录");
    await p.locator(".filters select").selectOption({ label: "已删除" });
    await search.fill(fixture.model.replaceAll("-", "").toLowerCase());
    assert.equal(await rows.count(), 1);
    await search.fill("");
    await btn("恢复");
    await text("已恢复到待审查列表");
    await p.locator(".message button").click();
    await p.locator(".filters select").selectOption({ label: "待审查" });
    await p.locator(".tr").getByText("待审查", { exact: true }).waitFor();
    opened.length = 0;
    await p.locator(".tr:not(.head)").first().click();
    await text("自动检查通过");
    console.log("Delete, cancel, reload and restore OK");
    assert.equal(opened.length, 0);
    await p
      .locator('.textHit[title="' + fixture.customer.split(" ")[0] + ' · B9"]')
      .click();
    await p.waitForFunction(
      () => document.activeElement.closest("label")?.dataset.field === "name",
    );
    await p.screenshot({ path: "build/linked.png" });
    await p.locator('[data-field="name"] input').fill(fixture.customer + " QA");
    await p.locator('[title="撤销"]').click();
    assert.equal(
      await p.locator('[data-field="name"] input').inputValue(),
      fixture.customer,
    );
    await p.locator('[title="重做"]').click();
    await p.locator('.textHit[title="QA · B9"]').waitFor();
    await btn("箱单");
    await p.locator('.textHit[title="QA · B8"]').waitFor();
    await btn("报关单");
    await p.locator('.textHit[title="QA · B10"]').waitFor();
    await btn("保存修改");
    await btn("仅本次");
    await btn("中文合同");
    await btn("自由");
    await p.locator('.textHit[title^="Within ·"]').first().click();
    await p.locator(".localEditor textarea").fill("Within 3 weeks 3 周");
    await p.locator('.localEditor [title="居中"]').click();
    await p.locator('.textHit[title^="3 ·"]').first().waitFor();
    await p.screenshot({ path: "build/free.png" });
    await btn("保存修改");
    await btn("其余仅本次");
    await p.locator(".wait").waitFor({ state: "hidden" });
    await btn("常规");
    await p.setViewportSize({ width: 850, height: 600 });
    await btn("发票");
    await p.locator('.textHit[title="QA · B9"]').waitFor();
    await p.screenshot({ path: "build/compact-editor.png" });
    assert.equal(opened.length, 0);
    await btn("用 Office 打开");
    assert(opened[0].includes("发票"));
    await btn("中文合同");
    await btn("用 Office 打开");
    assert(opened[1].includes("中文合同"));
    console.log(
      "Integrated editing, preview, selection and external opening OK",
    );
    execFileSync(".venv/bin/python", [
      "-c",
      'import openpyxl as x,sys;w=x.load_workbook(sys.argv[1],rich_text=True);w.active["B10"]="New address";w.save(sys.argv[1])',
      opened[0],
    ]);
    await p.evaluate(() => window.officeChange());
    await text("仅本次");
    await p
      .locator(".change button")
      .filter({ hasText: "仅本次" })
      .first()
      .click();
    await p.locator(".wait").waitFor({ state: "hidden" });
    await p.setViewportSize({ width: 1240, height: 760 });
    await btn("仅归档");
    await text("请同步核对发票和箱单的电话、地址");
    await btn("更正订单资料");
    assert(
      (
        await p
          .locator('[role=dialog] label:has-text("地址") textarea')
          .inputValue()
      ).includes("New address"),
    );
    await btn("按订单生成新版本");
    await p.waitForFunction(
      () =>
        !document.querySelector(".veil") && !document.querySelector(".wait"),
    );
    await btn("打印设置与预览");
    await text("归档并打印");
    await btn("返回");
    await btn("仅归档");
    await text("已归档");
    await btn("回到工作台");
    await text("新建资料");
    assert.equal(fs.readdirSync(work + "/archive").length, 1);
    await more();
    await text("定位归档");
    assert.equal(await p.getByText("删除草稿", { exact: true }).count(), 0);
    const data = engine({ op: "home" }).jobs[0].data;
    const old = engine({ op: "new", data });
    engine({ op: "deleteDraft", id: old.id, rev: old.rev });
    const replacement = engine({ op: "new", data });
    assert.equal(replacement.number, old.number);
    const next = engine({ op: "home" }).next;
    await p.reload();
    await btn("历史记录");
    await p.locator(".filters select").selectOption({ label: "已删除" });
    await btn("恢复");
    await text("原发票号已被使用");
    await p.getByRole("dialog").getByText(next, { exact: true }).waitFor();
    await btn("取消");
    assert.equal(engine({ op: "home" }).deleted.length, 1);
    await btn("恢复");
    await btn("用新编号恢复");
    await text("已用新编号 " + next + " 恢复到待审查列表");
    const home = engine({ op: "home" });
    assert.equal(home.deleted.length, 0);
    assert.equal(home.jobs.find((j) => j.id === old.id).number, next);
    assert.equal(
      home.jobs.find((j) => j.id === replacement.id).number,
      old.number,
    );
    console.log("Reused invoice number and restored with consent OK");
    const archived = home.jobs.find((j) => j.archive);
    for (let i = 1; i <= 7; i++) {
      const dir = path.join(work, "archive", "Test0" + i + "01SJ-2501");
      fs.mkdirSync(dir);
      fs.copyFileSync(
        path.join(archived.archive, archived.files[0]),
        path.join(dir, "2发票箱单.xlsx"),
      );
    }
    await p.reload();
    await text("新建资料");
    assert.equal(await rows.count(), 6);
    await search.fill(fixture.model);
    await text("搜索结果 · 10");
    assert.equal(await rows.count(), 10);
    await btn("查看全部");
    assert.equal(await search.inputValue(), fixture.model);
    assert.equal(await rows.count(), 10);
    await search.fill("2发票箱单.xlsx");
    assert.equal(await rows.count(), 7);
    console.log("Archive content, filenames and all matching results OK");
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
