"""No files, no network: verify rule failure paths independently of the UI."""

import sys

sys.path.insert(0, "engine")
import automation as rules
from layout import settings
from copy import deepcopy

fields = dict(
    qty="item",
    price="item",
    amount="item",
    total="total",
    other="normal",
    fee="condition",
)
opts = settings(
    dict(
        roles={"a": "item", "b": "item", "c": "condition"},
        groups={"a": "lines", "b": "lines"},
        conditions={"c": dict(key="fee", op="gt", value="0")},
        calculations={
            "amount": dict(op="mul", a="qty", b="price"),
            "total": dict(op="sum", a="amount"),
        },
        checks=[dict(a="total", b="other", numeric=True)],
    )
)
areas = [
    dict(id=x, slots=[dict(id=k, label=k) for k in keys])
    for x, keys in [("a", ["qty", "amount"]), ("b", ["price"]), ("c", ["fee"])]
]
data = dict(
    values=dict(
        qty="1\n2", price="1.255\n3.001", amount="wrong", fee="0", other="7.260"
    )
)
result = rules.evaluate(opts, fields, data)
assert result["values"]["amount"] == "1.26\n6.00"
assert result["values"]["total"] == "7.26"
assert result["hidden"] == ["c"]
job = dict(layout=opts, fields=fields, data=dict(values=result["values"]))
assert not rules.check(job)
job["data"]["values"]["other"] = "5"
assert any("不一致" in x for x in rules.check(job))


def fails(fn, reason):
    try:
        fn()
    except ValueError as e:
        assert reason in str(e), str(e)
    else:
        raise AssertionError(reason)


for p, msg in [("2", "行数"), ("x\n2", "有效数字")]:
    d = deepcopy(data)
    d["values"]["price"] = p
    fails(lambda: rules.evaluate(opts, fields, d), msg)
o = deepcopy(opts)
o["calculations"]["amount"]["op"] = "div"
d = deepcopy(data)
d["values"]["price"] = "2\n0"
fails(lambda: rules.evaluate(o, fields, d), "除数")
o["calculations"]["amount"]["b"] = "total"
fails(lambda: rules.validate(o, fields), "循环")
o = deepcopy(opts)
o["calculations"] = {}
d = deepcopy(data)
d["values"]["price"] = "1"
d["values"]["amount"] = ""
fails(lambda: rules.apply(o, fields, d, areas), "行数")
for key in ["price", "qty"]:
    d = deepcopy(data)
    d["values"][key] = ""
    assert rules.evaluate(opts, fields, d)["values"]["total"] == ""
print("PASS rounding, group mismatch, division by zero, cycle, blanks, numeric checks")
