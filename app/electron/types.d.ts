declare module 'ifvms' {
  export const ZVM: any;
}

declare module 'glkote-term' {
  export const Glk: any;
  export const RemGlkOte: any;
  export const DumbGlkOte: any;
  export const GlkOte: any;
}

declare module 'glkote-term/src/electrofs.js' {
  export class Dialog {
    constructor();
    streaming: boolean;
    get_user_path(): string;
    get_temp_path(): string;
    log(message: string): void;
    open(
      tosave: boolean,
      usage: string,
      gameid: string,
      callback: (ref: { filename: string; usage: string } | null) => void
    ): void;
  }
}
