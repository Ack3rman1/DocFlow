"""Declarative template rules shared by previews, drafts and sample generation."""

from datetime import date
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP, localcontext
from operator import add, sub, mul, truediv
import re

OPS = {"add": (add, "+"), "sub": (sub, "−"), "mul": (mul, "×"), "div": (truediv, "÷")}
DATE_FORMATS = {
    "iso": "%Y-%m-%d",
    "compact": "%Y%m%d",
    "cn": "%Y年%m月%d日",
    "slash": "%Y/%m/%d",
}
CONDITIONS = {"present", "empty", "eq", "ne", "gt", "lt", "contains"}


def numeric(value, key):
    t = str(value).strip()
    if not re.fullmatch(r"[+-]?(?:[0-9]{1,22}(?:\.[0-9]{0,12})?|\.[0-9]{1,12})", t):
        raise ValueError(f"「{key}」需要有效数字，请检查 {t[:35]}")
    return Decimal(t)


def validate(opts, fields):
    rules = opts["calculations"]
    seen = set()
    visiting = set()

    def visit(key):
        if key not in fields:
            raise ValueError(f"找不到「{key}」，请检查已改名或移除的规则字段")
        if key in visiting:
            raise ValueError(f"「{key}」的计算规则存在循环引用")
        if key not in rules or key in seen:
            return
        visiting.add(key)
        rule = rules[key]
        op = rule["op"]
        if op in OPS or op == "sum":
            if not str(rule.get("places", 2)) in list("0123456"):
                raise ValueError("小数位数应为 0 到 6")
            inputs = [rule.get("a", "")] + ([rule.get("b", "")] if op != "sum" else [])
            for other in inputs:
                visit(other)
            many = any(fields[k] == "item" for k in inputs)
            if op == "sum":
                if not many or fields[key] == "item":
                    raise ValueError("合计需要选取明细列并写入单值字段")
            elif many != (fields[key] == "item"):
                raise ValueError(f"「{key}」的明细与单值类型不匹配，请检查行用途")
        elif op not in ("date", "number") or fields[key] == "item":
            raise ValueError(f"「{key}」的生成方式无效，日期和编号需使用单值字段")
        visiting.remove(key)
        seen.add(key)

    for key in rules:
        visit(key)
    for area, test in opts["conditions"].items():
        if (
            opts["roles"].get(area) in (None, "fixed", "spare")
            or test.get("op") not in CONDITIONS
        ):
            raise ValueError("请重新检查区域显示条件")
        visit(test.get("key", ""))
        if test["op"] not in ("empty", "present") and not test.get("value", "").strip():
            raise ValueError("请填写区域条件的比较值")
        if test["op"] in ("gt", "lt"):
            numeric(test.get("value", ""), "条件比较值")
    for area, name in opts["groups"].items():
        if name and opts["roles"].get(area) != "item":
            raise ValueError(f"请将「{name}」分组的区域设为商品明细")
    for pair in opts["checks"]:
        visit(pair.get("a", ""))
        visit(pair.get("b", ""))
        if pair["a"] == pair["b"]:
            raise ValueError("请选择两个不同的核对字段")


