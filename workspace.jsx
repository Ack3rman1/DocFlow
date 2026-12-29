import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  Home as HomeIcon,
  History,
  FolderClosed,
  Plus,
  User,
  Box,
  ClipboardList,
  BookOpen,
  Settings,
  PanelLeft,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Search,
  Paperclip as AttachIcon,
  ArrowRight,
  Ellipsis,
  X,
  Check,
  FileSpreadsheet,
  FileCheck2,
  FileText,
  File,
  Printer,
  SlidersHorizontal,
  ArrowLeft,
  Save,
  UploadCloud,
  Sparkles,
  FolderInput,
  CheckCircle2,
  AlertCircle,
  Trash2,
  RotateCcw,
  Minus,
  PackageCheck,
  Info,
  Network,
  SquarePen,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Eye,
} from "lucide-react";
import folder from "./folder.png";
function Btn({ icon: I, children, cls = "", ...props }) {
  return (
    <button className={cls} {...props}>
      {I && <I />}
      {children}
    </button>
  );
}
function PageMode({ mode, onChange, disabled = false }) {
  return (
    <label className="pageMode">
      单据排版
      <select
        aria-label="单据排版"
        disabled={disabled}
        value={mode}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="template">保持模板</option>
        <option value="smart">智能单页</option>
        <option value="force">强制单页</option>
      </select>
    </label>
  );
}
function Select({ value, options, onChange, ...other }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...other}>
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}
function Modal({ title, close, children, foot, wide = false }) {
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-label={title}
        className={"modal " + (wide ? "wide" : "")}
      >
        <header>
          <h2>{title}</h2>
          <Btn icon={X} onClick={close} title="关闭" />
        </header>
        <div className="body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
}
const request = (op, args = {}) =>
  window.webkit.messageHandlers.docflow
    .postMessage({ op, ...args })
    .catch((e) => {
      if (args.id && String(e.message || e).includes("归档资料暂不可用")) {
        window.dispatchEvent(
          new CustomEvent("archive-unavailable", {
            detail: { id: args.id, message: e.message || String(e) },
          }),
        );
      }
      throw e;
    });
const run =
  (fn) =>
  async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      window.reportDF?.(e.message || String(e));
    }
  };
const docs = ["发票", "箱单", "报关单", "中文合同"],
  labels = {
    name: "客户公司",
    tel: "电话",
    country: "运抵国",
    addr: "地址",
    trade: "贸易国",
    currency: "币种",
    fee: "运费",
    expected: "原单总金额",
    term: "成交方式",
    pi: "PI 号",
    item: "英文品名",
    model: "型号",
    hs: "HS code",
    zh: "中文品名",
    qty: "数量",
    uom: "申报单位",
    unit: "单价",
    battery: "含电池",
    size: "包装尺寸 (cm)",
    pack: "包装",
    cases: "箱数",
    gross: "总毛重 (kg)",
    net: "总净重 (kg)",
    material: "材质",
    purpose: "用途",
    detail: "发票完整货描（优先于自动拼接）",
  };
const opt = {
    currency: ["", "CNY", "USD"],
    term: ["", "FOB", "CFR", "EXW", "DAP", "CIF"],
    battery: ["", "有", "无"],
    pack: ["", "纸箱", "木箱"],
  },
  long = ["item", "detail", "addr", "name", "purpose"],
  numeric = ["qty", "unit", "fee", "expected", "gross", "net", "cases"];
const defaults = {
  item: "",
  model: "",
  hs: "",
  zh: "",
  qty: "",
  uom: "台",
  unit: "",
  battery: "",
  size: "",
  pack: "",
  cases: "",
  gross: "",
  net: "",
  material: "",
  purpose: "",
  detail: "",
};
const navs = ["客户信息", "产品信息", "模板管理", "规则与学习"];
const flag = (x) =>
  ({
    印度: "🇮🇳",
    厄瓜多尔: "🇪🇨",
    越南: "🇻🇳",
    巴西: "🇧🇷",
    摩洛哥: "🇲🇦",
    美国: "🇺🇸",
    澳大利亚: "🇦🇺",
    韩国: "🇰🇷",
    德国: "🇩🇪",
    伊拉克: "🇮🇶",
    南非: "🇿🇦",
    土耳其: "🇹🇷",
    乌兹别克斯坦: "🇺🇿",
  })[x] || "🌐";
