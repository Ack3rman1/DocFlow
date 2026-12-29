from qa_order import *

for num in [1, 7, 20]:
    data = copy.deepcopy(d)
    data.update(
        addr="\n".join(
            "Line " + str(i) + " Business Park, Example Industrial Estate"
            for i in range(1, 7)
        ),
        expected="",
        items=[
            dict(data["items"][0], item=f"Test {i+1} sampler", detail="")
            for i in range(num)
        ],
    )
    j = call("new", data=data)
    print(j["errors"])
    assert not j["errors"]
    for f in service.paths(j)[:2]:
        sh = xl.load_workbook(f).active
        print(
            f.name[:2],
            sh.print_title_rows,
            sh.print_area,
            sh.page_setup.fitToHeight,
            [b.id for b in sh.row_breaks.brk],
            [(i, sh.row_dimensions[i].height) for i in range(9, min(23, sh.max_row))],
        )
        assert any("Line 6" in str(c.value) for c in sh["B"])
        assert any(data["tel"] in str(c.value) for c in sh["B"])
    for f in service.preview(j):
        pdf = pypdf.PdfReader(f)
        print(f.stem[:4], len(pdf.pages))
        for pg in pdf.pages:
            t = pg.extract_text().replace("\n", " ")
            print(t[:40], t[-55:])