def evaluate(opts, fields, data):
    validate(opts, fields)
    values = dict(data["values"])
    rules = opts["calculations"]
    trace = {}
    for key in rules:
        values.pop(key, None)

    def resolve(key):
        if key not in rules or key in values:
            return values.get(key, "")
        r = rules[key]
        op = r["op"]
        if op == "date":
            value = date.fromisoformat(data["date"]).strftime(
                DATE_FORMATS.get(r.get("format"), DATE_FORMATS["iso"])
            )
            reason = "制单日期"
        elif op == "number":
            value = r.get("prefix", "") + data["number"] + r.get("suffix", "")
            reason = "前缀 + 本单编号 + 后缀"
        else:
            a = r["a"]
            left = resolve(a)
            right = resolve(r["b"]) if op != "sum" else ""
            reason = "合计 " + a if op == "sum" else f'{a} {OPS[op][1]} {r["b"]}'
            places = int(r.get("places", 2))
            reason += f" · 保留 {places} 位小数"
            value = ""
            if left.strip() and (op == "sum" or right.strip()):
                with localcontext() as ctx:
                    ctx.prec = 64

                    def fmt(n):
                        try:
                            return format(
                                n.quantize(
                                    Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP
                                ),
                                "f",
                            )
                        except InvalidOperation:
                            raise ValueError(f"「{key}」计算结果超出范围")

                    x = [numeric(v, a) for v in left.split("\n")]
                    if op == "sum":
                        value = fmt(sum(x))
                    else:
                        y = [numeric(v, r["b"]) for v in right.split("\n")]
                        if fields[a] != "item":
                            x *= len(y)
                        elif fields[r["b"]] != "item":
                            y *= len(x)
                        if len(x) != len(y):
                            raise ValueError(f"「{key}」参与计算的明细行数不一致")
                        if op == "div" and not all(y):
                            raise ValueError(f"「{key}」的除数不能为 0")
                        value = "\n".join(fmt(OPS[op][0](u, v)) for u, v in zip(x, y))
        values[key] = value
        trace[key] = reason
        return value

    for key in rules:
        resolve(key)
    hidden = []
    for area, rule in opts["conditions"].items():
        key = rule["key"]
        op = rule["op"]
        wanted = rule.get("value", "").strip()
        parts = [s.strip() for s in values.get(key, "").splitlines() if s.strip()]
        if op == "present":
            show = bool(parts)
        elif op == "empty":
            show = not parts
        elif op == "eq":
            show = wanted in parts
        elif op == "ne":
            show = bool(parts) and wanted not in parts
        elif op == "contains":
            show = any(wanted in s for s in parts)
        else:
            nums = [numeric(v, key) for v in parts]
            bound = numeric(wanted, key)
            show = any(v > bound if op == "gt" else v < bound for v in nums)
        if not show:
            hidden.append(area)
    return dict(values=values, computed=trace, hidden=hidden)


def apply(opts, fields, data, areas):
    state = evaluate(opts, fields, data)
    data["values"] = state["values"]
    opts["_hidden"] = state["hidden"]
    sizes = {}
    visible = set()
    for area in areas:
        ident = area["id"]
        if ident in state["hidden"] or opts["roles"].get(ident) in ("fixed", "spare"):
            continue
        keys = [
            opts["bindings"].get(s["id"], {}).get("key", s["label"])
            for s in area["slots"]
        ]
        visible.update(k for k in keys if k)
        group = opts["groups"].get(ident, "").strip()
        if group:
            for key in keys:
                size = len(data["values"].get(key, "").splitlines())
                if size and sizes.setdefault(group, size) != size:
                    raise ValueError(
                        f"「{group}」分组中的「{key}」与其他明细行数不一致"
                    )
    return dict(
        computed=state["computed"], hidden=state["hidden"], visible=sorted(visible)
    )


def check(j):
    d = j["data"]
    trace = j.get("trace", {})
    visible = set(trace.get("visible", d["values"]))
    errors = [
        "未填写：" + k
        for k, v in d["values"].items()
        if k in visible
        and not v.strip()
        and j.get("fields", {}).get(k) not in ("fixed", "condition")
    ]
    for check in j.get("layout", {}).get("checks", []):
        a, b = check["a"], check["b"]
        if not {a, b} <= visible:
            continue
        x, y = d["values"].get(a, ""), d["values"].get(b, "")
        if check.get("numeric"):
            try:
                ok = bool(x and y) and [numeric(v, a) for v in x.splitlines()] == [
                    numeric(v, b) for v in y.splitlines()
                ]
            except ValueError:
                ok = False
        else:
            ok = x.strip() == y.strip()
        if not ok:
            errors.append(f"核对不一致：{a} 与 {b}")
    for f, refs in trace.get("locations", {}).items():
        for ref, rec in refs.items():
            current = j["snap"].get(f, {}).get(ref, [""])[0]
            if rec.get("numeric") and current and rec["expected"]:
                try:
                    if Decimal(current) == Decimal(rec["expected"]):
                        continue
                except InvalidOperation:
                    pass
            if current != rec["expected"]:
                errors.append(
                    f'{f} · {ref} · {"、".join(rec["keys"])} 与制单数据不一致（应为 {rec["expected"][:70]}，实际 {current[:70] or "空白"}）'
                )
    return errors
