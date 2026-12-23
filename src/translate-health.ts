// 自動翻訳がうまくいっているかの記録。動かなくなったら、間隔を延ばしながら試し直し、利用者に一度だけ知らせる。

const FIRST_WAIT = 5 * 60_000;
const MAX_WAIT = 60 * 60_000;

/** AI のコマンド（Claude Code など）が、この端末に見つからない */
export class ToolMissing extends Error {
  constructor(readonly tool: string) {
    super(`${tool}: not found`);
  }
}

/** 返事は来たが、形が違う。サービスではなく渡した記事のせいかもしれないので、止まったとはみなさない */
export function isBadReply(e: unknown): boolean {
  return e instanceof SyntaxError || (e instanceof Error && /unexpected reply/.test(e.message));
}

export class TranslateHealth {
  private fails = 0;
  private until = 0;
  private told = false;

  /** 裏の翻訳を試してよいか（失敗のあとは、しばらく待つ） */
  mayTry(now: number): boolean {
    return now >= this.until;
  }

  ok(): void {
    this.fails = 0;
    this.until = 0;
    this.told = false;
  }

  /** 失敗を記録する。利用者に知らせるべきなら true：コマンドが無ければすぐ、ほかは待って試し直しても失敗したとき。続けて失敗しても一度だけ */
  failed(e: unknown, now: number): boolean {
    // 待っているあいだの失敗（同時に取り込んだほかのフィードなど）は、続けての失敗とは数えない
    if (this.mayTry(now)) {
      this.until = now + Math.min(MAX_WAIT, FIRST_WAIT * 2 ** this.fails);
      this.fails++;
    }
    if (this.told || !(e instanceof ToolMissing || this.fails >= 2)) return false;
    this.told = true;
    return true;
  }
}
