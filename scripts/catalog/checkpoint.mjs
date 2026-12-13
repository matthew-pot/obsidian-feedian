// 見直しの途中の成果を main に反映する（GitHub Actions の中だけで動く）。
// 使い方: node scripts/catalog/checkpoint.mjs "<何を足したかの短い説明>"
// カタログの元とカタログ（と語彙）だけをコミットし、main に取り込んでからプッシュする。
// プラグインは1日に1回 main のカタログを取りに来るので、ここで反映した分は、見直しが終わるのを待たずに届く。
import { execFileSync } from "child_process";

if (process.env.GITHUB_ACTIONS !== "true") {
  console.log("checkpoint: runs only in GitHub Actions (nothing pushed)");
  process.exit(0);
}
const FILES = ["catalog/feeds.json", "scripts/catalog/candidates.json", "src/catalog/vocab.ts", "src/catalog/sub-labels.ts"];
const git = (...args) => execFileSync("git", args, { stdio: "inherit" });
const quiet = (...args) => {
  try {
    execFileSync("git", args, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

git("add", ...FILES);
if (quiet("diff", "--cached", "--quiet")) {
  console.log("checkpoint: nothing new");
  process.exit(0);
}
const note = (process.argv[2] ?? "").replace(/\s+/g, " ").slice(0, 120);
git("commit", "-q", "-m", `Catalog review: ${note || "progress"}`);
// 他のコミット（毎週の確認など）が先に入っていれば、取り込んでからプッシュする
for (let i = 0; i < 3; i++) {
  if (quiet("pull", "-q", "--rebase", "origin", "main") && quiet("push", "-q", "origin", "HEAD:main")) {
    console.log("checkpoint: pushed to main");
    process.exit(0);
  }
  quiet("rebase", "--abort");
}
// 反映できなくても見直しは続ける（最後の手順で、まとめてもう一度試す）
console.log("checkpoint: could not push now; the final step will try again");
