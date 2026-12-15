// 処理中のボタン。disabled にすると、カーソルが禁止マークになり「できない」ように見えるので、無効にせず処理中と示す。

/** job が終わるまで、ボタンを処理中の表示にする（label があれば文字も替える）。処理中にもう一度押しても何もしない */
export async function runBusy(btn: HTMLElement, label: string, job: () => Promise<unknown>): Promise<void> {
  if (btn.getAttribute("aria-busy") === "true") return;
  const before = btn.textContent;
  btn.setAttribute("aria-busy", "true");
  if (label) btn.textContent = label;
  try {
    await job();
  } finally {
    btn.removeAttribute("aria-busy");
    if (label) btn.textContent = before;
  }
}
