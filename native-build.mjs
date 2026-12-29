import { build } from "esbuild";
import fs from "node:fs";
const js = (
  await build({
    entryPoints: ["workspace.jsx"],
    write: false,
    platform: "browser",
    bundle: true,
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".png": "dataurl" },
    legalComments: "inline",
  })
).outputFiles[0].text;
fs.writeFileSync(
  "build/workspace.html",
  `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data: blob:"><title>DocFlow · 资料工作台</title><style>${fs.readFileSync("style.css", "utf8") + fs.readFileSync("native.css", "utf8")}</style></head><body><div id="root"></div><script>${js.replaceAll("</script", "<\\/script")}</script></body></html>`,
);
