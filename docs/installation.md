# 安装与首次运行

[项目首页](../README.md) · [使用手册](guide.md)

## 1. 准备环境

当前构建脚本面向 Apple Silicon Mac，最低系统版本为 macOS 14。准备 Xcode 命令行工具、Git、Node.js（含 npm）和 Python 3.12。打印预览需要 LibreOffice，建议安装到应用程序目录。应用采用本机签名，尚未经过 Apple 公证。

## 2. 从源码构建

在终端运行以下命令。已有项目目录时，直接进入该目录，从安装依赖开始。

```bash
git clone https://github.com/Ack3rman1/DocFlow.git
cd DocFlow
npm ci
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
bash engine-build.sh
bash package-mac.sh full
```

构建结果在 `dist/DocFlow.app`。只需检查前端能否编译时可运行 `npm run build`，该命令不会生成 Mac 应用。

## 3. 准备首次启动需要的两张表

桌面版启动时从 `~/.codex/skills/export-customs-docs/assets/templates/` 读取客户和产品信息。已有这两张表时可跳过此步。首次使用可在项目根目录执行下面的命令，只创建缺少的文件，已有文件保持原样。

```bash
.venv/bin/python - <<'PY'
from pathlib import Path
from openpyxl import Workbook

folder = Path.home() / ".codex/skills/export-customs-docs/assets/templates"
folder.mkdir(parents=True, exist_ok=True)
for name, columns in {
    "客户信息.xlsx": "公司名称 地址1 地址2 地址3 电话 国家",
    "产品信息.xlsx": "中文品名 英文品名 型号 HS编码 毛重 净重 包装 尺寸 电池 材料 用途 货描",
}.items():
    path = folder / name
    if path.exists():
        continue
    book = Workbook()
    book.active.append(columns.split())
    with path.open("xb") as stream:
        book.save(stream)
PY
```

## 4. 启动并试填

```bash
open dist/DocFlow.app
```

也可以将应用复制到个人的「应用程序」文件夹。若已有旧版，请先备份。

1. 新建 Excel 文件，在 A1 输入「买方」，在 B1 输入「客户名称」，把 B1 字体改成纯红色并保存为 `.xlsx`。
2. 在 DocFlow 点击「新建项目」，上传文件，选择红色标记。
3. 在「字段绑定」中把 B1 设为手填字段，保留 A1 原文。进入「试填与检查」，生成样张并检查替换位置。

### 使用内置出口报关项目

内置项目依赖固定的单元格和段落位置。请在上述模板目录放入匹配的原始文件，仅给其他文件改名无法完成配置。

| 文件名 | 用途 |
| --- | --- |
| `发票模版.xlsx` | 商业发票 |
| `箱单模版.xlsx` | 装箱单 |
| `报关单模板.xlsx` | 报关单 |
| `中文合同海关模版.docx` | 带电商品的中文合同 |

没有配套文件时，请使用「新建项目」导入自己的模板。自建项目使用自定义字段与规则，不自动套用内置报关项目的专项检查。

## 遇到问题

- **启动时提示找不到工作簿**　检查第 3 步的目录、文件名和读取权限。
- **没有打印预览**　检查 `/Applications/LibreOffice.app`，或用 Excel、Word 打开成品核对版式。
- **数据备份**　订单、草稿和历史版本位于 `~/Library/Application Support/DocFlow`。信息表、模板与归档目录需要分别备份，详见[本机数据与维护](guide.md#本机数据与维护)。