const last = (s) => s.split(".").pop();
function upload(file) {
  if (file.size > 25 * 1024 * 1024) throw Error("每个附件最大 25MB");
  return new Promise((resolve, reject) => {
    let reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () =>
      request("upload", {
        name: file.name,
        base64: reader.result.split(",")[1],
      }).then(resolve, reject);
    reader.readAsDataURL(file);
  });
}
function Entry({ d, set, keys, custom = false, unit = false }) {
  return (
    <div className="grid">
      {keys.map((k) => (
        <label
          key={k}
          data-field={k}
          className={long.includes(k) || custom ? "span" : ""}
        >
          {custom
            ? k
            : unit && ["net", "gross"].includes(k)
              ? labels[k].replace("总", "单件")
              : labels[k] || k}
          {custom || !opt[k] ? (
            <TextField
              {...{ k, custom }}
              value={d[k] ?? ""}
              onChange={(e) => set({ ...d, [k]: e.target.value })}
            />
          ) : (
            <Select
              options={opt[k]}
              value={d[k] ?? ""}
              onChange={(v) => set({ ...d, [k]: v })}
            />
          )}
        </label>
      ))}
    </div>
  );
}
function TextField({ k, custom, ...rest }) {
  return ["addr", "detail"].includes(k) ? (
    <textarea
      placeholder={k === "addr" ? "按回车添加地址行" : ""}
      rows={Math.min(
        10,
        Math.max(k === "addr" ? 3 : 2, String(rest.value).split("\n").length),
      )}
      {...rest}
    />
  ) : (
    <input
      type={!custom && numeric.includes(k) ? "number" : "text"}
      step="any"
      {...rest}
    />
  );
}
function matchProduct(p, v) {
  let q = +v.qty;
  return {
    ...v,
    ...p,
    ...(q > 0
      ? {
          gross: p.gross ? String(+(p.gross * q).toFixed(5)) : "",
          net: p.net ? String(+(p.net * q).toFixed(5)) : "",
          cases:
            p.model === "FLY-1B"
              ? String(q * 2)
              : p.size && !/[,，\n]/.test(p.size)
                ? String(q)
                : "",
        }
      : { gross: "", net: "", cases: "" }),
  };
}
const customerOrder = new Intl.Collator("en", {
  sensitivity: "base",
  numeric: true,
  ignorePunctuation: true,
});
function Form({ db, d, set, raw, note, project, jump, inline = false }) {
  const customerOptions = React.useMemo(
    () =>
      db.customers
        .map(({ name }, index) => ({ name, index }))
        .sort((a, b) => customerOrder.compare(a.name.trim(), b.name.trim())),
    [db.customers],
  );
  const [index, I] = state(0);
  const n = Math.min(index, Math.max(0, (d.items?.length || 1) - 1));
  const jumped = ref(null);
  React.useLayoutEffect(() => {
    if (!jump || jump === jumped.current) return;
    const parts = jump.field.split(".");
    if (
      parts[0] === "items" &&
      n !== Number(parts[1]) &&
      d.items?.[Number(parts[1])]
    ) {
      I(Number(parts[1]));
      return;
    }
    jumped.current = jump;
    const key = parts[0] === "items" ? parts[2] : parts[0];
    const el = document
      .querySelector('.orderEditor [data-field="' + key + '"]')
      ?.querySelector("textarea,input,select");
    if (el) {
      el.focus();
      el.scrollIntoView({ block: "center" });
    }
  }, [jump, n]);
  const evaluation = useCalculation(d, project);
  if (d.values) {
    const company = Object.values(project?.layout?.bindings || {}).find(
      (b) => b.source === "customer.name" && Object.hasOwn(d.values, b.key),
    )?.key;
    return (
      <>
        <CatalogFill {...{ db, d, set, project }} />
        {evaluation?.error && <p className="warn">{evaluation.error}</p>}
        {!!evaluation?.hidden?.length && (
          <p className="notice">
            按条件隐藏　
            {evaluation.hidden.map((k) => k.replace("|", " · ")).join("、")}
          </p>
        )}
        {!company && <Entry d={d} set={set} keys={["name"]} />}
        <div className="grid">
          {Object.keys(d.values).map((k) => {
            const role = project?.fields?.[k];
            if (role === "fixed") return null;
            const auto = Object.hasOwn(project?.layout?.calculations || {}, k);
            const props = {
              readOnly: auto,
              placeholder: auto
                ? evaluation
                  ? "等待输入"
                  : "计算中…"
                : undefined,
              value: auto ? (evaluation?.values?.[k] ?? "") : d.values[k],
              onChange: (e) =>
                set({
                  ...d,
                  ...(company === k ? { name: e.target.value } : {}),
                  origins: {
                    ...d.origins,
                    [k]:
                      d.origins?.[k] && d.origins[k] !== "手动填写"
                        ? "手动修改 · " +
                          d.origins[k].replace(/^手动修改 · /, "")
                        : "手动填写",
                  },
                  values: { ...d.values, [k]: e.target.value },
                }),
            };
            return (
              <label className="span" key={k}>
                {k}
                {(auto || d.origins?.[k]) && (
                  <small className="fieldOrigin">
                    {auto
                      ? evaluation?.computed?.[k] || "自动生成"
                      : d.origins[k]}
                  </small>
                )}
                {["item", "address"].includes(role) ? (
                  <>
                    <small>
                      {role === "item"
                        ? "　每行一项，各列顺序一致"
                        : "　按回车新增地址行"}
                    </small>
                    <textarea
                      rows={Math.max(
                        3,
                        Math.min(10, d.values[k].split("\n").length),
                      )}
                      {...props}
                    />
                  </>
                ) : (
                  <input {...props} />
                )}
              </label>
            );
          })}
        </div>
      </>
    );
  }
  let p = d.items[n] || d.items[0],
    line = (v, selected = null) => {
      const itemOrigins = d.items.map((_, i) => ({ ...d.itemOrigins?.[i] }));
      for (const k of Object.keys(v)) {
        if (selected && Object.hasOwn(selected, k))
          itemOrigins[n][k] = "产品库 · " + selected.model;
        else if (v[k] !== p[k]) itemOrigins[n][k] = "手动修改";
        if (
          (selected || v.qty !== p.qty) &&
          ["gross", "net", "cases"].includes(k) &&
          v[k] &&
          (selected || v[k] !== p[k])
        ) {
          const info = selected || db.products.find((z) => z.model === v.model);
          if (info)
            itemOrigins[n][k] =
              k === "cases"
                ? "包装规则 · 按数量推算"
                : "产品库 · " + info.model + " · " + info[k] + " × " + v.qty;
        }
      }
      set({
        ...d,
        itemOrigins,
        items: d.items.map((x, i) => (i === n ? v : x)),
      });
    },
    sum = d.items.reduce((acc, x) => acc + x.qty * x.unit, Number(d.fee));
  return (
    <>
      {!inline && (
        <div className="notice">
          请核对原件，尤其是档案补全的电话、是否含电池和实装重量。确认无电话请填“无电话”。缺失项可以留空保存到草稿。
        </div>
      )}
      {raw && (
        <details>
          <summary>对照识别原文</summary>
          <pre>{raw}</pre>
        </details>
      )}
      {note && <p>补充说明　{note}</p>}
      <div className="seed">
        <div>
          <h3>客户与订单</h3>
          <label>
            从客户库选择
            <select
              value=""
              onChange={(e) => {
                if (e.target.value !== "") {
                  const customer = db.customers[e.target.value];
                  set({
                    ...d,
                    ...customer,
                    origins: {
                      ...d.origins,
                      ...Object.fromEntries(
                        Object.keys(customer).map((k) => [
                          k,
                          "客户库 · " + customer.name,
                        ]),
                      ),
                    },
                  });
                }
              }}
            >
              <option value="">选择已有客户…</option>
              {customerOptions.map(({ name, index }) => (
                <option key={index} value={index}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <Entry
            d={d}
            set={(v) =>
              set({
                ...v,
                origins: {
                  ...d.origins,
                  ...Object.fromEntries(
                    Object.keys(v)
                      .filter((k) => v[k] !== d[k])
                      .map((k) => [k, "手动填写"]),
                  ),
                },
              })
            }
            keys={[
              "name",
              "addr",
              "tel",
              "country",
              "trade",
              "pi",
              "currency",
              "term",
              "fee",
              "expected",
            ]}
          />
          <p>
            地址按回车新增一行，当前{" "}
            {d.addr?.split("\n").filter((x) => x.trim()).length || 0}{" "}
            行。贸易国留空时沿用运抵国。数量、箱数及毛净重均按商品行合计填写。货描完整时将优先使用完整值。
          </p>
          <div className="summary">
            <strong>
              合计　{d.currency} {sum.toFixed(2)}
            </strong>
            {d.expected && Math.abs(sum - Number(d.expected)) > 0.005 && (
              <p className="warn">与原单金额不一致，请核对。</p>
            )}
          </div>
        </div>
        <div>
          <div className="row">
            <h3>{inline ? "商品与申报要素" : "商品明细"}</h3>
            <div className="grow" />
            {(!project?.layout?.item ||
              d.items.length < project.layout.item) && (
              <Btn
                cls="link"
                icon={Plus}
                onClick={() => {
                  I(d.items.length);
                  set({
                    ...d,
                    ...(d.cartons
                      ? {
                          cartons: d.cartons.map((b) => ({
                            ...b,
                            quantities: [...b.quantities, ""],
                          })),
                        }
                      : {}),
                    items: [...d.items, { ...defaults }],
                  });
                }}
              >
                添加
              </Btn>
            )}
          </div>
          <div className="row itemtabs">
            {d.items.map((a, i) => (
              <Btn key={i} cls={i === n ? "selected" : ""} onClick={() => I(i)}>
                #{i + 1}
              </Btn>
            ))}
            <div className="grow" />
            {d.items.length > 1 && (
              <Btn
                title={d.bundles?.length ? "请先解除商品合并" : "删除当前行"}
                disabled={!!d.bundles?.length}
                icon={Trash2}
                onClick={() => {
                  set({
                    ...d,
                    ...(d.cartons
                      ? {
                          cartons: d.cartons.map((b) => ({
                            ...b,
                            quantities: b.quantities.filter((_, i) => i !== n),
                          })),
                        }
                      : {}),
                    itemOrigins: d.itemOrigins?.filter((_, i) => i !== n),
                    items: d.items.filter((a, i) => i !== n),
                  });
                  I(0);
                }}
              />
            )}
          </div>
          <label>
            从产品库选择
            <select
              value=""
              onChange={(e) => {
                if (e.target.value !== "")
                  line(
                    matchProduct(db.products[e.target.value], p),
                    db.products[e.target.value],
                  );
              }}
            >
              <option value="">选取型号，按当前数量计算重量…</option>
              {db.products.map((a, i) => (
                <option key={i} value={i}>
                  {a.model} · {a.zh}
                </option>
              ))}
            </select>
          </label>
          <Entry
            d={p}
            set={(v) => {
              if (p.qty !== v.qty && p.model) {
                let a = db.products.find((z) => z.model === p.model);
                if (
                  a &&
                  (!p.gross || +p.gross === +(a.gross * p.qty).toFixed(5)) &&
                  (!p.net || +p.net === +(a.net * p.qty).toFixed(5))
                ) {
                  const { gross, net, cases } = matchProduct(a, v);
                  v = { ...v, gross, net, cases };
                }
              }
              if (
                (v.item !== p.item ||
                  v.hs !== p.hs ||
                  v.material !== p.material ||
                  v.purpose !== p.purpose) &&
                p.detail
              )
                v.detail = "";
              line(v);
            }}
            keys={[
              "model",
              "qty",
              "item",
              "zh",
              "hs",
              "unit",
              "uom",
              ...(d.cartons?.length
                ? []
                : ["pack", "cases", "gross", "net", "size"]),
              "battery",
              ...(p.battery === "有" ? ["material", "purpose", "detail"] : []),
            ]}
          />
        </div>
      </div>
      <Packing {...{ d, set }} />
    </>
  );
}
const roles = {
  normal: "普通字段",
  address: "地址行",
  item: "商品明细",
  condition: "条件行",
  total: "合计区",
  fixed: "固定内容",
  spare: "移除预留行",
};
const builtins = {
  customer: {
    name: "客户名称",
    addr: "客户地址",
    tel: "客户电话",
    country: "运抵国",
  },
  product: {
    model: "产品型号",
    item: "英文品名",
    zh: "中文品名",
    hs: "HS 编码",
    gross: "单件毛重",
    net: "单件净重",
    size: "包装尺寸",
    pack: "包装",
    battery: "含电池",
    material: "材质",
    purpose: "用途",
    detail: "发票完整货描",
  },
};
const builtinNames = { customer: "客户库", product: "产品库" };
function availableCatalogs(libraries = []) {
  const catalogs = { ...builtins },
    catalogNames = { ...builtinNames };
  for (const lib of libraries) {
    catalogs[lib.id] = Object.fromEntries(
      lib.columns.map((name, i) => ["c" + i, name]),
    );
    catalogNames[lib.id] = lib.name;
  }
  const sourceNames = Object.fromEntries(
    Object.entries(catalogs).flatMap(([type, f]) =>
      Object.entries(f).map(([k, name]) => [type + "." + k, name]),
    ),
  );
  return { catalogs, catalogNames, sourceNames };
}
function LibraryPage({ db, reload, task, query }) {
  const [draft, edit] = state(null),
    [start, setStart] = state(0),
    [needle, search] = state("");
  const file = ref();
  const open = (l) => {
    edit(l);
    setStart(0);
    search("");
  };
  const patch = (v) => edit({ ...draft, ...v });
  const records =
    draft?.rows
      .map((r, i) => [r, i])
      .filter(([r]) =>
        r.some((v) => v.toLowerCase().includes(needle.toLowerCase())),
      ) || [];
  return (
    <>
      <div className="row">
        <strong>自定义信息库</strong>
        <div className="grow" />
        <input
          type="file"
          ref={file}
          hidden
          accept=".xlsx,.csv"
          onChange={(e) => {
            const f = e.target.files[0];
            e.target.value = "";
            if (f)
              task("读取表头和记录", async () =>
                open(await request("libraryImport", { file: await upload(f) })),
              );
          }}
        />
        <Btn icon={UploadCloud} onClick={() => file.current.click()}>
          导入表格
        </Btn>
        <Btn
          cls="primary"
          icon={Plus}
          onClick={() =>
            open({ name: "", columns: ["名称", ""], rows: [["", ""]] })
          }
        >
          新建信息库
        </Btn>
      </div>
      <p className="libHint">
        所有自建项目共用。导入 Excel 首张工作表或 UTF-8
        CSV，第一行为列名，第一列用于选择记录。
      </p>
      <div className="list">
        {db.libraries
          .filter(
            (lib) =>
              !query ||
              searchKey(
                [lib.name, ...lib.columns, ...lib.rows.flat()].join(" "),
              ).includes(query),
          )
          .map((lib) => (
            <Btn cls="line" key={lib.id} onClick={() => open(lib)}>
              <BookOpen />
              <strong>{lib.name}</strong>
              <span>{lib.columns.join(" · ")}</span>
              <div className="grow" />
              {lib.rows.length} 条<ChevronRight />
            </Btn>
          ))}
      </div>
      {!db.libraries.length && (
        <p className="empty">
          可以先创建公司、供应商或包装规格库，再到模板中绑定。
        </p>
      )}
      {draft && (
        <Modal
          wide
          title={draft.id ? "编辑信息库" : "新建信息库"}
          close={() => edit(null)}
          foot={
            <>
              <small>保存只影响后续选择，已生成资料保持原值。</small>
              <div className="grow" />
              <Btn onClick={() => edit(null)}>取消</Btn>
              <Btn
                cls="primary"
                icon={Save}
                onClick={() =>
                  task("保存信息库", async () => {
                    await request("librarySave", { library: draft });
                    await reload();
                    edit(null);
                  })
                }
              >
                保存信息库
              </Btn>
            </>
          }
        >
          <label>
            信息库名称
            <input
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder="例如：公司信息"
            />
          </label>
          <div className="row libTools">
            <input
              value={needle}
              onChange={(e) => {
                search(e.target.value);
                setStart(0);
              }}
              placeholder="搜索记录"
            />
            <div className="grow" />
            <Btn
              onClick={() =>
                patch({
                  columns: [...draft.columns, ""],
                  rows: draft.rows.map((r) => [...r, ""]),
                })
              }
            >
              添加列
            </Btn>
            <Btn
              icon={Plus}
              onClick={() => {
                search("");
                setStart(25 * Math.floor(draft.rows.length / 25));
                patch({ rows: [...draft.rows, draft.columns.map(() => "")] });
              }}
            >
              新增记录
            </Btn>
          </div>
          <div className="libTable">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  {draft.columns.map((v, i) => (
                    <th key={i}>
                      <input
                        aria-label={"列名" + (i + 1)}
                        placeholder="填写列名"
                        value={v}
                        onChange={(e) =>
                          patch({
                            columns: draft.columns.map((x, k) =>
                              k === i ? e.target.value : x,
                            ),
                          })
                        }
                      />
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {records.slice(start, start + 25).map(([row, i]) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    {row.map((v, j) => (
                      <td key={j}>
                        <input
                          aria-label={"记录" + (i + 1) + "列" + (j + 1)}
                          value={v}
                          onChange={(e) =>
                            patch({
                              rows: draft.rows.map((r, k) =>
                                k === i
                                  ? r.map((x, z) =>
                                      z === j ? e.target.value : x,
                                    )
                                  : r,
                              ),
                            })
                          }
                        />
                      </td>
                    ))}
                    <td>
                      <Btn
                        title="移除这条记录"
                        icon={Trash2}
                        onClick={() => {
                          if (records.length === start + 1)
                            setStart(Math.max(0, start - 25));
                          patch({ rows: draft.rows.filter((_, k) => k !== i) });
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row libTools">
            <small>共 {records.length} 条 · 空白行不保存</small>
            <div className="grow" />
            <Btn disabled={!start} onClick={() => setStart(start - 25)}>
              上一页
            </Btn>
            {1 + start / 25}
            <Btn
              disabled={start + 25 >= records.length}
              onClick={() => setStart(start + 25)}
            >
              下一页
            </Btn>
          </div>
        </Modal>
      )}
    </>
  );
}
function Packing({ d, set }) {
  const moving = ref(null);
  function move(target) {
    if (!moving.current) return;
    const { i, k } = moving.current;
    moving.current = null;
    if (i === target) return;
    const qty = +boxes[i].quantities[k];
    if (!(qty > 0)) return;
    update(
      boxes.map((b, j) =>
        j !== i && j !== target
          ? b
          : {
              ...b,
              gross: "",
              net: "",
              quantities: b.quantities.map((v, n) =>
                n !== k ? v : j === i ? "" : String(Number(v || 0) + qty),
              ),
            },
      ),
    );
  }
  const boxes = d.cartons || [];
  const update = (cartons) => set({ ...d, cartons });
  const make = (p = null, index = -1) => ({
    pack: p?.pack || "纸箱",
    gross: p?.gross || "",
    net: p?.net || "",
    size: p?.size || "",
    quantities: d.items.map((v, i) => (i === index ? v.qty : "")),
  });
  const total = (k) =>
    +boxes.reduce((sum, b) => sum + (+b[k] || 0), 0).toFixed(6);
  const remaining = d.items.map(
    (p, i) =>
      (+p.qty || 0) - boxes.reduce((n, b) => n + (+b.quantities[i] || 0), 0),
  );
  const auto = () => {
    const next = [];
    d.items.forEach((p, i) => {
      const n = Number(p.cases || 1),
        qty = Number(p.qty);
      if (
        !Number.isInteger(n) ||
        n < 1 ||
        n > 1000 ||
        !Number.isInteger(qty) ||
        qty < n ||
        qty % n !== 0
      ) {
        next.push(make(p, i));
        return;
      }
      for (let k = 0; k < n; k++) {
        const b = make(p, i);
        b.quantities[i] = String(qty / n);
        for (const key of ["gross", "net"])
          if (b[key]) {
            const part = +(Number(p[key]) / n).toFixed(5);
            b[key] = String(
              k === n - 1 ? +(Number(p[key]) - part * k).toFixed(5) : part,
            );
          }
        next.push(b);
      }
    });
    update(next);
  };
  const modify = (i, v) =>
    update(boxes.map((box, j) => (i === j ? { ...box, ...v } : box)));
  return (
    <section className="packing">
      <div className="row">
        <strong>装箱管理</strong>
        <div className="grow" />
        {!boxes.length ? (
          <Btn onClick={auto}>按商品预分箱</Btn>
        ) : (
          <Btn cls="link" onClick={() => update([])}>
            改回按商品汇总
          </Btn>
        )}
        <Btn icon={Plus} onClick={() => update([...boxes, make()])}>
          添加箱子
        </Btn>
      </div>
      {!boxes.length ? (
        <p>默认沿用商品行箱数与重量。合箱或拆箱时可逐箱记录。</p>
      ) : (
        <>
          <p>
            逐箱数据决定箱单和报关单。预分仅按可均分的箱数估算，无法均分时每种商品先放一箱。请核对实重和尺寸。可将商品名称拖到另一箱，移箱后需重填两箱重量。
          </p>
          <div className="packTotal">
            {boxes.length} 箱 · 毛重 {total("gross")} kg · 净重 {total("net")}{" "}
            kg
          </div>
          {remaining.map(
            (q, i) =>
              q !== 0 && (
                <p key={i} className="warn">
                  商品 {i + 1} {d.items[i].model} · {q > 0 ? "还差" : "多装"}{" "}
                  {Math.abs(q)} 件
                </p>
              ),
          )}
          {boxes.map((box, i) => (
            <div
              key={i}
              className="carton"
              onDragOver={(e) => {
                if (moving.current) e.preventDefault();
              }}
              onDrop={(e) => {
                if (moving.current) {
                  e.preventDefault();
                  move(i);
                }
              }}
            >
              <div className="row">
                <b>第 {i + 1} 箱</b>
                <div className="grow" />
                <Btn
                  title="移除箱子"
                  icon={Trash2}
                  onClick={() => update(boxes.filter((_, j) => i !== j))}
                />
              </div>
              <div className="packGrid">
                {d.items.map((p, k) => (
                  <label key={k}>
                    <span
                      draggable={+box.quantities[k] > 0}
                      onDragStart={(e) => {
                        moving.current = { i, k };
                        e.dataTransfer.setData("text/plain", "移动商品");
                      }}
                      onDragEnd={() => (moving.current = null)}
                    >
                      {k + 1} · {p.model || p.item || "商品"}
                    </span>
                    <input
                      aria-label={"箱" + (i + 1) + "商品" + (k + 1)}
                      type="number"
                      min="0"
                      placeholder="0"
                      value={box.quantities[k] || ""}
                      onChange={(e) =>
                        modify(i, {
                          quantities: d.items.map((_, j) =>
                            k === j ? e.target.value : box.quantities[j] || "",
                          ),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <div className="packGrid">
                <label>
                  包装
                  <Select
                    options={opt.pack}
                    value={box.pack}
                    onChange={(pack) => modify(i, { pack })}
                  />
                </label>
                {Object.entries({
                  size: "尺寸 cm",
                  gross: "毛重 kg",
                  net: "净重 kg",
                }).map(([k, label]) => (
                  <label key={k}>
                    {label}
                    <input
                      aria-label={"箱" + (i + 1) + label}
                      type={k === "size" ? "text" : "number"}
                      step="any"
                      value={box[k]}
                      onChange={(e) => modify(i, { [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
function Reuse({ action, cfg, close, apply, task }) {
  const [trade, T] = state(false),
    [packing, B] = state(false);
  const fields =
    cfg.keys?.filter(
      (k) =>
        Object.hasOwn(action.data.values || {}, k) &&
        !Object.hasOwn(cfg.layout.calculations || {}, k),
    ) || [];
  const [selected, S] = state(
    fields.filter((k) =>
      Object.values(cfg.layout.bindings || {}).some(
        (b) => b.key === k && b.source,
      ),
    ),
  );
  return (
    <Modal
      title="复制为新订单"
      close={close}
      foot={
        <>
          <Btn onClick={close}>取消</Btn>
          <Btn
            cls="primary"
            onClick={() =>
              task("创建独立副本", async () =>
                apply(
                  await request("reuse", {
                    id: action.id,
                    trade,
                    packing,
                    selected,
                  }),
                ),
              )
            }
          >
            核对新订单
          </Btn>
        </>
      }
    >
      <strong>
        {action.title} · {action.number}
      </strong>
      <p>
        保留客户名称。新单分配新编号和日期，不带入旧附件、备注或原文件的手动编辑。
      </p>
      {action.generic ? (
        <>
          <p>选择要沿用的填写值。计算字段将按当前模板重算。</p>
          {fields.map((k) => (
            <label key={k} className="row reuseChoice">
              <input
                type="checkbox"
                checked={selected.includes(k)}
                onChange={(e) =>
                  S(
                    e.target.checked
                      ? [...selected, k]
                      : selected.filter((x) => x !== k),
                  )
                }
              />
              {k}
            </label>
          ))}
        </>
      ) : (
        <>
          <p>默认沿用客户和商品资料，清空 PI 号、原单总金额和本次交易数据。</p>
          <label className="row reuseChoice">
            <input
              type="checkbox"
              checked={trade}
              onChange={(e) => {
                T(e.target.checked);
                B(false);
              }}
            />
            沿用数量、单价、币种、贸易国、运费与成交方式
          </label>
          <label className="row reuseChoice">
            <input
              type="checkbox"
              disabled={!trade}
              checked={packing}
              onChange={(e) => B(e.target.checked)}
            />
            沿用装箱与重量
          </label>
        </>
      )}
    </Modal>
  );
}
function ReplaceTemplate({ cfg, close, task, open }) {
  const [target, T] = state(cfg.files[0]),
    [file, F] = state(null);
  return (
    <Modal
      title="更新模板"
      close={close}
      foot={
        <>
          <Btn onClick={close}>取消</Btn>
          <Btn
            cls="primary"
            disabled={!file}
            onClick={() =>
              task("对比标记和原有绑定", async () =>
                open(
                  await request("templateUpdate", {
                    project: cfg.id,
                    target,
                    file: await upload(file),
                  }),
                ),
              )
            }
          >
            比较并匹配
          </Btn>
        </>
      }
    >
      <label>
        要更新的模板
        <Select
          options={cfg.files}
          value={target}
          onChange={(v) => {
            T(v);
            F(null);
          }}
        />
      </label>
      <label>
        新版文件
        <input
          key={target}
          type="file"
          accept={target.endsWith(".xlsx") ? ".xlsx" : ".docx"}
          onChange={(e) => F(e.target.files[0])}
        />
      </label>
      <p>沿用原文件名和标色设置。试填并保存后才启用新版，旧草稿保留原模板。</p>
    </Modal>
  );
}
function Recommendations({
  api,
  task,
  project,
  active,
  marker,
  opt,
  change,
  sourceNames,
  catalogNames,
}) {
  const [list, display] = state(null);
  const normalize = (s) =>
    s
      .trim()
      .toLowerCase()
      .replace(/[\s_()（）.：:-]/g, "");
  const aliases = {
    "customer.name": [
      "公司名称",
      "客户公司",
      "客户英文名称",
      "buyer",
      "customer",
      "customername",
    ],
    "customer.tel": ["联系电话", "tel", "phone", "电话"],
    "customer.addr": ["公司地址", "客户公司地址"],
    "product.model": ["型号", "model"],
    "product.item": ["产品英文名称", "英文名称", "英文货描"],
    "product.zh": ["产品中文名称", "中文名称"],
    "product.hs": ["hscode", "海关编码"],
    "product.battery": ["是否含电池"],
  };
  function preview(model) {
    const pending = [];
    for (const s of active) {
      if (
        s.source ||
        s.key !== s.label ||
        Object.hasOwn(opt.calculations || {}, s.key)
      )
        continue;
      const matches = Object.entries(sourceNames).filter(([k, label]) =>
        [label, ...(aliases[k] || [])].some(
          (x) => normalize(x) === normalize(s.label),
        ),
      );
      const src = model
        ? model[s.id]
        : matches.length === 1
          ? matches[0][0]
          : null;
      if (!src || !Object.hasOwn(sourceNames, src)) continue;
      pending.push({ s, src, checked: true });
    }
    display(pending);
  }
  function accept() {
    const next = { ...opt.bindings };
    const tracked = active.map((s) => ({ ...s }));
    for (const { s, src, checked } of list) {
      if (!checked) continue;
      const same = tracked.find(
        (x) =>
          x.source === src &&
          (marker(x.area) === "item") === (marker(s.area) === "item"),
      );
      let key = same?.key || sourceNames[src],
        i = 1;
      while (!same && tracked.some((x) => x.id !== s.id && x.key === key))
        key = sourceNames[src] + " · " + ++i;
      next[s.id] = { key, source: src };
      Object.assign(
        tracked.find((x) => x.id === s.id),
        next[s.id],
      );
    }
    change({ bindings: next });
    display(null);
  }
  return (
    <>
      <div className="row suggestTools">
        <Btn icon={Sparkles} onClick={() => preview(null)}>
          本机推荐绑定
        </Btn>
        {api ? (
          <Btn
            onClick={() =>
              task("等待模型推荐", async () =>
                preview(
                  await request("templateModel", {
                    api,
                    project,
                    bindingsOnly: true,
                    requested: active
                      .filter(
                        (s) =>
                          !s.source &&
                          s.key === s.label &&
                          !Object.hasOwn(opt.calculations || {}, s.key),
                      )
                      .map((s) => s.id),
                  }),
                ),
              )
            }
          >
            AI 推荐绑定
          </Btn>
        ) : (
          <small>在设置中配置模型后可使用 AI 推荐</small>
        )}
      </div>
      {list && (
        <Modal
          title="核对推荐绑定"
          wide
          close={() => display(null)}
          foot={
            <>
              <Btn onClick={() => display(null)}>取消</Btn>
              <Btn
                cls="primary"
                disabled={!list.some((r) => r.checked)}
                onClick={accept}
              >
                应用选中推荐
              </Btn>
            </>
          }
        >
          <p>只列出尚未绑定的原始标记。相同来源、同类区域可共用一个值。</p>
          {!list.length && <p>没有明确匹配的标记，可手动选择字段。</p>}
          {list.map(({ s, src, checked }, i) => (
            <label key={s.id} className="row reuseChoice">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) =>
                  display(
                    list.map((r, j) =>
                      i === j ? { ...r, checked: e.target.checked } : r,
                    ),
                  )
                }
              />
              <span>
                {s.area.file} · {s.area.loc} · {s.position}　{s.label}
              </span>
              <div className="grow" />
              <b>
                → {catalogNames[src.split(".")[0]]} · {sourceNames[src]}
              </b>
            </label>
          ))}
        </Modal>
      )}
    </>
  );
}
function FieldName({ slot, save }) {
  const [value, setValue] = state(slot.key);
  effect(() => {
    if (value.trim() !== slot.key) setValue(slot.key);
  }, [slot.key]);
  return (
    <label>
      填写名称
      <input
        aria-label="填写名称"
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          if (v.trim()) save(v.trim());
        }}
        onBlur={() => setValue(slot.key)}
      />
    </label>
  );
}
function BindingBoard({
  areas,
  current,
  select,
  opt,
  change,
  marker,
  libraries,
  api,
  task,
  project,
}) {
  const { catalogs, catalogNames, sourceNames } = availableCatalogs(libraries);
  const [focus, pick] = state(""),
    [filter, search] = state("");
  const rowPanel = ref(null);
  effect(() => {
    const el = rowPanel.current?.querySelector("button.selected");
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [current, focus]);
  const bindings = opt.bindings || {};
  const all = areas.flatMap((area) =>
    area.slots.map((s) => ({
      ...s,
      area,
      key: s.label,
      source: "",
      ...bindings[s.id],
    })),
  );
  const visible = all.filter((s) => s.area.file === current);
  const slot = visible.find((s) => s.id === focus) || visible[0];
  const active = all.filter(
    (s) => s.key && !["spare", "fixed"].includes(marker(s.area)),
  );
  const keys = new Map(active.map((s) => [s.key, s.source]));
  const shared = active.filter((s) => s.key === slot?.key);
  function set(s, key, source = "") {
    change({ bindings: { ...bindings, [s.id]: { key, source } } });
  }
  function bind(s, source) {
    if (!source) return set(s, s.label);
    const key = active.find(
      (x) =>
        x.source === source &&
        (marker(x.area) === "item") === (marker(s.area) === "item"),
    )?.key;
    let name = sourceNames[source];
    let i = 1;
    while (!key && active.some((x) => x.id !== s.id && x.key === name))
      name = sourceNames[source] + " · " + ++i;
    set(s, key || name, source);
  }
  function split(s) {
    let key = s.label,
      i = 1;
    while (active.some((x) => x.id !== s.id && x.key === key))
      key = s.label + " · " + ++i;
    set(s, key);
  }
  function setRole(area, value) {
    change({ roles: { ...opt.roles, [area.id]: value } });
  }
  if (!slot) return <p>当前文件未找到可用标记。</p>;
  const disabled = ["fixed", "spare"].includes(marker(slot.area));
  const counts = new Map();
  visible.forEach((s) => counts.set(s.rgb, (counts.get(s.rgb) || 0) + 1));
  return (
    <>
      <Recommendations
        {...{
          api,
          task,
          project,
          active,
          marker,
          opt,
          change,
          sourceNames,
          catalogNames,
        }}
      />
      <div className="mapStats">
        <strong>{all.length} 个位置</strong>
        <span>{active.filter((s) => s.source).length} 个从档案带入</span>
        <span>
          {new Set(active.filter((s) => !s.source).map((s) => s.key)).size}{" "}
          项手填
        </span>
        <span>当前文件</span>
        {[...counts].map(([rgb, n]) => (
          <span key={rgb} title={"#" + rgb}>
            <i style={{ background: "#" + rgb }} />
            {n}
          </span>
        ))}
      </div>
      <div className="mapBoard">
        <section>
          <strong>信息库</strong>
          <input
            placeholder="查找字段"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          {Object.entries(catalogs).map(([type, fields]) => (
            <React.Fragment key={type}>
              <h4>{catalogNames[type]}</h4>
              {Object.entries(fields)
                .filter(([, v]) => v.includes(filter.trim()))
                .map(([k, name]) => {
                  const source = type + "." + k;
                  return (
                    <Btn
                      key={k}
                      disabled={disabled}
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", source)
                      }
                      cls={slot.source === source ? "selected" : ""}
                      onClick={() => bind(slot, source)}
                    >
                      {name}
                    </Btn>
                  );
                })}
            </React.Fragment>
          ))}
        </section>
        <section ref={rowPanel} className="mapRows">
          <strong>模板标记</strong>
          {areas
            .filter((a) => a.file === current)
            .map((a) => (
              <div
                key={a.id}
                className={"mapRow " + (a === slot.area ? "here" : "")}
              >
                <div>
                  <small>{a.loc}</small>
                  <select
                    aria-label={a.loc}
                    value={marker(a)}
                    onChange={(e) => setRole(a, e.target.value)}
                  >
                    {Object.entries(roles).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <p>{a.context}</p>
                {visible
                  .filter((s) => s.area === a)
                  .map((s) => (
                    <Btn
                      key={s.id}
                      cls={s.id === slot.id ? "selected" : ""}
                      onClick={() => pick(s.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const src = e.dataTransfer.getData("text/plain");
                        if (
                          Object.hasOwn(sourceNames, src) &&
                          !["fixed", "spare"].includes(marker(a))
                        ) {
                          pick(s.id);
                          bind(s, src);
                        }
                      }}
                    >
                      <i style={{ background: "#" + s.rgb }} />
                      <small>{s.position}</small>
                      {s.label}{" "}
                      <span>
                        →{" "}
                        {["fixed", "spare"].includes(marker(a))
                          ? roles[marker(a)]
                          : s.key || "保留原文"}
                      </span>
                    </Btn>
                  ))}
              </div>
            ))}
        </section>
        <section>
          <strong>字段设置</strong>
          <h4>
            {slot.position} · {slot.label}
          </h4>
          {disabled ? (
            <p>此行已设为{roles[marker(slot.area)]}。调整行用途后可绑定。</p>
          ) : (
            <>
              <label>
                数据来源
                <select
                  aria-label="数据来源"
                  value={slot.key ? slot.source : "ignore"}
                  onChange={(e) =>
                    e.target.value === "ignore"
                      ? set(slot, "")
                      : e.target.value
                        ? bind(slot, e.target.value)
                        : split(slot)
                  }
                >
                  <option value="">手动填写</option>
                  <option value="ignore">保留原文</option>
                  {Object.entries(catalogs).map(([type, fields]) => (
                    <optgroup key={type} label={catalogNames[type]}>
                      {Object.entries(fields).map(([k, name]) => (
                        <option key={k} value={type + "." + k}>
                          {name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {slot.key && (
                <FieldName
                  key={slot.id + slot.source}
                  slot={slot}
                  save={(key) => set(slot, key, slot.source)}
                />
              )}
              <label>
                与其他位置共用
                <select
                  aria-label="共用字段"
                  value=""
                  onChange={(e) => {
                    if (e.target.value)
                      set(slot, e.target.value, keys.get(e.target.value));
                  }}
                >
                  <option value="">选择已有字段…</option>
                  {[...keys]
                    .filter(([k]) => k !== slot.key)
                    .map(([k, src]) => (
                      <option key={k} value={k}>
                        {k} · {src ? sourceNames[src] : "手填"}
                      </option>
                    ))}
                </select>
              </label>
              {shared.length > 1 && (
                <>
                  <h4>同步填写 · {shared.length} 处</h4>
                  {shared.map((s) => (
                    <Btn
                      key={s.id}
                      onClick={() => {
                        select(s.area.file);
                        pick(s.id);
                      }}
                    >
                      {s.area.file} · {s.area.loc} · {s.position}
                    </Btn>
                  ))}
                  <Btn onClick={() => split(slot)}>拆分为独立填写</Btn>
                </>
              )}
              <p>
                相同填写名称共用一个值。修改此处名称可单独填写。选择同一档案字段会自动关联。
              </p>
            </>
          )}
        </section>
      </div>
    </>
  );
}
function CatalogFill({ db, d, set, project }) {
  const { catalogs, catalogNames, sourceNames } = availableCatalogs(
    db.libraries,
  );
  const src = new Map(
    Object.values(project?.layout?.bindings || {})
      .filter((b) => b.source && b.key && Object.hasOwn(d.values, b.key))
      .map((b) => [b.key, b.source]),
  );
  function fill(type, row, append) {
    const values = { ...d.values };
    const origins = { ...d.origins };
    const prior = append
      ? Math.max(
          0,
          ...[...src]
            .filter(
              ([k, s]) =>
                s.startsWith(type + ".") && project.fields[k] === "item",
            )
            .map(([k]) => (values[k] ? values[k].split("\n").length : 0)),
        )
      : 0;
    for (const [k, source] of src) {
      const [group, field] = source.split(".");
      if (group !== type) continue;
      const repeat = project.fields[k] === "item";
      if (append && !repeat) continue;
      const from =
        catalogNames[type] +
        " · " +
        (row.name || row.model || row.c0) +
        " · " +
        sourceNames[source];
      origins[k] = append && origins[k] ? origins[k] + "\n" + from : from;
      let value = row[field] || "";
      if (repeat) value = value.replace(/[\r\n]+/g, " ");
      const previous = values[k] ? values[k].split("\n") : [];
      while (previous.length < prior) previous.push("");
      values[k] = append ? [...previous, value].join("\n") : value;
    }
    set({
      ...d,
      values,
      origins,
      ...(type === "customer" ? { name: row.name } : {}),
    });
  }
  return (
    <>
      {Object.keys(catalogs).map((type) => {
        if (![...src.values()].some((s) => s.startsWith(type + ".")))
          return null;
        const lib = db.libraries?.find((l) => l.id === type);
        const rows =
          type === "customer"
            ? db.customers
            : type === "product"
              ? db.products
              : lib.rows.map((r) =>
                  Object.fromEntries(r.map((v, i) => ["c" + i, v])),
                );
        const multi =
          type !== "customer" &&
          [...src].some(
            ([k, s]) =>
              s.startsWith(type + ".") && project.fields[k] === "item",
          );
        return (
          <div key={type} className="catalogFill">
            <strong>{catalogNames[type]}</strong>
            {[false, ...(multi ? [true] : [])].map((append) => (
              <select
                key={String(append)}
                aria-label={(append ? "追加" : "选择") + catalogNames[type]}
                value=""
                onChange={(e) => {
                  if (e.target.value !== "")
                    fill(type, rows[Number(e.target.value)], append);
                }}
              >
                <option value="">
                  {append
                    ? "追加一行商品…"
                    : "选择并填入" + (multi ? "（替换已有商品）" : "") + "…"}
                </option>
                {rows.map((r, i) => (
                  <option value={i} key={i}>
                    {lib
                      ? lib.rows[i].slice(0, 2).join(" · ")
                      : r.name || [r.model, r.zh || r.item].join(" · ")}
                  </option>
                ))}
              </select>
            ))}
          </div>
        );
      })}
    </>
  );
}

const calcLabels = {
  mul: "相乘 ×",
  add: "相加 +",
  sub: "相减 −",
  div: "相除 ÷",
  sum: "明细合计",
  date: "制单日期",
  number: "本单编号",
};
function RulePanel({ areas, opt, change, marker }) {
  const rows = areas.filter((a) => !["fixed", "spare"].includes(marker(a)));
  const fields = new Map();
  for (const area of rows)
    for (const s of area.slots) {
      const b = opt.bindings?.[s.id] || { key: s.label };
      if (b.key) fields.set(b.key, { role: marker(area), source: b.source });
    }
  const names = [...fields.keys()];
  const { calculations = {}, conditions = {}, groups = {}, checks = [] } = opt;
  const available = names.filter(
    (k) => !fields.get(k).source && !Object.hasOwn(calculations, k),
  );
  const free = rows.filter((a) => !Object.hasOwn(conditions, a.id));
  function choice(label, values, v, set, placeholder) {
    return (
      <select
        aria-label={label}
        value={v}
        onChange={(e) => set(e.target.value)}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {values.map((k) => (
          <option key={k} value={k}>
            {k}
          </option>
        ))}
      </select>
    );
  }
  function alter(collection, k, r) {
    const updated = { ...opt[collection] };
    if (!r) delete updated[k];
    else updated[k] = r;
    change({ [collection]: updated });
  }
  const remove = (fn) => (
    <Btn title="移除规则" aria-label="移除规则" icon={X} onClick={fn} />
  );
  return (
    <div className="rulesBox">
      <section>
        <strong>计算与自动生成</strong>
        <p>
          选择手填字段作为结果。商品明细逐行计算，明细合计写入一个单值。修改共享字段会影响所有使用位置。
        </p>
        {Object.entries(calculations).map(([key, r]) => {
          const patch = (v) => alter("calculations", key, { ...r, ...v });
          const others = names.filter((k) => k !== key);
          const row = fields.get(key)?.role === "item";
          const generated = ["date", "number"].includes(r.op);
          return (
            <div key={key} className="ruleLine">
              <b>{key}</b>
              <span>＝</span>
              <select
                aria-label={key + "生成方式"}
                value={r.op}
                onChange={(e) =>
                  alter("calculations", key, { op: e.target.value, places: 2 })
                }
              >
                {Object.entries(calcLabels)
                  .filter(
                    ([op]) => !row || !["sum", "date", "number"].includes(op),
                  )
                  .map(([op, l]) => (
                    <option key={op} value={op}>
                      {l}
                    </option>
                  ))}
              </select>
              {r.op === "date" && (
                <select
                  aria-label="日期格式"
                  value={r.format || "iso"}
                  onChange={(e) => patch({ format: e.target.value })}
                >
                  {Object.entries({
                    iso: "2026-01-02",
                    compact: "20260102",
                    cn: "2026年1月2日",
                    slash: "2026/01/02",
                  }).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
              )}
              {r.op === "number" && (
                <>
                  <input
                    placeholder="编号前缀"
                    value={r.prefix || ""}
                    onChange={(e) => patch({ prefix: e.target.value })}
                  />
                  <small>系统编号</small>
                  <input
                    placeholder="编号后缀"
                    value={r.suffix || ""}
                    onChange={(e) => patch({ suffix: e.target.value })}
                  />
                </>
              )}
              {!generated && (
                <>
                  {choice(
                    key + "第一项",
                    others.filter((k) =>
                      r.op === "sum"
                        ? fields.get(k).role === "item"
                        : row || fields.get(k).role !== "item",
                    ),
                    r.a || "",
                    (a) => patch({ a }),
                    "选择字段",
                  )}
                  {r.op !== "sum" &&
                    choice(
                      key + "第二项",
                      others.filter(
                        (k) => row || fields.get(k).role !== "item",
                      ),
                      r.b || "",
                      (b) => patch({ b }),
                      "选择字段",
                    )}
                  <select
                    aria-label={key + "精度"}
                    value={r.places ?? 2}
                    onChange={(e) => patch({ places: +e.target.value })}
                  >
                    {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} 位小数
                      </option>
                    ))}
                  </select>
                </>
              )}
              {remove(() => alter("calculations", key, null))}
            </div>
          );
        })}
        {choice(
          "添加计算规则",
          available,
          "",
          (key) => {
            if (key)
              alter("calculations", key, {
                op: fields.get(key).role === "item" ? "mul" : "sum",
                places: 2,
              });
          },
          "＋ 选择结果字段",
        )}
      </section>
      <section>
        <strong>区域显示条件</strong>
        <p>
          满足条件才保留对应的整行或段落。明细中任一项匹配即显示，“不等于”要求全部不同。已设条件优先于默认的空行处理。
        </p>
        {Object.entries(conditions).map(([id, r]) => {
          const patch = (v) => alter("conditions", id, { ...r, ...v });
          return (
            <div className="ruleLine" key={id}>
              <b>{id.replace("|", " · ")}</b>
              {choice(
                "条件字段",
                names,
                r.key || "",
                (key) => patch({ key }),
                "选择字段",
              )}
              <select
                aria-label="判断方式"
                value={r.op}
                onChange={(e) => patch({ op: e.target.value })}
              >
                {Object.entries({
                  present: "有内容",
                  empty: "为空",
                  eq: "等于",
                  ne: "不等于",
                  gt: "大于",
                  lt: "小于",
                  contains: "包含",
                }).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              {!["present", "empty"].includes(r.op) && (
                <input
                  placeholder="比较值"
                  value={r.value || ""}
                  onChange={(e) => patch({ value: e.target.value })}
                />
              )}
              {remove(() => alter("conditions", id, null))}
            </div>
          );
        })}
        <select
          value=""
          aria-label="添加显示条件"
          onChange={(e) => {
            if (e.target.value)
              alter("conditions", e.target.value, { op: "present" });
          }}
        >
          <option value="">＋ 选择区域</option>
          {free.map((a) => (
            <option key={a.id} value={a.id}>
              {a.file} · {a.loc} · {a.keys.join(" / ")}
            </option>
          ))}
        </select>
      </section>
      {rows.some((a) => marker(a) === "item") && (
        <section>
          <strong>重复明细分组</strong>
          <p>
            每个明细区按实际条数重复。需要跨文件核对行数时，填写相同组名，例如“商品”或“装箱”。留空则独立扩展。
          </p>
          {rows
            .filter((a) => marker(a) === "item")
            .map((a) => (
              <label key={a.id} className="ruleLine">
                {a.file} · {a.loc} · {a.keys.join(" / ")}
                <input
                  placeholder="分组名称"
                  value={groups[a.id] || ""}
                  onChange={(e) => alter("groups", a.id, e.target.value)}
                />
              </label>
            ))}
        </section>
      )}
      <section>
        <strong>跨文件核对</strong>
        <p>系统自动比对已绑定位置与制单数据。两个独立字段也可指定相等关系。</p>
        {checks.map((r, i) => {
          const patch = (v) =>
            change({
              checks: checks.map((c, j) => (i === j ? { ...c, ...v } : c)),
            });
          return (
            <div key={i} className="ruleLine">
              {choice(
                "核对字段一",
                names,
                r.a || "",
                (a) => patch({ a }),
                "选择字段",
              )}
              ＝
              {choice(
                "核对字段二",
                names.filter((k) => k !== r.a),
                r.b || "",
                (b) => patch({ b }),
                "选择字段",
              )}
              <select
                aria-label="核对方式"
                value={r.numeric ? "number" : "text"}
                onChange={(e) =>
                  patch({ numeric: e.target.value === "number" })
                }
              >
                <option value="text">文字相同</option>
                <option value="number">数值相等</option>
              </select>
              {remove(() =>
                change({ checks: checks.filter((_, j) => j !== i) }),
              )}
            </div>
          );
        })}
        <Btn icon={Plus} onClick={() => change({ checks: [...checks, {}] })}>
          添加核对
        </Btn>
      </section>
    </div>
  );
}
function useCalculation(d, project) {
  const [stateValue, update] = state(null);
  const options = project?.layout;
  const enabled =
    d.values &&
    (Object.keys(options?.calculations || {}).length ||
      Object.keys(options?.conditions || {}).length);
  effect(() => {
    if (!enabled) return;
    let live = true;
    const handle = setTimeout(
      () =>
        request("calculateFields", { data: d, options, fields: project.fields })
          .then((value) => {
            if (live) update({ d, ...value });
          })
          .catch((e) => {
            if (live) update({ d, error: e.message || String(e) });
          }),
      260,
    );
    return () => {
      live = false;
      clearTimeout(handle);
    };
  }, [enabled, d, options]);
  return enabled && stateValue?.d === d ? stateValue : null;
}
function TraceDetails({ job }) {
  const { trace, data } = job;
  if (!trace) {
    if (job.generic || job.external || !data.items) return null;
    const fields = new Map();
    for (const [doc, entries] of Object.entries(job.positions || {})) {
      for (const [ref, key] of Object.entries(entries)) {
        const k = key.startsWith("addr.") ? "addr" : key;
        if (!fields.has(k)) fields.set(k, []);
        fields.get(k).push(doc + " · " + ref);
      }
    }
    return (
      <div className="traceBlock">
        <h3>数据来源与计算</h3>
        {data.cartons?.map((b, i) => (
          <details key={"box" + i}>
            <summary>
              第 {i + 1} 箱 · {b.pack}
            </summary>
            {b.quantities.map(
              (v, k) =>
                +v > 0 && (
                  <p key={k}>
                    {data.items[k].model} × {v}
                  </p>
                ),
            )}
            <p>
              毛重 {b.gross} kg · 净重 {b.net} kg · {b.size} cm
            </p>
          </details>
        ))}
        {[
          [data, data.origins],
          ...data.items.map((p, i) => [p, data.itemOrigins?.[i]]),
        ].map(([row, origin], i) => (
          <details key={i}>
            <summary>
              {i ? "商品 " + i + " · " + row.model : "客户与订单"}
            </summary>
            {Object.entries(row)
              .filter(
                ([k, v]) =>
                  labels[k] &&
                  typeof v === "string" &&
                  v &&
                  !(
                    i &&
                    data.cartons?.length &&
                    ["pack", "cases", "net", "gross", "size"].includes(k)
                  ),
              )
              .map(([k, v]) => (
                <p key={k}>
                  {labels[k]}　{v}
                  <small>
                    {origin?.[k] || "本单录入"}　
                    {(
                      fields.get(i ? "items." + (i - 1) + "." + k : k) || []
                    ).join("、")}
                  </small>
                </p>
              ))}
            {i > 0 && (
              <p>
                商品金额　{row.qty} × {row.unit}
              </p>
            )}
          </details>
        ))}
      </div>
    );
  }
  const refs = new Map();
  for (const [file, entries] of Object.entries(trace.locations || {}))
    for (const [ref, entry] of Object.entries(entries)) {
      for (const k of entry.keys) {
        if (!refs.has(k)) refs.set(k, []);
        refs.get(k).push(file + " · " + ref);
      }
    }
  return (
    <div className="traceBlock">
      <h3>数据来源与使用位置</h3>
      <p>
        核对 {Object.keys(trace.locations).length} 份文件，{trace.hidden.length}{" "}
        个区域按条件隐藏。
      </p>
      {trace.hidden.map((id) => (
        <small key={id}>{id.replace("|", " · ")} 已隐藏</small>
      ))}
      {Object.entries(data.values).map(([k, v]) => {
        const refsFor = refs.get(k) || [];
        const rule = job.layout.calculations?.[k];
        return (
          <details key={k}>
            <summary>
              {k} · {refsFor.length} 处
            </summary>
            <p>{trace.computed[k] || data.origins?.[k] || "手动填写"}</p>
            {rule &&
              ["a", "b"]
                .filter((x) => rule[x])
                .map((x) => (
                  <p key={x}>
                    {rule[x]}　{data.values[rule[x]]}
                  </p>
                ))}
            <b>{v || "未填写"}</b>
            {refsFor.map((ref) => (
              <small key={ref}>{ref}</small>
            ))}
          </details>
        );
      })}
    </div>
  );
}

function TemplateDesigner({
  draft,
  task,
  close,
  onSave,
  api,
  libraries,
  restore,
}) {
  const { cfg, areas, history } = draft,
    builtin = cfg.id === "export";
  const [opt, setOpt] = state(draft.options),
    [tab, setTab] = state(0),
    [result, show] = state(null),
    [index, choose] = state(0),
    [pg, page] = state(0),
    [pic, image] = state(""),
    [num, count] = state(5),
    [long, expand] = state(true),
    [free, noFee] = state(false),
    [version, pick] = state(""),
    [current, select] = state(cfg.files[0]);
  const [reports, setReports] = state([]);
  const args = { project: cfg.id, options: opt };
  const change = (v) => {
    setReports([]);
    setOpt({ ...opt, ...v });
    show(null);
    pick("");
  };
  const marker = (r) => opt.roles[r.id] || r.role;
  const flag = (k, label) => (
    <label className="tick">
      <input
        type="checkbox"
        checked={!!opt[k]}
        onChange={(e) =>
          change({
            [k]: e.target.checked,
            ...(k === "onePage"
              ? { pageMode: e.target.checked ? "force" : "template" }
              : {}),
          })
        }
      />
      {label}
    </label>
  );
  const group = (k, caption, keep, n) => (
    <div className="designGroup">
      <h3>{caption}</h3>
      <div className="row">
        <select
          aria-label={caption}
          value={opt[k] === 0 ? "auto" : "fixed"}
          onChange={(e) => change({ [k]: e.target.value === "auto" ? 0 : n })}
        >
          <option value="auto">按需扩展</option>
          <option value="fixed">指定上限</option>
        </select>
        {opt[k] !== 0 && (
          <input
            aria-label={caption + "上限"}
            type="number"
            min="1"
            max="1000"
            value={opt[k]}
            onChange={(e) => change({ [k]: e.target.value })}
          />
        )}
      </div>
      {flag(
        keep,
        "保留空行" +
          (opt[keep]
            ? "（预留 " + (opt[k] || (builtin ? n : 1)) + " 行）"
            : ""),
      )}
    </div>
  );
  effect(() => {
    let live = true;
    image("");
    if (result)
      request("thumb", { path: result[index].path, page: pg })
        .then((p) => {
          if (live) image(p);
        })
        .catch(() => {
          if (live) image("error");
        });
    return () => {
      live = false;
    };
  }, [result, index, pg]);
  const test = () =>
    task("正在生成试填样张和打印预览", async () => {
      setReports([]);
      const r = await request("templateTest", { ...args, n: num, long, free });
      choose(0);
      page(0);
      show(r);
    });
  const batch = () =>
    task("正在逐组试填并检查文件", async () => {
      const results = [];
      const limit = Number(opt.item) || 20;
      for (const n of [
        ...new Set([1, 5, 10, 20].map((x) => Math.min(limit, x))),
      ]) {
        const canLong = (!+opt.address || +opt.address >= 6) && n > 1;
        for (const skipFee of [false, true]) {
          const title =
            n +
            " 项" +
            (canLong ? " · 长文本" : "") +
            (skipFee ? " · 无运费" : " · 有运费");
          try {
            const files = await request("templateTest", {
              ...args,
              n,
              long: canLong,
              free: skipFee,
            });
            results.push({ title, files, n, canLong, skipFee });
          } catch (e) {
            results.push({ title, error: e.message || String(e) });
          }
        }
      }
      setReports(results);
      choose(0);
      page(0);
      const first = results.find((r) => r.files);
      show(first?.files || null);
      if (first) {
        count(first.n);
        expand(first.canLong);
        noFee(first.skipFee);
      }
    });
  const steps = [
    builtin ? "确认区域" : "字段绑定",
    builtin ? "行数与排版" : "规则与排版",
    "试填与检查",
  ];
  return (
    <Modal
      wide
      title={cfg.name + " · 模板设置"}
      close={close}
      foot={
        <>
          <small>
            {result
              ? "试填完成 · 保存后对新资料生效"
              : "试填不占用发票号，不修改原文件"}
          </small>
          <div className="grow" />
          {tab > 0 && (
            <Btn icon={ChevronLeft} onClick={() => setTab(tab - 1)}>
              上一步
            </Btn>
          )}
          {tab < 2 ? (
            <Btn
              cls="primary"
              disabled={
                tab === 1 &&
                (["item", "address"].some(
                  (k) =>
                    opt[k] !== 0 &&
                    (!Number.isInteger(+opt[k]) ||
                      +opt[k] < 1 ||
                      +opt[k] > 1000),
                ) ||
                  (opt.auto &&
                    (!Number.isInteger(+opt.minimum) ||
                      +opt.minimum < 5 ||
                      +opt.minimum > 400)))
              }
              onClick={() => {
                setTab(tab + 1);
                if (tab === 1) {
                  count(Math.min(5, Number(opt.item) || 5));
                  expand(!opt.address || +opt.address >= 6);
                  show(null);
                }
              }}
            >
              下一步
              <ChevronRight />
            </Btn>
          ) : (
            <Btn
              cls="primary"
              icon={Save}
              disabled={!result}
              onClick={() =>
                task("保存模板设置", async () =>
                  onSave(
                    await request("templateSave", {
                      ...args,
                      version: history.length,
                    }),
                  ),
                )
              }
            >
              保存设置
            </Btn>
          )}
        </>
      }
    >
      <div className="designer">
        {draft.restore && (
          <p className="notice">
            已载入 {draft.restore} 的文件和设置，试填保存后作为新版本使用。
          </p>
        )}
        {draft.report && (
          <details open={tab === 0} className="matchReport">
            <summary>
              新版对比　
              {["保留", "移动", "新增", "待确认", "未匹配"]
                .map(
                  (k) =>
                    k + " " + draft.report.filter((r) => r.status === k).length,
                )
                .join("　")}
            </summary>
            {draft.report.map((r, i) => (
              <div
                key={i}
                className={["保留", "移动"].includes(r.status) ? "" : "warn"}
              >
                <b>
                  {r.status} · {r.label}
                </b>
                　{r.old || ""} {r.new ? "→ " + r.new : ""}
              </div>
            ))}
          </details>
        )}
        <div className="row phases">
          {steps.map((s, i) => (
            <strong key={s} className={tab === i ? "on" : ""}>
              {i + 1}　{s}
            </strong>
          ))}
          <div className="grow" />
          {history.length > 0 && (
            <select
              aria-label="恢复历史设置"
              value={version}
              onChange={(e) => {
                let i = e.target.value;
                if (i === "") return;
                if (history[i].different)
                  return task("读取历史模板", async () =>
                    restore(
                      await request("templateRestore", {
                        project: cfg.id,
                        index: +i,
                        version: history.length,
                      }),
                    ),
                  );
                pick(i);
                setReports([]);
                show(null);
                setOpt({
                  ...history[i].options,
                  pageMode:
                    history[i].options.pageMode ||
                    (history[i].options.onePage ? "force" : "template"),
                  roles: { ...history[i].options.roles },
                });
                setTab(0);
              }}
            >
              <option value="">恢复历史设置…</option>
              {history
                .map((h, i) => (
                  <option value={i} key={i}>
                    版本 {i + 1}　{h.date}
                    {h.different ? "（旧文件）" : ""}
                  </option>
                ))
                .reverse()}
            </select>
          )}
        </div>
        {tab === 0 && (
          <>
            <div className="row">
              <p>
                {builtin
                  ? "内置模板已关联各份单据的字段。下一步可调整行数和打印方式。"
                  : "点击标记后选择左侧字段，或把字段拖到标记上。商品明细按行扩展。"}
              </p>
              <div className="grow" />
              {!builtin && api && (
                <Btn
                  icon={Sparkles}
                  cls="outline"
                  onClick={() =>
                    task("分析模板标记", async () =>
                      change({
                        roles: {
                          ...opt.roles,
                          ...(await request("templateModel", {
                            project: cfg.id,
                            api,
                          })),
                        },
                      }),
                    )
                  }
                >
                  模型辅助识别
                </Btn>
              )}
            </div>
            <div className="row sheets">
              {cfg.files.map((f) => (
                <Btn
                  key={f}
                  cls={current === f ? "selected" : ""}
                  onClick={() => select(f)}
                >
                  {f}
                </Btn>
              ))}
            </div>
            {!builtin ? (
              <BindingBoard
                {...{
                  areas,
                  current,
                  select,
                  opt,
                  change,
                  marker,
                  libraries,
                  api,
                  task,
                  project: cfg.id,
                }}
              />
            ) : (
              <div className="drawRows">
                {areas
                  .filter((r) => r.file === current)
                  .map((r) => (
                    <div key={r.id} className={"designRow " + marker(r)}>
                      <small>{r.loc}</small>
                      <div>{r.keys.join("　·　")}</div>
                      <b>{roles[marker(r)]}</b>
                    </div>
                  ))}
              </div>
            )}
            <p>
              {builtin
                ? "地址和商品可自动增加，报关单保留原有空栏。中文合同只在有带电商品时生成。"
                : "相邻的同类预留行只需保留首行作为样例。标为“移除预留行”的整行会从成品中删除，请确认没有要保留的内容。"}
            </p>
          </>
        )}
        {tab === 1 && (
          <>
            {!builtin && <RulePanel {...{ areas, opt, change, marker }} />}
            <div className="grid">
              {group("address", "地址行数", "keepAddress", 4)}
              {group("item", "商品项数", "keepItems", 5)}
              <div className="designGroup">
                <h3>行高与换行</h3>
                {flag("auto", "按字号、列宽和内容自动调整 Excel 行高")}
                {opt.auto && (
                  <label className="tick">
                    最小行高{" "}
                    <input
                      type="number"
                      min="5"
                      max="400"
                      value={opt.minimum}
                      onChange={(e) => change({ minimum: e.target.value })}
                    />{" "}
                    磅
                  </label>
                )}
                <p>优先换行，保留列宽。手动指定的行高优先。</p>
              </div>
              <div className="designGroup">
                <h3>打印与分页</h3>
                {flag("repeat", "续页重复商品表头")}
                {builtin ? (
                  <>
                    <PageMode
                      mode={
                        opt.pageMode || (opt.onePage ? "force" : "template")
                      }
                      onChange={(pageMode) =>
                        change({ pageMode, onePage: pageMode === "force" })
                      }
                    />
                    <p>
                      {opt.pageMode === "smart"
                        ? "四份单据各自尝试排成一页，内容过多时自动分页。"
                        : opt.onePage
                          ? "打印预览每份单据限一页。内容多时文字会很小。"
                          : "保留模板的版式和分页规则。"}
                    </p>
                  </>
                ) : (
                  flag("onePage", "Excel 缩放至一页")
                )}
                {builtin &&
                  !opt.onePage &&
                  flag("totals", "发票、箱单每页页脚也显示整单合计")}
                {!builtin && flag("hideEmpty", "删除内容为空或为零的条件行")}
              </div>
            </div>
            <p>
              可指定 1–1000 行，最小行高可设为 5–400
              磅。超出上限会提示调整，不会截断内容。
              {builtin
                ? "无运费时删除运费行。运费和合计一起排在最后。"
                : "Word 按段落和表格自然分页。"}
            </p>
          </>
        )}
        {tab === 2 && (
          <>
            <div className="row sheets">
              {[
                1,
                5,
                10,
                20,
                ...(opt.item && ![1, 5, 10, 20].includes(Number(opt.item))
                  ? [Number(opt.item)]
                  : []),
              ].map((n) => (
                <Btn
                  key={n}
                  cls={num === n ? "selected" : "outline"}
                  disabled={+opt.item > 0 && n > +opt.item}
                  onClick={() => {
                    count(n);
                    show(null);
                  }}
                >
                  {n} 项
                </Btn>
              ))}
              <label className="tick">
                <input
                  type="checkbox"
                  checked={long}
                  disabled={+opt.address > 0 && +opt.address < 6}
                  onChange={(e) => {
                    expand(e.target.checked);
                    show(null);
                  }}
                />
                六行地址和长货描
              </label>
              <label className="tick">
                <input
                  type="checkbox"
                  checked={free}
                  onChange={(e) => {
                    noFee(e.target.checked);
                    show(null);
                  }}
                />
                无运费
              </label>
              <div className="grow" />
              <Btn onClick={batch}>批量试填检查</Btn>
              <Btn icon={Eye} cls="primary" onClick={test}>
                生成样张
              </Btn>
            </div>
            {!!reports.length && (
              <div className="sampleRuns">
                {reports.map((r) => (
                  <Btn
                    key={r.title}
                    disabled={!r.files}
                    cls={r.files === result ? "selected" : ""}
                    onClick={() => {
                      choose(0);
                      page(0);
                      count(r.n);
                      expand(r.canLong);
                      noFee(r.skipFee);
                      show(r.files);
                    }}
                  >
                    {r.title}　
                    {r.error ||
                      (r.files.some((f) => f.warnings?.length)
                        ? "需复核"
                        : "通过")}
                  </Btn>
                ))}
              </div>
            )}
            {result && (
              <div className="sampleReport">
                {result.length} 份文件 · 共{" "}
                {result.reduce((n, f) => n + f.pages, 0)} 页 · 按条件隐藏{" "}
                {result[0].hidden || 0} 个区域
                <p>
                  检查文字空页、常见公式报错和规则匹配。请查看实际换行和分页。
                </p>
                {result.flatMap((f) =>
                  (f.warnings || []).map((w) => (
                    <p className="warn" key={f.file + w}>
                      {f.file} · {w}
                    </p>
                  )),
                )}
              </div>
            )}
            {!result ? (
              <div className="sampleEmpty">
                <FileCheck2 />
                <h3>先试填，再保存</h3>
                <p>使用示例数据检查换行、分页和合计位置，不会创建正式订单。</p>
              </div>
            ) : (
              <>
                <div className="row sheets">
                  {result.map((f, i) => (
                    <Btn
                      key={f.path}
                      cls={index === i ? "selected" : ""}
                      onClick={() => {
                        choose(i);
                        page(0);
                      }}
                    >
                      {f.file} · {f.pages} 页
                    </Btn>
                  ))}
                  <div className="grow" />
                  <Btn
                    title="上一页"
                    icon={ChevronLeft}
                    disabled={!pg}
                    onClick={() => page(pg - 1)}
                  />
                  {pg + 1} / {result[index].pages}
                  <Btn
                    title="下一页"
                    icon={ChevronRight}
                    disabled={pg + 1 >= result[index].pages}
                    onClick={() => page(pg + 1)}
                  />
                </div>
                <div className="samplePaper" key={index + "-" + pg}>
                  {pic === "error" ? (
                    "预览加载失败，请重新试填"
                  ) : pic ? (
                    <img alt="试填样张" src={pic} />
                  ) : (
                    "正在读取预览…"
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function Project({ onSave, close, task, api, libraries }) {
  const [draft, view] = state(null);
  const [name, N] = state(""),
    [files, F] = state([]),
    [color, C] = state(["全部"]),
    [extra, extraColor] = state("#E5484D"),
    [kind, K] = state(0),
    file = ref();
  if (draft)
    return (
      <TemplateDesigner {...{ draft, task, close, onSave, api, libraries }} />
    );
  return (
    <Modal
      title="新建模板项目"
      close={close}
      foot={
        <Btn
          cls="primary"
          disabled={!files.length || !name.trim() || !color.length}
          onClick={() =>
            task("识别模板字段", async () =>
              view(
                await request("project", {
                  draft: true,
                  name: name.trim(),
                  inputs: files,
                  color,
                }),
              ),
            )
          }
        >
          识别并配置
        </Btn>
      }
    >
      <div className="choices">
        {["从模板开始", "导入 Skill"].map((s, i) => (
          <Btn
            key={s}
            icon={i ? FolderInput : Plus}
            cls={i === kind ? "selected" : ""}
            onClick={() => K(i)}
          >
            {s}
          </Btn>
        ))}
      </div>
      <label>
        项目名称
        <input value={name} onChange={(e) => N(e.target.value)} />
      </label>
      <label>识别字体颜色</label>
      <div className="colorPick">
        {[
          "全部",
          "红色",
          "蓝色",
          "绿色",
          "紫色",
          "橙色",
          "黄色",
          ...color.filter((c) => c.startsWith("#")),
        ].map((c) => (
          <Btn
            key={c}
            aria-pressed={color.includes(c)}
            cls={color.includes(c) ? "selected" : ""}
            onClick={() =>
              C(
                c === "全部"
                  ? ["全部"]
                  : color.includes(c)
                    ? color.filter((x) => x !== c)
                    : [...color.filter((x) => x !== "全部"), c],
              )
            }
          >
            {c === "全部" ? "所有彩色" : c}
          </Btn>
        ))}
        <input
          type="color"
          aria-label="自定义颜色"
          value={extra}
          onChange={(e) => extraColor(e.target.value)}
        />
        <Btn
          onClick={() =>
            C([
              ...new Set([
                ...color.filter((x) => x !== "全部"),
                extra.toUpperCase(),
              ]),
            ])
          }
        >
          添加颜色
        </Btn>
      </div>
      <Btn cls="upload" icon={UploadCloud} onClick={() => file.current.click()}>
        {kind ? "添加 ZIP 或 SKILL.md 和模板" : "添加模板和参考资料"}
      </Btn>
      <input
        ref={file}
        hidden
        multiple
        type="file"
        accept=".xlsx,.docx,.md,.zip,.csv"
        onChange={(e) => {
          const inputs = Array.from(e.target.files);
          task("读取附件", async () =>
            F([...files, ...(await Promise.all(inputs.map(upload)))]),
          );
          e.target.value = "";
        }}
      />
      {files.map((a) => (
        <Btn
          key={a.id}
          icon={X}
          onClick={() => F(files.filter((b) => b !== a))}
        >
          {a.name}
        </Btn>
      ))}
      <p>
        支持 .xlsx 和 .docx
        中直接设置的字体颜色。所有彩色会跳过纯黑、纯白。同名标记默认分开，可在下一步共用或保留原文。信息表与
        Skill
        说明可作为参考文件保存，不执行导入代码。报关主项目使用原有专用规则。
      </p>
    </Modal>
  );
}
function SettingsPanel({ db, close, task, update }) {
  const [url, U] = state(db.prefs.api?.url || ""),
    [model, M] = state(db.prefs.api?.model || ""),
    [key, K] = state("");
  return (
    <Modal
      close={close}
      title="工作台设置"
      foot={
        <Btn
          cls="primary"
          onClick={() =>
            task("保存设置", async () => {
              if (
                url &&
                !/^https:\/\//.test(url) &&
                !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)
              )
                throw Error("请输入 HTTPS 或本机地址");
              if (key && url) await request("credential", { url, secret: key });
              await update({ api: url && model ? { url, model } : null });
              close();
            })
          }
        >
          保存设置
        </Btn>
      }
    >
      <h3>识别模型</h3>
      <p>
        默认在 Mac 本地识别。可接入支持 Chat Completions 的服务。密钥仅写入 Mac
        钥匙串。每次发送前会要求确认。
      </p>
      <label>
        完整接口地址
        <input
          type="url"
          placeholder="https://…/v1/chat/completions"
          value={url}
          onChange={(e) => U(e.target.value.trim())}
        />
      </label>
      <label>
        模型名称
        <input
          value={model}
          placeholder="服务商提供的模型 ID"
          onChange={(e) => M(e.target.value.trim())}
        />
      </label>
      <label>
        API 密钥
        <input
          value={key}
          type="password"
          placeholder="留空时沿用该地址已有密钥"
          onChange={(e) => K(e.target.value)}
        />
      </label>
      <h3>本机存储</h3>
      {[db.root, db.archive, db.tpl].map((p, i) => (
        <button
          key={p}
          className="line"
          onClick={() => request("reveal", { path: p })}
        >
          <FolderClosed />
          <div>
            {["草稿与数据库", "报关归档", "主版本模板"][i]}
            <small>{p}</small>
          </div>
        </button>
      ))}
    </Modal>
  );
}
const rulesText = [
  "制作日期与发票号一致",
  "客户名称、地址及电话",
  "商品数量、单价及总金额",
  "成交方式与运费栏",
  "箱数、包装及尺寸",
  "毛重、净重与合计",
  "商品 HS 编码和中文名称",
  "含电池货描与中文合同",
  "报关单多余商品行",
  "运费分摊与申报总额",
];
function searchKey(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s_\-‐‑‒–—−/]+/gu, "");
}

function Home({ db, reload, task, update, review, alert }) {
  const [pid, PID] = state(db.prefs.project || "export"),
    [page, P] = state("工作台"),
    [pop, O] = state(""),
    [q, Q] = state(""),
    [archives, setArchives] = state(null),
    [inputs, F] = state([]),
    [collapsed, H] = state(false),
    [note, N] = state(""),
    [api, A] = state(false),
    [data, D] = state(null),
    [raw, R] = state(""),
    [row, Y] = state({}),
    [status, G] = state("全部"),
    [action, setAction] = state(null);
  const file = ref(),
    search = ref(),
    main = ref();
  const cfg = db.projects.find((p) => p.id === pid) || db.projects[0],
    custom = cfg.id !== "export",
    isProduct = page === navs[1],
    query = searchKey(q),
    match = (s) => !query || searchKey(s).includes(query),
    matchesRecord = (r) => Object.values(r).some(match);
  const deletedView = page === "历史记录" && status === "已删除";
  const missingView = page === "历史记录" && status === "文件缺失";
  effect(() => {
    if (
      pop === "more" &&
      action?.archive &&
      db.missing?.some((j) => j.id === action.id)
    )
      O("");
    if (pop === "missing") {
      const updated = db.missing?.find((j) => j.id === action.id);
      if (!updated) O("");
      else if (updated !== action) setAction(updated);
    }
  }, [db, action, pop]);
  const searchArchives =
    !!query &&
    !custom &&
    !deletedView &&
    !missingView &&
    (page === "工作台" || page === "历史记录") &&
    (db.history.length > 0 || db.jobs.some((j) => j.archive));
  effect(() => {
    if (!searchArchives || archives?.db === db) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const index = await request("archiveSearch");
        if (active) setArchives({ db, index });
      } catch {
        if (active) setArchives({ db, index: {}, failed: true });
      }
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchArchives, db, archives]);
  function findOrder(j) {
    if (!query || [j.title, j.number, j.date].some(match)) return j;
    const record = archives?.index[j.archive];
    const hit = [
      j.data?.pi,
      j.data?.country,
      ...(j.search || []),
      ...(record?.terms || []),
      ...(record?.files || []),
      j.archive?.split("/").pop(),
    ].find(match);
    return hit ? { ...j, hit } : null;
  }
  const jobs = (
    deletedView
      ? db.deleted
      : missingView
        ? db.missing || []
        : [...db.jobs, ...db.history]
  )
    .filter(
      (j) =>
        j.project === cfg.id &&
        (missingView ||
          deletedView ||
          status === "全部" ||
          status === (j.archive ? "已完成" : "待审查")),
    )
    .map(findOrder)
    .filter(Boolean)
    .sort((a, b) =>
      deletedView
        ? b.deletedAt.localeCompare(a.deletedAt)
        : (b.date + b.number).localeCompare(a.date + a.number),
    );
  function changeDraft(j, restore, confirmedNumber) {
    task(restore ? "恢复草稿" : "删除草稿", async () => {
      const result = await request(restore ? "restoreDraft" : "deleteDraft", {
        id: j.id,
        rev: j.rev,
        confirmedNumber: confirmedNumber || null,
      });
      if (result.conflict) {
        setAction({ ...j, next: result.next, date: result.date });
        O("numberConflict");
        return;
      }
      close();
      setAction(null);
      await reload();
      if (restore)
        alert(
          result.number === j.number
            ? "已恢复到待审查列表"
            : "已用新编号 " + result.number + " 恢复到待审查列表",
        );
    });
  }
  function go(s, searchText = "") {
    P(s);
    O("");
    Q(searchText);
    G("全部");
    main.current?.scrollTo(0, 0);
  }
  const select = (p) => {
    PID(p.id);
    go("工作台");
    F([]);
    N("");
    task("", () => update({ project: p.id }));
  };
  const close = () => O("");
  const nav = (s, ic) => (
    <Btn
      key={s}
      cls={page === s ? "selected" : ""}
      icon={ic}
      onClick={() => go(s)}
    >
      {s}
    </Btn>
  );
  const add = (files) =>
    task("在本机读取附件", async () => {
      let a = await Promise.all([...files].map(upload));
      F((prev) => [...prev, ...a]);
    });
  effect(() => {
    const key = (e) => {
      if (e.key === "Escape") close();
      if (e.metaKey && e.key.toLowerCase() === "k" && !pop) {
        e.preventDefault();
        go("历史记录", q);
        search.current?.focus();
      }
    };
    const paste = (e) => {
      if (!pop && page === "工作台" && e.clipboardData.files.length) {
        e.preventDefault();
        add(Array.from(e.clipboardData.files));
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("paste", paste);
    };
  }, [pop, page, q]);
  function generate() {
    task(api ? "等待模型返回订单信息" : "读取订单与产品档案", async () => {
      if (custom) {
        D({
          name: "",
          values: Object.fromEntries(cfg.keys.map((k) => [k, ""])),
        });
        R("");
      } else {
        const r = await request("extract", {
          inputs,
          note,
          api: api && db.prefs.api ? db.prefs.api : null,
        });
        D(r.data);
        R(r.raw);
      }
      O("confirm");
    });
  }
  function list(items) {
    return (
      <div className="list">
        <div className="tr head">
          <span>客户</span>
          <span>发票编号</span>
          <span>日期</span>
          <span>{deletedView || missingView ? "操作" : "状态"}</span>
          <span />
        </div>
        {items.map((j) => (
          <div
            className={deletedView || missingView ? "tr deletedDraft" : "tr"}
            key={j.id || j.archive}
            onClick={
              deletedView || missingView
                ? undefined
                : () =>
                    j.history
                      ? request("reveal", { path: j.archive })
                      : review(j.id)
            }
          >
            <strong>
              <i>
                {flag(
                  j.data?.country || j.title.match(/^[\u4e00-\u9fa5]+/)?.[0],
                )}
              </i>
              <div className="orderTitle">
                {j.title}
                {j.hit && <small title={j.hit}>{j.hit}</small>}
              </div>
            </strong>
            <span>{j.number}</span>
            <span>{j.date}</span>
            {missingView ? (
              <Btn
                icon={Info}
                cls="link"
                onClick={() => {
                  setAction(j);
                  O("missing");
                }}
              >
                查看详情
              </Btn>
            ) : deletedView ? (
              <Btn
                icon={RotateCcw}
                cls="link"
                onClick={() => changeDraft(j, true)}
              >
                恢复
              </Btn>
            ) : (
              <>
                <span>
                  <b className={"dot " + (j.archive ? "green" : "")} />
                  {j.archive ? "已完成" : "待审查"}
                </span>
                <Btn
                  icon={j.history ? FolderClosed : Ellipsis}
                  title="查看操作"
                  onClick={(e) => {
                    if (!j.history) {
                      e.stopPropagation();
                      setAction(j);
                      O("more");
                    }
                  }}
                />
              </>
            )}
          </div>
        ))}
        {searchArchives && archives?.db !== db ? (
          <p className="empty">正在检索历史资料…</p>
        ) : (
          <>
            {!items.length && <p className="empty">暂无匹配的资料</p>}
            {searchArchives &&
              (archives?.failed ||
                Object.values(archives?.index || {}).some(
                  (entry) => !entry.stamp,
                )) && (
                <p className="warn">
                  部分历史文件暂时无法读取，请确认文件可用后刷新。
                </p>
              )}
          </>
        )}
      </div>
    );
  }
  return (
    <div className={"shell " + (collapsed ? "compact" : "")}>
      <aside>
        <div className="brand">
          <span>
            <Layers />
          </span>
          DocFlow
        </div>
        {nav("工作台", HomeIcon)}
        {nav("历史记录", History)}
        <small>我的项目</small>
        <div className="projects">
          {db.projects.map((p) => (
            <Btn
              key={p.id}
              cls={cfg.id === p.id ? "activeProject" : ""}
              icon={FolderClosed}
              onClick={() => select(p)}
            >
              <span>{p.name}</span>
            </Btn>
          ))}
        </div>
        <Btn icon={Plus} onClick={() => O("project")}>
          新建项目
        </Btn>
        <small>资料管理</small>
        {navs.map((s, i) => nav(s, [User, Box, ClipboardList, BookOpen][i]))}
        {nav("自定义信息库", Layers)}
        <div className="grow" />
        <Btn icon={Settings} onClick={() => O("settings")}>
          设置
        </Btn>
      </aside>
      <main ref={main}>
        <header className="toolbar">
          <Btn icon={PanelLeft} onClick={() => H(!collapsed)} />
          <div className="bar" />
          <Btn cls="project" onClick={() => O("projects")}>
            {cfg.name}
            <ChevronDown />
          </Btn>
          <div className="grow" />
          <div className="row search">
            <Search />
            <input
              ref={search}
              value={q}
              placeholder="搜索客户、资料或型号…"
              onChange={(e) => Q(e.target.value)}
            />
            <span>⌘K</span>
          </div>
          <Btn
            icon={RotateCcw}
            title="刷新"
            onClick={() => task("刷新资料库", reload)}
          />
          <button className="avatar" onClick={() => O("settings")} />
        </header>
        <div className="wrap">
          <h1>{page === "工作台" ? "新建资料" : page}</h1>
          {page === "工作台" && (
            <>
              <div
                className="composer"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.add("drag");
                }}
                onDragLeave={(e) => e.currentTarget.classList.remove("drag")}
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove("drag");
                  add(Array.from(e.dataTransfer.files));
                }}
              >
                <input
                  type="file"
                  multiple
                  hidden
                  ref={file}
                  accept=".xlsx,.pdf,.png,.jpeg,.jpg,.docx,.csv,.txt,.json"
                  onChange={(e) => {
                    add(Array.from(e.target.files));
                    e.target.value = "";
                  }}
                />
                <button className="drop" onClick={() => file.current.click()}>
                  <img src={folder} />
                  <b>
                    {inputs.length
                      ? "已添加 " + inputs.length + " 个附件"
                      : "拖入文件，或粘贴截图"}
                  </b>
                  <span>PDF　·　Excel　·　Word　·　PNG　·　JPG</span>
                </button>
                <div className="inputbox">
                  <textarea
                    value={note}
                    onChange={(e) => N(e.target.value)}
                    placeholder={custom ? "项目备注…" : "补充本次订单要求…"}
                  />
                  <div className="row">
                    <Btn icon={AttachIcon} onClick={() => file.current.click()}>
                      添加附件
                    </Btn>
                    <div className="grow" />
                    {!custom && (
                      <div className="model">
                        <Network />
                        <select
                          value={api ? "remote" : "local"}
                          onChange={(e) => {
                            if (e.target.value === "config") O("settings");
                            else A(e.target.value === "remote");
                          }}
                        >
                          <option value="local">本机识别</option>
                          {db.prefs.api && (
                            <option value="remote">{db.prefs.api.model}</option>
                          )}
                          <option value="config">配置模型…</option>
                        </select>
                        <ChevronDown />
                      </div>
                    )}
                    <Btn cls="primary" onClick={generate}>
                      生成资料
                      <ArrowRight />
                    </Btn>
                  </div>
                </div>
                {!!inputs.length && (
                  <div className="chips">
                    {inputs.map((f) => (
                      <Btn
                        key={f.id}
                        icon={File}
                        onClick={() => F(inputs.filter((a) => a.id !== f.id))}
                      >
                        {f.name}
                        <X />
                      </Btn>
                    ))}
                  </div>
                )}
              </div>
              <div className="row recent">
                <h2>{query ? "搜索结果 · " + jobs.length : "最近资料"}</h2>
                <div className="grow" />
                {query &&
                  !custom &&
                  [db.customers, db.products].map((rows, i) => {
                    const count = rows.filter(matchesRecord).length;
                    return (
                      count > 0 && (
                        <Btn
                          key={navs[i]}
                          cls="link"
                          onClick={() => go(navs[i], q)}
                        >
                          {navs[i]}（{count}）
                        </Btn>
                      )
                    );
                  })}
                <Btn cls="link" onClick={() => go("历史记录", q)}>
                  查看全部
                  <ChevronRight />
                </Btn>
              </div>
              {list(query ? jobs : jobs.slice(0, 6))}
            </>
          )}
          {page === "历史记录" && (
            <>
              <div className="row filters">
                <small>
                  共 {jobs.length} 条记录 ·{" "}
                  {deletedView
                    ? "恢复后可继续审查"
                    : missingView
                      ? "文件放回原处后刷新即可重新显示"
                      : "历史文件夹可在访达中打开"}
                </small>
                <div className="grow" />
                <Select
                  value={status}
                  options={["全部", "待审查", "已完成", "已删除", "文件缺失"]}
                  onChange={G}
                />
              </div>
              {list(jobs)}
            </>
          )}
          {[navs[0], navs[1]].includes(page) && (
            <>
              <div className="row filters">
                <p>主版本档案 · 保存前自动备份</p>
                <div className="grow" />
                <Btn
                  cls="outline"
                  icon={FolderClosed}
                  onClick={() =>
                    request("office", { path: db.tpl + "/" + page + ".xlsx" })
                  }
                >
                  打开原表
                </Btn>
                <Btn
                  cls="primary"
                  icon={Plus}
                  onClick={() => {
                    Y({});
                    O("edit");
                  }}
                >
                  添加
                </Btn>
              </div>
              <div className="list">
                {(isProduct ? db.products : db.customers)
                  .filter(matchesRecord)
                  .map((a, i) => (
                    <button
                      key={i}
                      className="line"
                      onClick={() => {
                        Y(a);
                        O("edit");
                      }}
                    >
                      {isProduct ? <Box /> : <i>{flag(a.country)}</i>}
                      <div className="grow">
                        {a.model || a.name}
                        <small>
                          {isProduct
                            ? a.zh + " · " + a.hs
                            : a.country + " · " + a.tel}
                        </small>
                      </div>
                      <ChevronRight />
                    </button>
                  ))}
              </div>
            </>
          )}
          {page === "自定义信息库" && (
            <LibraryPage {...{ db, reload, task, query }} />
          )}
          {page === navs[2] && (
            <>
              <div className="row">
                <strong>
                  {cfg.layout?.address
                    ? "地址最多 " + cfg.layout.address + " 行"
                    : "地址自动扩展"}
                  　·　
                  {cfg.layout?.item
                    ? "商品最多 " + cfg.layout.item + " 项"
                    : "商品自动扩展"}
                </strong>
                <div className="grow" />
                {custom && (
                  <Btn icon={UploadCloud} onClick={() => O("replace")}>
                    更新模板
                  </Btn>
                )}
                <Btn
                  cls="primary"
                  icon={SlidersHorizontal}
                  onClick={() =>
                    task("读取模板区域", async () => {
                      setAction(
                        await request("templateOpen", { project: cfg.id }),
                      );
                      O("designer");
                    })
                  }
                >
                  模板设置与试填
                </Btn>
              </div>
              <p>
                {custom
                  ? "可填写字段　" +
                    cfg.keys
                      .filter((k) => cfg.fields?.[k] !== "fixed")
                      .join(" · ")
                  : "保留原模板，设置可恢复。修改仅应用于新资料。"}
              </p>
              <div className="list">
                {[...cfg.files, ...(cfg.resources || [])]
                  .filter(match)
                  .map((f) => (
                    <Btn
                      key={f}
                      icon={FileText}
                      cls="line"
                      onClick={() =>
                        request("reveal", {
                          path:
                            (custom
                              ? db.root + "/templates/" + (cfg.folder || cfg.id)
                              : db.tpl) +
                            "/" +
                            f,
                        })
                      }
                    >
                      {f}
                      <div className="grow" />
                      <FolderClosed />
                    </Btn>
                  ))}
              </div>
            </>
          )}
          {page === navs[3] && (
            <>
              <h3>已确认的规则</h3>
              <div className="list">
                {db.rules
                  .filter((l) => l.project === cfg.id && match(l.title))
                  .reverse()
                  .map((l) => (
                    <div key={l.id} className="line">
                      <BookOpen />
                      <div className="grow">
                        {l.title}
                        <small>
                          {l.reminder ? "人工核对" : "自动应用"} ·{" "}
                          {l.match || cfg.name} · {l.no}
                        </small>
                      </div>
                      <Btn
                        onClick={() =>
                          task("更新规则", async () => {
                            await request("toggle", { id: l.id });
                            await reload();
                          })
                        }
                      >
                        {l.enabled ? "停用" : "启用"}
                      </Btn>
                    </div>
                  ))}
                {!db.rules.some((l) => l.project === cfg.id) && (
                  <p className="empty">
                    在审查面板选择「永久保存」后，规则会出现在这里
                  </p>
                )}
              </div>
              {!custom && (
                <>
                  <h3>常见错误库</h3>
                  <div className="list">
                    {rulesText.map((a, i) => (
                      <div className="line" key={i}>
                        <span className="code">
                          E{String(i + 1).padStart(2, "0")}
                        </span>
                        {a}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </main>
      {pop === "settings" && <SettingsPanel {...{ db, task, update, close }} />}
      {pop === "projects" && (
        <Modal title="切换项目" close={close}>
          {db.projects.map((p) => (
            <Btn
              key={p.id}
              cls="line"
              icon={FolderClosed}
              onClick={() => select(p)}
            >
              {p.name}
            </Btn>
          ))}
        </Modal>
      )}
      {pop === "replace" && (
        <ReplaceTemplate
          {...{ cfg, close, task }}
          open={(r) => {
            setAction(r);
            O("designer");
          }}
        />
      )}
      {pop === "reuse" && (
        <Reuse
          {...{ cfg, action, close, task }}
          apply={(d) => {
            D(d);
            F([]);
            N("");
            R("");
            O("confirm");
          }}
        />
      )}
      {pop === "designer" && (
        <TemplateDesigner
          task={task}
          api={db.prefs.api}
          libraries={db.libraries}
          close={close}
          key={action.cfg.id}
          restore={setAction}
          draft={action}
          onSave={async () => {
            await reload();
            close();
            alert("设置已保存，将应用于新资料");
          }}
        />
      )}
      {pop === "project" && (
        <Project
          task={task}
          api={db.prefs.api}
          libraries={db.libraries}
          close={close}
          onSave={async (p) => {
            await reload();
            select(p);
          }}
        />
      )}
      {pop === "missing" && (
        <Modal
          title={action.title + " · " + action.number}
          close={close}
          foot={
            <Btn
              cls="primary"
              onClick={() =>
                task("重新检查归档", async () => {
                  const fresh = await reload();
                  if (fresh.missing.some((x) => x.id === action.id))
                    alert("资料尚未恢复完整");
                  else alert("资料已恢复到已完成列表");
                })
              }
            >
              重新检查
            </Btn>
          }
        >
          <h3>{action.problem.reason}</h3>
          <p>已暂停打开和打印。发票号仍保留。若已自行删除，无需处理。</p>
          <p>原归档位置</p>
          <div className="missingPath">{action.archive}</div>
          {!!action.problem.files.length && (
            <>
              <p>请检查以下文件</p>
              {action.problem.files.map((f) => (
                <div key={f} className="missingPath">
                  {f}
                </div>
              ))}
            </>
          )}
          <p>如需恢复，请将完整资料按原文件名放回原位置。</p>
        </Modal>
      )}
      {pop === "more" && (
        <Modal title={action.title} close={close}>
          <Btn icon={Eye} cls="line" onClick={() => review(action.id)}>
            打开审查与打印
          </Btn>
          {action.archive && (
            <Btn
              cls="line"
              icon={FolderClosed}
              onClick={() => request("reveal", { path: action.archive })}
            >
              定位归档
            </Btn>
          )}
          {!action.external && (
            <Btn cls="line" icon={Plus} onClick={() => O("reuse")}>
              复制为新订单
            </Btn>
          )}
          {!action.archive && (
            <Btn
              cls="line discardDraft"
              icon={Trash2}
              onClick={() => O("deleteDraft")}
            >
              删除草稿
            </Btn>
          )}
        </Modal>
      )}
      {pop === "deleteDraft" && (
        <Modal
          title="删除这份待审查资料？"
          close={close}
          foot={
            <>
              <Btn cls="outline" onClick={close}>
                取消
              </Btn>
              <Btn
                cls="confirmDiscard"
                onClick={() => changeDraft(action, false)}
              >
                确认删除
              </Btn>
            </>
          }
        >
          <strong style={{ overflowWrap: "anywhere" }}>
            {action.title} · {action.number}
          </strong>
          <p>
            删除后保留原始附件和草稿文件，可在“历史记录”中选择“已删除”恢复。
            {!custom && "发票号将释放，同一天的新订单可以重新使用。"}
          </p>
        </Modal>
      )}
      {pop === "numberConflict" && (
        <Modal
          title="原发票号已被使用"
          close={close}
          foot={
            <>
              <Btn cls="outline" onClick={close}>
                取消
              </Btn>
              <Btn
                cls="primary"
                onClick={() => changeDraft(action, true, action.next)}
              >
                用新编号恢复
              </Btn>
            </>
          }
        >
          <strong style={{ overflowWrap: "anywhere" }}>
            {action.title} · {action.number}
          </strong>
          <p>
            将按已保存的订单信息重新生成资料，使用发票号 <b>{action.next}</b>{" "}
            和日期 {action.date}。
          </p>
          <p>
            在 Excel 和 Word
            中手动做的修改不会自动带入。原文件可在“查看历史修订版”中找到。
          </p>
        </Modal>
      )}
      {pop === "edit" && (
        <Modal
          title={page}
          close={close}
          foot={
            <Btn
              cls="primary"
              onClick={() =>
                task("备份并保存档案", async () => {
                  await request("catalog", {
                    kind: isProduct ? "product" : "customer",
                    row,
                  });
                  await reload();
                  close();
                  alert("已保存到主版本档案");
                })
              }
            >
              保存到信息表
            </Btn>
          }
        >
          <p>
            按{isProduct ? "型号" : "公司名称"}
            查找并更新，未匹配时新增。留空字段保留原值。
          </p>
          <Entry
            unit
            d={row}
            set={Y}
            keys={
              isProduct
                ? [
                    "model",
                    "zh",
                    "item",
                    "hs",
                    "battery",
                    "pack",
                    "size",
                    "gross",
                    "net",
                    "material",
                    "purpose",
                    "detail",
                  ]
                : ["name", "country", "addr", "tel"]
            }
          />
        </Modal>
      )}
      {pop === "confirm" && (
        <Modal
          wide
          title="核对资料"
          close={close}
          foot={
            <>
              <small>{!custom && "预计编号　" + db.next}</small>
              <div className="grow" />
              <Btn onClick={close}>返回</Btn>
              <Btn
                cls="primary"
                disabled={!data.name.trim()}
                onClick={() =>
                  task("填写模板并检查", async () => {
                    const j = await request("new", {
                      data,
                      project: cfg.id,
                      inputs,
                      note,
                    });
                    await review(j.id, j);
                  })
                }
              >
                生成草稿并审查
                <ArrowRight />
              </Btn>
            </>
          }
        >
          <Form project={cfg} d={data} set={D} {...{ raw, note, db }} />
        </Modal>
      )}
    </div>
  );
}
const ps = {
    paper: ["A4", "A3", "Letter"],
    orient: ["跟随文档", "纵向", "横向"],
    side: ["单面", "双面长边", "双面短边"],
    color: ["黑白", "彩色"],
    scale: ["跟随文档", "适合一页"],
  },
  pn = ["纸张", "方向", "单双面", "颜色", "缩放"];
const basePlan = (n) => ({
  n,
  paper: "A4",
  orient: "跟随文档",
  side: "单面",
  color: "黑白",
  scale: "跟随文档",
});
const make = (a) => a.map(basePlan),
  plans0 = {
    日常报关: make([1, 1, 1, 1]),
    快递随货: make([3, 3, 0, 0]),
    内部存档: make([1, 1, 1, 1]),
  };
function Print({ j, db, prep, update, close, task, send, alert }) {
  const saved = db.prefs.print?.[j.project] || {},
    plans = saved.plans || plans0;
  const [name, N] = state(saved.name || Object.keys(plans)[0]),
    [i, I] = state(0),
    [page, P] = state(0),
    [plan, A] = state(j.files.map((f, k) => plans[name]?.[k] || basePlan(1))),
    [device, D] = state(
      prep.printers.includes(saved.printer)
        ? saved.printer
        : prep.printers[0] || "",
    ),
    [newName, C] = state(""),
    [pic, Y] = state("");
  let count = plan.reduce((sum, a) => sum + Number(a.n), 0),
    valid =
      count > 0 &&
      plan.every((t) => Number.isInteger(+t.n) && +t.n >= 0 && t.n <= 99);
  effect(() => {
    let valid = true;
    Y("");
    request("thumb", { path: prep.files[i], page })
      .then((url) => {
        if (valid) Y(url);
      })
      .catch((e) => alert(e.message));
    return () => {
      valid = false;
    };
  }, [i, page]);
  function patch(i, k, v) {
    A(plan.map((a, n) => (i === n ? { ...a, [k]: v } : a)));
  }
  function save() {
    task("保存打印方案", async () => {
      let nm = newName.trim() || name;
      await update({
        print: {
          ...db.prefs.print,
          [j.project]: {
            name: nm,
            printer: device,
            plans: { ...plans, [nm]: plan },
          },
        },
      });
      C("");
      N(nm);
      alert("已设为默认打印方案");
    });
  }
  return (
    <Modal
      wide
      title="打印设置与预览"
      close={close}
      foot={
        <>
          <small>
            共 {count} 份 ·{" "}
            {plan.reduce((s, p, i) => s + p.n * prep.pages[i], 0)} 页
          </small>
          <div className="grow" />
          <Btn onClick={close}>返回</Btn>
          <Btn
            cls="primary"
            icon={Printer}
            disabled={!valid || !device}
            onClick={() => send(prep, plan, device)}
          >
            {j.archive ? "打印" : "归档并打印"}
          </Btn>
        </>
      }
    >
      <div className="print">
        <div className="preview">
          <img className="pdfthumb" src={pic || undefined} />
          <div className="row">
            <Btn
              icon={ChevronLeft}
              disabled={!page}
              onClick={() => P(page - 1)}
            />
            {j.files[i].split("_")[0]}　{page + 1} / {prep.pages[i]}
            <Btn
              icon={ChevronRight}
              disabled={page + 1 >= prep.pages[i]}
              onClick={() => P(page + 1)}
            />
          </div>
          <small>本机 PDF 转换预览 · 请核对分页</small>
          <Btn
            cls="link"
            onClick={() => request("office", { path: prep.files[i] })}
          >
            打开实际打印 PDF
          </Btn>
        </div>
        <div>
          <label>
            打印机
            <Select
              options={prep.printers.length ? prep.printers : ["未找到打印机"]}
              value={device}
              onChange={D}
            />
          </label>
          <label>
            打印方案
            <Select
              options={Object.keys(plans)}
              value={name}
              onChange={(v) => {
                N(v);
                A(j.files.map((_, k) => plans[v][k] || basePlan(1)));
              }}
            />
          </label>
          {plan.map((a, k) => (
            <div className={"printline " + (i === k ? "selected" : "")} key={k}>
              <input
                type="checkbox"
                checked={a.n > 0}
                onChange={(e) => patch(k, "n", e.target.checked ? 1 : 0)}
              />
              <Btn
                onClick={() => {
                  I(k);
                  P(0);
                }}
              >
                {j.files[k].split("_")[0]}
              </Btn>
              <input
                type="number"
                min="0"
                max="99"
                value={a.n}
                onFocus={() => {
                  I(k);
                  P(0);
                }}
                onChange={(e) => patch(k, "n", e.target.value)}
              />
              份
            </div>
          ))}
          <h3>{j.files[i].split("_")[0]}设置</h3>
          <div className="grid">
            {Object.keys(ps).map((k, t) => (
              <label key={k}>
                {pn[t]}
                <Select
                  value={plan[i][k]}
                  options={ps[k]}
                  onChange={(v) => patch(i, k, v)}
                />
              </label>
            ))}
          </div>
          <div className="row">
            <input
              value={newName}
              onChange={(e) => C(e.target.value)}
              placeholder="新方案名（留空更新当前）"
            />
            <Btn disabled={!valid} cls="outline" onClick={save}>
              设为默认
            </Btn>
          </div>
          <p>纸张、方向等由打印机驱动处理，预览显示提交前的 PDF。</p>
        </div>
      </div>
    </Modal>
  );
}
function Card({ c, decide, j }) {
  const [sync, W] = state(false);
  let product = c.field.startsWith("items."),
    [scope, S] = state(product ? "产品" : c.attr ? "项目" : "客户"),
    [note, N] = state(""),
    [more, M] = state(false);
  const canSync =
    c.auto &&
    !c.attr &&
    ((scope === "产品" &&
      product &&
      [
        "material",
        "purpose",
        "hs",
        "size",
        "pack",
        "detail",
        "battery",
        "zh",
      ].includes(last(c.field))) ||
      (scope === "客户" &&
        ["addr", "country", "tel"].includes(c.field.split(".")[0])));
  const fmt = (v) =>
    v === true
      ? "是"
      : v === false
        ? "否"
        : v == null || v === ""
          ? "空白"
          : String(v);
  return (
    <div className="change">
      <strong>
        {c.doc} · {labels[last(c.field)] || c.ref} {c.attr}
      </strong>
      <p>
        <del>{fmt(c.from)}</del>
        <ArrowRight />
        {fmt(c.v)}
      </p>
      {c.mode ? (
        <small>
          <Check />
          {c.mode}
        </small>
      ) : (
        <>
          {more && (
            <>
              <p>
                {c.auto
                  ? "将对匹配的后续订单自动采用这个值，请核对范围。"
                  : "此修改将成为人工核对项，在后续审查时提醒。"}
              </p>
              <label>
                适用范围
                <Select
                  options={
                    product ? ["产品", "客户", "项目"] : ["客户", "项目"]
                  }
                  value={scope}
                  onChange={(v) => {
                    S(v);
                    W(false);
                  }}
                />
              </label>
              {canSync && (
                <label className="row">
                  <input
                    type="checkbox"
                    checked={sync}
                    onChange={(e) => W(e.target.checked)}
                  />
                  同时更新现有{scope}信息表
                </label>
              )}
              <textarea
                rows="2"
                placeholder="补充规则说明…"
                value={note}
                onChange={(e) => N(e.target.value)}
              />
            </>
          )}
          <div className="row">
            <Btn cls="outline" onClick={() => decide([c.id], "仅本次")}>
              仅本次
            </Btn>
            <Btn
              cls="primary"
              onClick={() =>
                more
                  ? decide([c.id], "永久保存", scope, note, canSync && sync)
                  : M(true)
              }
            >
              {more ? "确认规则" : "永久保存"}
            </Btn>
          </div>
        </>
      )}
    </div>
  );
}
// PDFKit returns words in page coordinates. Match complete phrases before
// individual tokens so a repeated word cannot steal a longer field's target.
function pageTargets(words, cells) {
  const norm = (v) =>
    String(v)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s,，.。:：()（）$¥￥]/gu, "");
  const hits = new Map();
  const vals = cells
    .map((c) => ({ ...c, key: norm(c.text) }))
    .filter((c) => c.key);
  const parts = words.map((w) => norm(w[0]));
  const used = new Set();
  for (const c of [...vals].sort((a, b) => b.key.length - a.key.length)) {
    for (let i = 0; i < parts.length; i++) {
      if (hits.has(i) || !parts[i] || !c.key.startsWith(parts[i])) continue;
      let s = "";
      for (let k = i; k < parts.length && !hits.has(k); k++) {
        s += parts[k];
        if (!c.key.startsWith(s)) break;
        if (s === c.key) {
          for (let t = i; t <= k; t++) hits.set(t, c);
          used.add(c.ref);
          break;
        }
      }
      if (used.has(c.ref)) break;
    }
  }
  return words
    .map(([word, x, y, w, h], i) => {
      let cell = hits.get(i);
      if (!cell && /^\d[\d,.]*$/.test(word)) {
        const value = Number(word.replaceAll(",", ""));
        cell = vals.find((c) => !used.has(c.ref) && Number(c.text) === value);
        if (cell) used.add(cell.ref);
      }
      if (!cell && /^\d+-[a-z]{3}-\d+$/i.test(word)) {
        cell = vals.find(
          (c) =>
            /^\d{4}-\d\d-\d\d$/.test(c.text) &&
            new Date(c.text + "T00:00:00").getTime() === Date.parse(word),
        );
      }
      if (!cell && parts[i].length >= 2) {
        const candidates = vals.filter((c) => c.key.includes(parts[i]));
        if (candidates.length === 1) cell = candidates[0];
      }
      return { word, x, y, w, h, cell };
    })
    .filter((h) => h.cell);
}

function BundleEditor({ data, initial, close, save }) {
  const [b, set] = state(initial);
  const patch = (fields) => set({ ...b, ...fields });
  const amount = b.ids.reduce(
    (a, i) =>
      a +
      Math.round(
        Number(data.items[i].unit) * Number(data.items[i].qty) * 100 + 1e-7,
      ),
    0,
  );
  const price = Number((amount / 100 / Number(b.qty)).toFixed(6));
  const valid =
    b.name.trim() &&
    !b.name.trim().startsWith("=") &&
    Number.isSafeInteger(+b.qty) &&
    +b.qty > 0 &&
    (b.ci || b.pl) &&
    (!b.ci || Math.round(price * Number(b.qty) * 100 + 1e-7) === amount);
  return (
    <Modal
      title={initial.index == null ? "合并商品" : "编辑合并商品"}
      close={close}
      foot={
        <>
          {initial.index != null && (
            <Btn onClick={() => save(null)}>解除合并</Btn>
          )}
          <div className="grow" />
          <Btn onClick={close}>取消</Btn>
          <Btn cls="primary" disabled={!valid} onClick={() => save(b)}>
            确认合并
          </Btn>
        </>
      }
    >
      <div className="bundleForm">
        <b>选择主商品，默认沿用它的品名和数量</b>
        <div className="bundleParts">
          {b.ids.map((i) => {
            const p = data.items[i];
            return (
              <label key={i}>
                <input
                  type="radio"
                  checked={i === b.main}
                  onChange={() => patch({ main: i, name: p.item, qty: p.qty })}
                />
                <span>{p.item}</span>
                <small>
                  {p.qty} × {p.unit}
                </small>
              </label>
            );
          })}
        </div>
        <label>
          合并品名
          <input
            value={b.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <label>
          合并数量（PCS）
          <input
            type="number"
            min="1"
            step="1"
            value={b.qty}
            onChange={(e) => patch({ qty: e.target.value })}
          />
        </label>
        <div>
          商品合计 {data.currency} {(amount / 100).toFixed(2)}　
          {b.ci && +b.qty > 0 ? "单价 " + price : ""}
        </div>
        <div className="row">
          {[
            ["ci", "发票"],
            ["pl", "箱单"],
            ["contract", "中文合同"],
          ].map(([key, label]) =>
            key === "contract" &&
            !data.items.some((p) => p.battery === "有") ? null : (
              <label key={key}>
                <input
                  type="checkbox"
                  disabled={key === "pl" && !!data.cartons?.length}
                  checked={!!b[key]}
                  onChange={(e) => patch({ [key]: e.target.checked })}
                />
                {label}
              </label>
            ),
          )}
        </div>
        <small>
          {data.cartons?.length
            ? "箱单按实际装箱明细保留。"
            : "箱数、毛重和净重保持不变。"}
          原始商品和报关单保留明细。
        </small>
        {!valid && (
          <span className="bad">
            请核对品名、正整数数量和单价，至少选择发票或箱单。
          </span>
        )}
      </div>
    </Modal>
  );
}

function useProductSelection({
  rows,
  data,
  update,
  current,
  path,
  idx,
  enabled,
}) {
  const [picked, pick] = state([]),
    [moving, move] = state(false),
    [editor, edit] = state(null);
  const pointer = ref(null),
    anchor = ref(null),
    block = ref(false);
  function clear() {
    pointer.current = null;
    anchor.current = null;
    pick([]);
    move(false);
    edit(null);
  }
  effect(clear, [path, idx, enabled]);
  effect(() => {
    function key(e) {
      if (e.key === "Escape" && (editor || picked.length || pointer.current)) {
        if (editor) edit(null);
        else clear();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const visible = enabled
    ? rows.map((r, i) => ({ ...r, i })).filter((r) => r.page === current)
    : [];
  function at(e) {
    const box = e.currentTarget.getBoundingClientRect(),
      x = (e.clientX - box.left) / box.width,
      y = (e.clientY - box.top) / box.height;
    return visible.find(
      (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h,
    );
  }
  function choose(a, b, base) {
    const ids = new Set(base);
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) ids.add(i);
    pick([...ids].sort((a, b) => a - b));
  }
  const handlers = {
    onPointerDownCapture(e) {
      block.current = false;
      if (!enabled || e.button !== 0 || e.target.closest(".bundleBadge"))
        return;
      const row = at(e);
      if (!row) {
        clear();
        return;
      }
      pointer.current = {
        i: row.i,
        x: e.clientX,
        y: e.clientY,
        add: e.metaKey || e.ctrlKey,
        range: e.shiftKey,
        id: e.pointerId,
      };
    },
    onPointerMove(e) {
      const p = pointer.current;
      if (!p || e.pointerId !== p.id || !(e.buttons & 1)) return;
      if (!p.drag && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 5) return;
      if (!p.drag) {
        p.drag = true;
        block.current = true;
        move(true);
        e.currentTarget.setPointerCapture(p.id);
        p.base = p.add ? picked : [];
      }
      const r = at(e);
      if (r) choose(p.range ? (anchor.current ?? p.i) : p.i, r.i, p.base);
    },
    onPointerUpCapture(e) {
      const p = pointer.current;
      if (!p || p.id !== e.pointerId) return;
      pointer.current = null;
      move(false);
      if (!p.drag) {
        block.current = p.range || p.add;
        if (p.range) choose(anchor.current ?? p.i, p.i, []);
        else if (p.add)
          pick(
            picked.includes(p.i)
              ? picked.filter((i) => i !== p.i)
              : [...picked, p.i].sort((a, b) => a - b),
          );
        else pick([]);
      }
      if (!p.range) anchor.current = p.i;
    },
    onPointerCancel: clear,
    onClickCapture(e) {
      if (block.current) {
        e.preventDefault();
        e.stopPropagation();
        block.current = false;
      }
    },
  };
  const groups = data?.bundles || [];
  function open(index) {
    edit({
      ...groups[index],
      index,
      ...(data.cartons?.length ? { pl: false } : {}),
    });
  }
  const selected = enabled ? picked.map((i) => rows[i]).filter(Boolean) : [];
  const ids = selected.flatMap((r) => r.ids);
  const overlap = groups.some((b) => b.ids.some((i) => ids.includes(i)));
  function create() {
    const main = ids[0],
      p = data.items[main];
    edit({
      ids,
      main,
      name: p.item,
      qty: p.qty,
      ci: true,
      pl: !data.cartons?.length,
      contract: false,
    });
  }
  function save(value) {
    const bundles = [...groups];
    if (!value) bundles.splice(editor.index, 1);
    else {
      const { index, ...b } = value;
      bundles[index ?? bundles.length] = b;
    }
    const next = { ...data, bundles };
    if (!bundles.length) delete next.bundles;
    update(next);
    clear();
  }
  const overlay = visible.map((r) => (
    <div
      key={r.i}
      data-row={r.i}
      className={"productRegion " + (picked.includes(r.i) ? "picked" : "")}
      style={{
        left: r.x * 100 + "%",
        top: r.y * 100 + "%",
        width: r.w * 100 + "%",
        height: r.h * 100 + "%",
      }}
    >
      {r.ids.length > 1 && (
        <Btn
          cls="bundleBadge"
          title="编辑或解除合并"
          onClick={() => open(Number(r.key.split(".")[1]))}
        >
          已合并 · {r.ids.length}
        </Btn>
      )}
    </div>
  ));
  const tools = (
    <>
      {!moving && selected.length > 0 && (
        <div className="bundleTools row">
          <span>
            已选 {selected.length} 行 · {data.currency}{" "}
            {selected.reduce((s, r) => s + Number(r.amount), 0).toFixed(2)}
          </span>
          {overlap ? (
            <small>请先解除已有合并</small>
          ) : selected.length >= 2 ? (
            <Btn cls="primary" onClick={create}>
              合并商品
            </Btn>
          ) : (
            <small>按住 ⌘ 或 Shift 继续选择</small>
          )}
          <Btn onClick={clear}>取消</Btn>
        </div>
      )}
      {editor && (
        <BundleEditor
          data={data}
          initial={editor}
          close={() => edit(null)}
          save={save}
        />
      )}
    </>
  );
  return { handlers, overlay, tools, open, available: visible.length > 0 };
}

function PageCanvas({
  data,
  update,
  canMerge,
  view,
  idx,
  selectFile,
  focusCell,
  selected,
  archived,
  loading,
  error,
  retry,
  j,
  dirty,
  openOffice,
}) {
  const [page, P] = state(0),
    [zoom, Z] = state(100),
    [image, Y] = state(null),
    [fault, F] = state("");
  const names = view?.names || j.files;
  const pageCount = view?.pages?.[idx] || 1;
  const current = Math.min(page, pageCount - 1);
  const path = view?.files?.[idx];
  effect(() => {
    let active = true;
    F("");
    if (path)
      request("editorPage", { path, page: current })
        .then((pic) => {
          if (active) Y({ path, current, ...pic });
        })
        .catch((e) => {
          if (active) F(e.message || String(e));
        });
    return () => {
      active = false;
    };
  }, [path, current]);
  const same = image?.path === path && image?.current === current && !!path;
  const hits = React.useMemo(
    () =>
      same && !archived ? pageTargets(image.words, view.cells[idx] || []) : [],
    [image, same, view, idx, archived],
  );
  const selection = useProductSelection({
    rows: view?.tables?.[idx] || [],
    data,
    update,
    current,
    path,
    idx,
    enabled: canMerge && !archived && !loading && !error && !!path,
  });
  return (
    <section className="docViewer">
      <div className="docStrip">
        {names.map((name, i) => (
          <Btn
            key={i}
            cls={idx === i ? "chosen" : ""}
            title={name}
            icon={
              name.toLowerCase().endsWith(".docx") ? FileText : FileSpreadsheet
            }
            onClick={() => {
              P(0);
              selectFile(i);
            }}
          >
            {name.split("_")[0].replace(/\.(xlsx|docx)$/i, "")}
          </Btn>
        ))}
      </div>
      <div className="paperBar row">
        {canMerge &&
          !archived &&
          !loading &&
          idx < 2 &&
          data.bundles?.length > 0 && (
            <select
              aria-label="管理合并商品"
              className="bundleList"
              value=""
              onChange={(e) => selection.open(Number(e.target.value))}
            >
              <option value="" disabled>
                合并管理
              </option>
              {data.bundles.map((b, i) => (
                <option key={i} value={i}>
                  {b.name} · {b.ids.map((n) => "#" + (n + 1)).join(" / ")}
                </option>
              ))}
            </select>
          )}
        <Btn
          title="上一页"
          icon={ChevronLeft}
          disabled={!current}
          onClick={() => P(current - 1)}
        />
        <span>
          {current + 1} / {pageCount}
        </span>
        <Btn
          title="下一页"
          icon={ChevronRight}
          disabled={current + 1 >= pageCount}
          onClick={() => P(current + 1)}
        />
        <div className="grow" />
        <Btn
          icon={Minus}
          title="缩小"
          onClick={() => Z(Math.max(50, zoom - 10))}
        />
        <Btn title="恢复默认大小" onClick={() => Z(100)}>
          {zoom}%
        </Btn>
        <Btn
          title="放大"
          icon={Plus}
          onClick={() => Z(Math.min(220, zoom + 10))}
        />
        <div className="grow" />
        <Btn
          icon={FolderClosed}
          title="在访达中显示文件"
          disabled={dirty}
          onClick={() =>
            request("reveal", { path: j.dir + "/" + j.files[idx] })
          }
        />
        <Btn
          title="在 Excel 或 Word 中打开已保存的文件"
          disabled={dirty}
          onClick={openOffice}
        >
          用 Office 打开
        </Btn>
      </div>
      <div className="paperScroll" key={idx + "-" + current}>
        {same && (
          <div
            className="printSheet"
            {...selection.handlers}
            style={{ width: zoom + "%" }}
          >
            <img
              src={image.image}
              draggable={false}
              alt={names[idx] + " 打印预览"}
            />
            {!loading &&
              !error &&
              hits.map(({ x, y, w, h, word, cell }, i) => (
                <button
                  key={i}
                  className={
                    "textHit " + (selected === cell.ref ? "activeHit" : "")
                  }
                  title={word + " · " + cell.ref}
                  aria-label={"定位 " + word + " " + cell.ref}
                  tabIndex={-1}
                  style={{
                    left: x * 100 + "%",
                    top: y * 100 + "%",
                    width: w * 100 + "%",
                    height: h * 100 + "%",
                  }}
                  onClick={() =>
                    canMerge && cell.field?.startsWith("bundles.")
                      ? selection.open(Number(cell.field.split(".")[1]))
                      : focusCell(cell)
                  }
                />
              ))}
            {selection.overlay}
          </div>
        )}
        {!same && !fault && !error && (
          <div className="paperLoading">正在生成打印预览…</div>
        )}
      </div>
      {selection.tools}
      <div className={"viewState " + (error || fault ? "bad" : "")}>
        {error ||
          fault ||
          (loading
            ? "正在更新预览…"
            : archived
              ? "已归档 · 只读"
              : dirty
                ? "修改尚未保存 · 当前显示试排效果"
                : selection.available
                  ? "单击文字编辑 · 拖选商品行合并 · ⌘ 多选 · Shift 连选"
                  : "点击预览中的文字定位编辑项")}
        {(error || fault) && (
          <Btn cls="link" onClick={retry}>
            重试
          </Btn>
        )}
      </div>
    </section>
  );
}

function LocalFields({ file, cells, selected, select, patches, apply }) {
  const [q, Q] = state("");
  const word = file.toLowerCase().endsWith(".docx");
  const c = cells.find((x) => x.ref === selected);
  const delta = patches[selected] || {};
  const effective = (key) =>
    delta[key] ?? c?.style[{ align: 0, font: 1, bold: 2, size: 3 }[key]];
  const patch = (key, value) => {
    const newPatch = { ...delta };
    if (value == null || (key === "text" && value === c.text))
      delete newPatch[key];
    else newPatch[key] = value;
    apply(c.ref, newPatch);
  };
  return (
    <>
      <p className="modeNote">
        仅调整当前文件。金额和数量需要联动计算时，请使用常规模式。
      </p>
      {c && (
        <div className="localEditor" key={c.ref}>
          <div className="row">
            <strong>{c.ref}</strong>
            <small>{labels[last(c.field)] || ""}</small>
            <div className="grow" />
            <Btn
              cls="link"
              disabled={!patches[c.ref]}
              onClick={() => apply(c.ref, {})}
            >
              还原此项
            </Btn>
          </div>
          <label>
            文字内容
            <textarea
              autoFocus
              rows={3}
              value={delta.text ?? c.text}
              onChange={(e) => patch("text", e.target.value)}
            />
          </label>
          <div className="grid">
            <label>
              字体
              <select
                value={effective("font") || ""}
                onChange={(e) => patch("font", e.target.value || null)}
              >
                <option value="">原字体</option>
                {[
                  ...new Set(
                    [
                      effective("font"),
                      "Times New Roman",
                      "Arial",
                      "Helvetica",
                      "Songti SC",
                      "PingFang SC",
                      "SimSun",
                      "Microsoft YaHei",
                    ].filter(Boolean),
                  ),
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              字号（磅）
              <input
                type="number"
                min={5}
                max={96}
                step="0.5"
                placeholder="原字号"
                value={effective("size") ?? ""}
                onChange={(e) =>
                  patch("size", e.target.value ? +e.target.value : null)
                }
              />
            </label>
            <label>
              {word ? "段落行距" : "行高"}（磅）
              <input
                type="number"
                min={5}
                max={400}
                step="0.5"
                placeholder="原始值"
                value={delta.height ?? ""}
                onChange={(e) =>
                  patch("height", e.target.value ? +e.target.value : null)
                }
              />
            </label>
            <label>
              边框
              <select
                value={delta.border == null ? "" : String(delta.border)}
                onChange={(e) =>
                  patch(
                    "border",
                    e.target.value === "" ? null : e.target.value === "true",
                  )
                }
              >
                <option value="">保持原样</option>
                <option value="true">黑色四边框</option>
                <option value="false">去掉边框</option>
              </select>
            </label>
          </div>
          <div className="row formatRow">
            {["左对齐", "居中", "右对齐"].map((v, i) => (
              <Btn
                key={v}
                title={v}
                icon={[AlignLeft, AlignCenter, AlignRight][i]}
                cls={
                  effective("align") === ["left", "center", "right"][i]
                    ? "selected"
                    : ""
                }
                onClick={() => patch("align", ["left", "center", "right"][i])}
              />
            ))}
            <Btn
              cls={effective("bold") ? "selected" : ""}
              onClick={() => patch("bold", !effective("bold"))}
            >
              <b>加粗</b>
            </Btn>
            {word && (
              <Btn
                cls={delta.bold === false ? "selected" : ""}
                onClick={() => patch("bold", false)}
              >
                常规字重
              </Btn>
            )}
          </div>
        </div>
      )}
      <input
        className="findField"
        placeholder="查找文字、单元格或段落"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
      <div className="fieldList">
        {cells
          .filter((c) => searchKey(c.ref + c.text).includes(searchKey(q)))
          .map((c) => (
            <Btn
              key={c.ref}
              cls={c.ref === selected ? "selected" : ""}
              onClick={() => select(c.ref)}
            >
              <small>
                {patches[c.ref] ? "● " : ""}
                {c.ref}
              </small>
              <span>{patches[c.ref]?.text ?? c.text}</span>
            </Btn>
          ))}
      </div>
    </>
  );
}

function Review({ initial, db, update, back, task, alert }) {
  const [record, Record] = state(null),
    [j, J] = state(initial),
    [tab, T] = state(initial.archive ? 4 : initial.external ? 1 : 0),
    [pop, O] = state(""),
    [idx, I] = state(0),
    [data, D] = state(null),
    [prep, V] = state(null),
    [sent, R] = state(""),
    [confirmed, A] = state(false);
  const pending = j.changes.filter((c) => !c.mode),
    archived = !!j.archive,
    ready =
      !pending.length &&
      !j.errors.length &&
      (!j.rules.some((l) => l.reminder) || confirmed);
  const [linked, setLinked] = state(initial.data),
    [patches, setPatches] = state({}),
    [view, setView] = state(null),
    [baseCells, setCells] = state([]),
    [error, setError] = state(""),
    [loading, setLoading] = state(true),
    [retryCount, retry] = state(0),
    [selected, select] = state(""),
    [jump, locate] = state(null);
  const linkedDirty = JSON.stringify(linked) !== JSON.stringify(j.data);
  const localDirty = Object.keys(patches).length > 0;
  const dirty = linkedDirty || localDirty;
  effect(() => {
    request("unsaved", { value: dirty });
  }, [dirty]);
  const currentFile = j.files[idx];
  const editData = React.useMemo(
    () => ({
      id: j.id,
      rev: j.rev,
      ...(linkedDirty ? { data: linked } : localDirty ? { patches } : {}),
    }),
    [j, linked, patches, retryCount],
  );
  const activeView = view?.input === editData;
  const queuedSave = ref(null);
  const previewQueue = ref(Promise.resolve());
  const undo = ref([]),
    redo = ref([]);
  const savePoint = () => {
    undo.current.push({ linked, patches });
    if (undo.current.length > 80) undo.current.shift();
    redo.current = [];
  };
  const reset = (r) => {
    J(r);
    setLinked(r.data);
    setPatches({});
    select("");
    locate(null);
    setCells([]);
    setView(null);
    A(false);
    I((i) => Math.min(i, r.files.length - 1));
    undo.current = [];
    redo.current = [];
    watch(r);
  };
  function setData(next) {
    if (
      linked.fee !== next.fee &&
      linked.term === (Number(linked.fee) ? "CFR" : "FOB")
    ) {
      next = { ...next, term: Number(next.fee) ? "CFR" : "FOB" };
    }
    savePoint();
    setLinked(next);
  }
  function changeLocal(ref, delta) {
    savePoint();
    const next = { ...patches },
      doc = { ...next[currentFile] };
    if (Object.keys(delta).length) doc[ref] = delta;
    else delete doc[ref];
    if (Object.keys(doc).length) next[currentFile] = doc;
    else delete next[currentFile];
    setPatches(next);
  }
  function history(direction) {
    const from = direction === "undo" ? undo : redo,
      dest = direction === "undo" ? redo : undo;
    if (from.current.length) {
      dest.current.push({ linked, patches });
      const s = from.current.pop();
      setLinked(s.linked);
      setPatches(s.patches);
      return;
    }
    if (!dirty && j[direction])
      task("切换修订版", async () => {
        const r = await request("editorHistory", {
          id: j.id,
          rev: j.rev,
          direction,
        });
        reset(r);
        T(r.changes.some((c) => !c.mode) ? 3 : r.external ? 1 : 0);
      });
  }
  const chooseCell = (r) => {
    select(r);
    requestAnimationFrame(() => {
      const el = document.querySelector(".localEditor textarea");
      if (el) {
        el.focus();
        el.scrollIntoView({ block: "center" });
      }
    });
  };
  const switchTab = (i) => {
    if (dirty && i >= 2) {
      alert("请先保存或撤回修改");
      return;
    }
    if ((i === 1 && linkedDirty) || (i === 0 && localDirty)) {
      alert("请先保存或撤回当前模式的修改");
      return;
    }
    if (i === 0 && j.external) i = 1;
    T(i);
  };
  const focusCell = (c) => {
    if (archived) return;
    if (pending.length) {
      T(3);
      alert("请先确认上次修改的适用范围");
      return;
    }
    if (!j.external && !localDirty && tab !== 1 && c.field) {
      T(0);
      locate({ field: c.field });
      select(c.ref);
    } else if (!linkedDirty) {
      T(1);
      chooseCell(c.ref);
    } else alert("该位置可在自由模式调整，请先保存常规修改");
  };
  const saveChanges = () => {
    if (!dirty) return;
    if (!activeView || !view?.token || loading) {
      queuedSave.current = editData;
      return;
    }
    queuedSave.current = null;
    task("保存修订版", async () => {
      const r = await request("editorSave", {
        id: j.id,
        rev: j.rev,
        token: view.token,
      });
      reset(r);
      T(r.changes.some((c) => !c.mode) ? 3 : r.external ? 1 : 0);
    });
  };
  effect(() => {
    let valid = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(
      () => {
        previewQueue.current = previewQueue.current.then(async () => {
          if (!valid) return;
          try {
            const r = await request("editorPreview", editData);
            if (!valid) return;
            if (!dirty) setCells(r.cells);
            setView({ ...r, input: editData });
            I((i) => Math.min(i, r.names.length - 1));
            if (r.previewError) setError(r.previewError);
          } catch (e) {
            if (valid) setError(e.message || String(e));
          } finally {
            if (valid) setLoading(false);
          }
        });
      },
      dirty ? 520 : 0,
    );
    return () => {
      valid = false;
      clearTimeout(timer);
    };
  }, [editData]);
  effect(() => {
    if (
      queuedSave.current === editData &&
      activeView &&
      !loading &&
      view?.token &&
      !error
    )
      saveChanges();
  }, [editData, activeView, loading, error]);
  effect(() => {
    const keys = (e) => {
      if (
        pop ||
        document.querySelector(".bundleForm") ||
        !(e.metaKey || e.ctrlKey)
      )
        return;
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveChanges();
      }
      if (
        e.key.toLowerCase() === "z" &&
        !["INPUT", "TEXTAREA"].includes(e.target.tagName)
      ) {
        e.preventDefault();
        history(e.shiftKey ? "redo" : "undo");
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  const path = (f) => j.dir + "/" + f;
  const watch = (r) =>
    request("watch", {
      files: r.archive ? [] : r.files.map((f) => r.dir + "/" + f),
    });
  const close = () => O(""),
    large = O;
  const launch = run(async (i) => {
    if (dirty) return alert("请先保存修改");
    await request("office", { path: path(j.files[i]) });
  });
  effect(() => {
    watch(j);
    return () => {
      request("unsaved", { value: false });
      request("watch", { files: [] });
      delete window.officeChange;
    };
  }, []);
  effect(() => {
    let timer;
    window.officeChange = () => {
      clearTimeout(timer);
      timer = setTimeout(
        run(async () => {
          const r = await request("poll", { id: j.id, rev: j.rev });
          if (r) {
            if (dirty) {
              alert("外部文件已变动。请先保留输入内容，再重新读取文件。");
              return;
            }
            reset(r);
            if (r.changes.some((c) => !c.mode)) T(3);
          }
        }),
        650,
      );
    };
    return () => clearTimeout(timer);
  }, [j, dirty]);
  function refresh() {
    task("核对保存后的文件", async () => {
      let r = await request("open", { id: j.id });
      reset(r);
      T(r.changes.some((c) => !c.mode) ? 3 : 2);
    });
  }
  function decide(ids, mode, scope, title, sync = false) {
    task("保存修改", async () => {
      let r = await request("decide", {
        id: j.id,
        ids,
        mode,
        scope,
        title,
        sync,
      });
      J(r);
      setLinked(r.data);
      if (mode === "永久保存") alert("规则已存入本机规则库");
    });
  }
  function edit() {
    D(j.suggested || j.data);
    large("edit");
  }
  function saveInfo(p) {
    const product = p != null;
    const row = product
      ? { ...p, gross: "", net: "" }
      : {
          name: j.data.name,
          country: j.data.country,
          addr: j.data.addr,
          tel: j.data.tel,
        };
    Record({ product, row });
    large("saveInfo");
  }
  const revise = () =>
    task("创建新修订版", async () => {
      let r = await request("revise", { id: j.id, data });
      reset(r);
      I(0);
      close();
      T(3);
    });
  async function archive() {
    if (j.archive) return j;
    const r = await request("archive", { id: j.id, rev: j.rev });
    reset(r);
    T(4);
    return r;
  }
  function finish() {
    if (!ready) {
      T(pending.length ? 3 : 2);
      return;
    }
    task("归档资料", async () => {
      await archive();
      O("done");
    });
  }
  async function printNow(p, plan, printer) {
    const r = await archive();
    let res = await request("print", {
      id: j.id,
      hash: p.hash,
      printer,
      plan,
      summary:
        r.title +
        " · " +
        r.number +
        "\n" +
        plan
          .map((a, k) => (a.n ? r.files[k] + " × " + a.n : ""))
          .filter(Boolean)
          .join("\n"),
    });
    R(
      (res.accepted.length
        ? "已提交 " + res.accepted.length + " 个任务到打印队列。"
        : "") + (res.error || ""),
    );
    close();
    O("done");
  }
  function preview(quick) {
    if (quick && !ready) {
      T(pending.length ? 3 : 2);
      return;
    }
    task("生成本机打印 PDF", async () => {
      const p = await request("preview", { id: j.id });
      V(p);
      const pref = db.prefs.print?.[j.project],
        plan = pref?.plans?.[pref.name];
      if (
        quick &&
        plan?.length === j.files.length &&
        p.printers.includes(pref.printer)
      ) {
        await printNow(p, plan, pref.printer);
      } else large("print");
    });
  }
  const send = (...a) => {
    if (!ready) {
      close();
      T(pending.length ? 3 : 2);
      alert("请处理检查项目和未分类的修改");
      return;
    }
    task("归档并请求打印", () => printNow(...a));
  };
  const showFile = (path) => request("reveal", { path });
  return (
    <div className="live studio">
      <section className="side">
        <div className="pad">
          <div className="row">
            <Btn
              title="返回工作台"
              icon={ArrowLeft}
              onClick={() => (dirty ? O("leave") : back())}
            />
            <h2>{j.title}</h2>
            <div className="grow" />
            <Btn
              title="在访达中显示"
              icon={FolderClosed}
              onClick={() => showFile(j.dir)}
            />
          </div>
          <small>
            {j.number} · {archived ? "已归档" : "草稿"}　{j.date}
          </small>
        </div>
        {!archived && (
          <div className="row editbar">
            <Btn
              title="撤销"
              icon={RotateCcw}
              disabled={!undo.current.length && (!j.undo || dirty)}
              onClick={() => history("undo")}
            />
            <Btn
              title="重做"
              icon={RotateCcw}
              cls="redo"
              disabled={!redo.current.length && (!j.redo || dirty)}
              onClick={() => history("redo")}
            />
            <div className="grow" />
            {dirty && (
              <Btn
                onClick={() => {
                  setLinked(j.data);
                  setPatches({});
                  undo.current = [];
                  redo.current = [];
                }}
              >
                放弃修改
              </Btn>
            )}
            <Btn
              icon={Save}
              cls="primary"
              disabled={!dirty || !activeView || !view?.token || loading}
              onClick={saveChanges}
            >
              {dirty && loading ? "试排中…" : "保存修改"}
            </Btn>
          </div>
        )}
        <div className="tabs">
          {["常规", "自由", "检查", "修改", "资料"].map((v, i) =>
            (i < 2 && archived) || (i === 0 && j.external) ? null : (
              <Btn
                key={v}
                cls={i === tab ? "on" : ""}
                onClick={() => switchTab(i)}
              >
                {v}
                {i === 3 && pending.length > 0 && <b>{pending.length}</b>}
                {i === 2 && j.errors.length > 0 && <b>{j.errors.length}</b>}
              </Btn>
            ),
          )}
        </div>
        <div className="sidebody" key={tab}>
          {tab < 2 && pending.length ? (
            <>
              <p className="notice">
                上一版有 {pending.length} 项修改，请先选择仅本次或永久保存。
              </p>
              <Btn cls="primary" onClick={() => T(3)}>
                确认修改范围
              </Btn>
            </>
          ) : tab === 0 ? (
            <div className="orderEditor">
              <button className="row notice" onClick={() => !dirty && T(2)}>
                {(activeView ? view?.errors : j.errors)?.length ? (
                  <AlertCircle color="#ce7300" />
                ) : (
                  <CheckCircle2 color="#149866" />
                )}
                {(activeView ? view?.errors : j.errors)?.length
                  ? (activeView ? view.errors : j.errors).length + " 项待核对"
                  : j.generic
                    ? j.trace
                      ? "绑定内容检查通过"
                      : "请人工核对文件"
                    : "自动检查通过"}
                <div className="grow" />
                <ChevronRight />
              </button>
              {dirty &&
                activeView &&
                view?.errors.map((t) => (
                  <p key={t} className="warn">
                    {t}
                  </p>
                ))}
              {!j.generic && !j.external && (
                <div className="orderLayout">
                  <PageMode
                    mode={linked.printLayout?.mode || j.pageMode || "template"}
                    disabled={localDirty}
                    onChange={(mode) => {
                      const next = { ...linked, printLayout: { mode } };
                      if (mode === j.pageMode) delete next.printLayout;
                      setData(next);
                    }}
                  />
                  {activeView && view?.pages && (
                    <small>
                      {view.pages
                        .map(
                          (n, i) =>
                            view.names[i].split("_")[0] + " " + n + " 页",
                        )
                        .join(" · ")}
                    </small>
                  )}
                  {(linked.printLayout?.mode || j.pageMode) === "force" && (
                    <small className="warn">
                      仅限本单。内容较多时文字会变小，请核对打印预览。
                    </small>
                  )}
                </div>
              )}
              {j.suggested && (
                <p className="warn">
                  常规模式将重新套用模板。外部修改请先在「修改」中核对同步。
                </p>
              )}
              <Form
                project={{
                  ...db.projects.find((p) => p.id === j.project),
                  layout: j.layout,
                  fields: j.fields,
                }}
                db={db}
                d={linked}
                set={setData}
                inline
                jump={jump}
              />
            </div>
          ) : tab === 1 ? (
            <LocalFields
              key={currentFile}
              file={currentFile}
              cells={baseCells[idx] || []}
              selected={selected}
              select={chooseCell}
              patches={patches[currentFile] || {}}
              apply={changeLocal}
            />
          ) : tab === 4 ? (
            <>
              <button className="notice row" onClick={() => T(2)}>
                {j.errors.length ? (
                  <AlertCircle color="#da8100" />
                ) : (
                  <CheckCircle2 color="#11a36e" />
                )}
                {j.errors.length
                  ? j.errors.length + " 项待核对"
                  : j.generic || j.external
                    ? j.trace
                      ? "绑定内容检查通过"
                      : "请人工核对文件"
                    : "自动检查通过"}
                <div className="grow" />
                <ChevronRight />
              </button>
              {j.note && <p>备注　{j.note}</p>}
              {j.sourceFiles.length > 0 && <h3>原始资料</h3>}
              {j.sourceFiles.map((f) => (
                <Btn
                  key={f}
                  cls="line"
                  icon={File}
                  onClick={() => request("office", { path: f })}
                >
                  {f.split("/").pop()}
                </Btn>
              ))}
              {j.versions?.length > 0 && (
                <Btn
                  cls="link"
                  onClick={() => showFile(db.root + "/orders/" + j.id)}
                >
                  查看历史修订版
                </Btn>
              )}
              <h3>订单与档案</h3>
              {!archived && !j.external && (
                <Btn icon={SquarePen} cls="link" onClick={() => switchTab(0)}>
                  编辑订单
                </Btn>
              )}
              {!j.external && !j.generic && (
                <Btn cls="link" icon={User} onClick={() => saveInfo(null)}>
                  保存客户档案
                </Btn>
              )}
              {Object.entries(j.data.values || j.data)
                .filter(([k, v]) => typeof v === "string" && v)
                .map(([k, v]) => (
                  <div key={k} className="pair">
                    <small>{labels[k] || k}</small>
                    <strong>{v}</strong>
                  </div>
                ))}
              {j.data.items?.map((p, i) => (
                <div key={i}>
                  <h3>
                    {p.model} · {p.qty} {p.uom}
                  </h3>
                  <Btn cls="link" icon={Box} onClick={() => saveInfo(p)}>
                    保存产品档案
                  </Btn>
                  {Object.entries(p)
                    .filter(([k, v]) => v)
                    .map(([k, v]) => (
                      <div key={k} className="pair">
                        <small>{labels[k] || k}</small>
                        <strong>{v}</strong>
                      </div>
                    ))}
                </div>
              ))}
            </>
          ) : tab === 2 ? (
            <>
              <Btn cls="outline" icon={RotateCcw} onClick={refresh}>
                重新读取已保存文件
              </Btn>
              {j.errors.map((e) => (
                <p className="warn" key={e}>
                  {e}
                </p>
              ))}
              {j.errors.length > 0 && !archived && !j.external && (
                <Btn cls="link" onClick={edit}>
                  更正订单资料
                </Btn>
              )}
              <TraceDetails job={j} />
              {j.rules.length > 0 && <h3>历史规则</h3>}
              {j.rules.map((l) => (
                <p key={l.id}>
                  {l.reminder ? "需人工核对" : "已启用"} · {l.title}
                </p>
              ))}
              {j.rules.some((l) => l.reminder) && (
                <label className="row">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => A(e.target.checked)}
                  />
                  已核对提醒事项
                </label>
              )}
              {j.generic || j.external ? (
                <p>
                  请人工核对金额、数量和排版。此项目不执行报关模板专项检查。
                </p>
              ) : (
                <>
                  <h3>核对范围</h3>
                  {rulesText.map((t) => (
                    <div className="line" key={t}>
                      <FileCheck2 />
                      {t}
                    </div>
                  ))}
                  <p>请在右侧核对版式与分页。</p>
                </>
              )}
            </>
          ) : (
            <>
              <div className="row">
                <Btn cls="link" icon={RotateCcw} onClick={refresh}>
                  检查修改
                </Btn>
                <div className="grow" />
                {pending.length > 1 && (
                  <Btn
                    cls="outline"
                    onClick={() =>
                      decide(
                        pending.map((c) => c.id),
                        "仅本次",
                      )
                    }
                  >
                    其余仅本次
                  </Btn>
                )}
              </div>
              {!pending.length && j.suggested && !archived && (
                <Btn cls="primary" icon={RotateCcw} onClick={edit}>
                  核对并同步到关联文件
                </Btn>
              )}
              {!j.changes.length && (
                <p className="notice">
                  保存修改后，可在这里选择仅本次或永久保存。
                </p>
              )}
              {j.changes.map((c) => (
                <Card key={c.id} {...{ c, decide, j }} />
              ))}
            </>
          )}
        </div>
        <div className="actions">
          {dirty ? (
            <p className="modeNote">请先保存修改，再确认规则、归档或打印。</p>
          ) : (
            <>
              <div className="split">
                <Btn icon={Printer} onClick={() => preview(true)}>
                  {archived
                    ? "再次打印"
                    : ready
                      ? "完成审查并打印"
                      : pending.length
                        ? "处理未分类的修改"
                        : "查看待核对项"}
                </Btn>
                <Btn
                  title="打印设置"
                  icon={SlidersHorizontal}
                  onClick={() => preview(false)}
                />
              </div>
              <div className="row">
                {archived ? (
                  <Btn onClick={back}>返回工作台</Btn>
                ) : (
                  <Btn onClick={finish}>仅归档</Btn>
                )}
                <div className="grow" />
                <Btn cls="link" onClick={() => preview(false)}>
                  打印设置与预览
                </Btn>
              </div>
            </>
          )}
        </div>
      </section>
      <PageCanvas
        data={linked}
        update={(next) => {
          select("");
          locate(null);
          setData(next);
        }}
        canMerge={
          tab === 0 &&
          !pending.length &&
          !localDirty &&
          !j.external &&
          !j.generic
        }
        view={view}
        idx={idx}
        selectFile={(i) => {
          I(i);
          select("");
        }}
        focusCell={focusCell}
        selected={selected}
        archived={archived}
        loading={loading || !activeView}
        error={error}
        retry={() => {
          setView(null);
          retry((n) => n + 1);
        }}
        dirty={dirty}
        j={j}
        openOffice={() => launch(idx)}
      />
      {pop === "leave" && (
        <Modal
          title="有未保存的修改"
          close={close}
          foot={
            <>
              <Btn onClick={close}>继续编辑</Btn>
              <Btn cls="confirmDiscard" onClick={back}>
                放弃并返回
              </Btn>
            </>
          }
        >
          <p>返回工作台将放弃当前输入，已保存的版本不受影响。</p>
        </Modal>
      )}
      {pop === "saveInfo" && (
        <Modal
          title={record.product ? "确认产品资料" : "确认客户资料"}
          close={close}
          foot={
            <Btn
              cls="primary"
              onClick={() =>
                task("保存资料", async () => {
                  await request("catalog", {
                    kind: record.product ? "product" : "customer",
                    row: record.row,
                  });
                  close();
                  alert("档案已保存，空白字段保留原值");
                })
              }
            >
              备份并写入信息表
            </Btn>
          }
        >
          <p>
            按{record.product ? "型号" : "公司名称"}更新或新增档案。
            {record.product ? "包装重量请填写单件数据，不能用整票合计。" : ""}
            修改前会备份原表。
          </p>
          <Entry
            unit
            d={record.row}
            set={(row) => Record({ ...record, row })}
            keys={
              record.product
                ? [
                    "model",
                    "zh",
                    "item",
                    "hs",
                    "pack",
                    "size",
                    "gross",
                    "net",
                    "battery",
                    "material",
                    "purpose",
                    "detail",
                  ]
                : ["name", "addr", "tel", "country"]
            }
          />
        </Modal>
      )}
      {pop === "edit" && (
        <Modal
          wide
          title="更新订单信息"
          close={close}
          foot={
            <>
              <Btn onClick={close}>取消</Btn>
              <Btn cls="primary" disabled={!data.name.trim()} onClick={revise}>
                按订单生成新版本
              </Btn>
            </>
          }
        >
          <p className="warn">
            请先保存并关闭旧文件。已带入可识别的字段修改，请逐项核对。按下方数据重新套用模板，手动排版及未识别的修改仅保留在旧版。
          </p>
          <Form
            project={{
              ...db.projects.find((p) => p.id === j.project),
              layout: j.layout,
              fields: j.fields,
            }}
            db={db}
            d={data}
            set={D}
          />
        </Modal>
      )}
      {pop === "print" && (
        <Print {...{ db, j, task, prep, close, update, send, alert }} />
      )}
      {pop === "done" && (
        <Modal
          title="已归档"
          close={back}
          foot={
            <Btn cls="primary" onClick={back}>
              回到工作台
            </Btn>
          }
        >
          <p>{sent || "已复制已审查的文件，草稿保留在本机。"}</p>
          <Btn cls="link" onClick={() => showFile(j.dir)}>
            在访达中查看
          </Btn>
        </Modal>
      )}
    </div>
  );
}
function App() {
  const [db, B] = state(null),
    [busy, W] = state(""),
    [message, M] = state(""),
    [job, J] = state(null),
    counter = ref(0),
    refreshSequence = ref(0);
  const alert = (s) => M(String(s));
  window.reportDF = alert;
  async function reload() {
    const seq = ++refreshSequence.current;
    let d = await request("home");
    if (seq === refreshSequence.current) B(d);
    return d;
  }
  async function update(patch) {
    let prefs = { ...db.prefs, ...patch };
    await request("prefs", { prefs });
    B((x) => ({ ...x, prefs }));
  }
  function task(msg, fn) {
    let n = ++counter.current;
    W(msg);
    return Promise.resolve()
      .then(fn)
      .catch((e) => alert(e.message || e))
      .finally(() => {
        if (n === counter.current) W("");
      });
  }
  const back = () =>
    task("刷新记录", async () => {
      await request("panel", { small: false });
      J(null);
      await reload();
    });
  function review(id, j) {
    return task("打开审查", async () => {
      let r = j || (await request("open", { id }));
      J(r);
    });
  }
  effect(() => {
    task("载入本机资料", reload);
    window.onunhandledrejection = (e) =>
      alert(e.reason?.message || String(e.reason));
  }, []);
  effect(() => {
    window.receiveOrder = (id) => {
      if (!db || busy) return false;
      if (job) {
        if (job.id === id) return true;
        alert("新订单已存入草稿。返回工作台后可查看。");
        return true;
      }
      review(id);
      return true;
    };
  }, [db, busy, job]);
  effect(() => {
    if (!db) return;
    let live = true;
    function unavailable({ detail }) {
      if (job && job.id !== detail.id) return;
      if (job?.archive) J(null);
      alert(detail.message);
      reload().catch((e) => alert(e.message || String(e)));
    }
    async function recheck() {
      if (busy || (job && !job.archive)) return;
      try {
        if (job) await request("poll", { id: job.id, rev: job.rev });
        else {
          const seq = ++refreshSequence.current;
          const fresh = await request("home");
          if (live && seq === refreshSequence.current) B(fresh);
        }
      } catch (e) {
        if (live) alert(e.message || String(e));
      }
    }
    window.addEventListener("archive-unavailable", unavailable);
    window.addEventListener("docflow-active", recheck);
    return () => {
      live = false;
      window.removeEventListener("archive-unavailable", unavailable);
      window.removeEventListener("docflow-active", recheck);
    };
  }, [job, db, busy]);
  const ctx = { db, reload, task, update, alert, review, back };
  return (
    <>
      {db ? (
        job ? (
          <Review key={job.id} initial={job} {...ctx} />
        ) : (
          <Home {...ctx} />
        )
      ) : (
        <div className="loading">
          <img src={folder} />
          <h2>DocFlow</h2>
          {!busy && (
            <Btn onClick={() => task("读取资料", reload)}>重新载入</Btn>
          )}
        </div>
      )}
      {busy && (
        <div className="wait">
          <div>
            <span />
            {busy}
          </div>
        </div>
      )}
      {message && (
        <div className="message" role="status">
          <Info />
          <div className="grow">{message}</div>
          <Btn icon={X} onClick={() => M("")} />
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
