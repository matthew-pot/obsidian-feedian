import esbuild from "esbuild";
import process from "process";
import { readFileSync } from "fs";

const prod = process.argv[2] === "production";
// "once"：開発版を1回だけビルドして終わる（実機検証用の配布物を作るとき）
const once = prod || process.argv[2] === "once";

// アプリと同じコード（src/catalog/pack.ts）で、同梱するカタログを圧縮する
const { outputFiles } = await esbuild.build({ entryPoints: ["src/catalog/pack.ts"], bundle: true, write: false, format: "esm", platform: "node" });
// eslint-disable-next-line no-unsanitized/method -- 読み込むのは、このリポジトリの pack.ts をいま変換したもの
const { packCatalog } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`);
const packedCatalog = {
  name: "packed-catalog",
  setup(build) {
    build.onLoad({ filter: /[\\/]catalog[\\/](feeds|search-only)\.json$/ }, ({ path }) => ({
      contents: JSON.stringify(packCatalog(JSON.parse(readFileSync(path, "utf8")))),
      loader: "json",
    }));
  },
};

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*"],
  format: "cjs",
  target: "es2022",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  define: {
    __FEEDIAN_DEV__: JSON.stringify(!prod),
  },
  outfile: "main.js",
  minify: prod,
  // 日本語などを \uXXXX に書き換えない（既定では1文字が6バイトになる）
  charset: "utf8",
  plugins: [packedCatalog],
});

if (once) {
  await context.rebuild();
  process.exit(0);
} else {
  await context.watch();
}