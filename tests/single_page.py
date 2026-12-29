from qa_order import *

data = dict(
    d,
    expected="",
    items=[
        dict(
            d["items"][0],
            item=f"Instrument kit {i}",
            detail="",
            battery="有" if not i else "无",
            qty="1",
            unit="25",
        )
        for i in range(60)
    ],
)
assert call("templateOpen", project="export")["options"]["pageMode"] == "smart"
for n, mode in [(9, "smart"), (9, "template"), (60, "smart"), (60, "force")]:
    job = call(
        "new", data=dict(data, items=data["items"][:n], printLayout={"mode": mode})
    )
    assert not job["errors"], job["errors"]
    ps = call("editorPreview", id=job["id"], rev=job["rev"])
    print(n, mode, ps["pages"], flush=True)
    assert all(len(ps["tables"][i]) == n for i in range(2))
    if mode == "force" or n == 9 and mode == "smart":
        assert ps["pages"] == [1] * 4
    else:
        assert max(ps["pages"]) > 1
    if mode == "template":
        test = root / "overflow.pdf"
        shutil.copyfile(ps["files"][3], test)

        def read():
            doc = pypdf.PdfReader(test)
            return len(doc.pages), "".join(
                "".join(p.extract_text().split()) for p in doc.pages
            )

        pages, text = read()
        assert pages > 1
        service.force_sheet(test)
        assert read() == (1, text)
