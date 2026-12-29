from qa_order import *

j = call("archive", id=j["id"], rev=j["rev"])
original = Path(j["archive"])
retained = service.dirjob(j) / j["rev"] / "final"
assert retained.is_dir()
assert len(call("preview", id=j["id"])["files"]) == 4
number = call("home")["next"]


def check(message):
    home = call("home")
    assert not home["jobs"] and not home["history"] and not home["deleted"]
    assert (
        len(home["missing"]) == 1 and home["missing"][0]["problem"]["reason"] == message
    )
    assert home["next"] == number and retained.is_dir()
    for op in ["open", "preview", "editorPreview", "print", "poll"]:
        try:
            call(op, id=j["id"], printer="QA-INVALID", plan=[], rev=j["rev"])
        except ValueError as e:
            assert "归档资料暂不可用" in str(e), (op, str(e))
        else:
            raise AssertionError(op)
    assert not (service.dirjob(j) / "bad").exists()
    print(message, "PASS")


original.rename(root / "unavailable")
check("找不到归档文件夹")
assert not original.exists()
(root / "unavailable").rename(original)
path = original / j["files"][0]
path.rename(root / "missing")
check("归档文件缺失或为空")
assert call("home")["missing"][0]["problem"]["files"] == [path.name]
path.touch()
check("归档文件缺失或为空")
(root / "missing").replace(path)
assert call("open", id=j["id"])["number"] == j["number"]
assert len(call("home")["jobs"]) == 1 and not call("home")["missing"]
assert len(call("editorPreview", id=j["id"], rev=j["rev"])["files"]) == 4
print("Restored files PASS")
