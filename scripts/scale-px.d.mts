export function scalePx(value: string): string;
export function scalePxPlugin(): {
  postcssPlugin: string;
  Declaration(decl: { prop: string; value: string }): void;
};
