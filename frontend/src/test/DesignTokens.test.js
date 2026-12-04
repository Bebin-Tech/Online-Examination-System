import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve('src/styles/tokens.css'), 'utf8');
const blocks = [...css.matchAll(/(?:^|\n)([^{}]+)\{([^{}]+)\}/g)];
function tokens(selector) {
  const body = blocks.find((block) => block[1].includes(selector))[2];
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/g)].map((match) => [
      match[1],
      match.slice(2).map(Number),
    ]),
  );
}
function luminance([hue, saturation, lightness]) {
  const h = hue / 60;
  const s = saturation / 100;
  const l = lightness / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = l - c / 2;
  const sectors = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const rgb = sectors[Math.floor(h) % 6]
    .map((value) => value + m)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
const pairs = [
  ['foreground', 'background'],
  ['foreground', 'card'],
  ['muted-foreground', 'card'],
  ['muted-foreground', 'muted'],
  ['primary-foreground', 'primary'],
  ['accent-foreground', 'accent'],
  ['success-foreground', 'success'],
  ['danger-foreground', 'danger'],
  ['warning-foreground', 'warning'],
];
for (const mode of ['light', 'dark']) {
  describe(`${mode} theme text contrast`, () => {
    const colors = tokens(mode === 'light' ? ':root' : "[data-theme='dark']");
    it.each(pairs)('%s on %s meets AA normal-text contrast', (foreground, background) => {
      const values = [luminance(colors[foreground]), luminance(colors[background])].sort(
        (a, b) => b - a,
      );
      expect((values[0] + 0.05) / (values[1] + 0.05)).toBeGreaterThanOrEqual(4.5);
    });
    it('keeps essential input boundaries distinguishable from their surface', () => {
      const values = [luminance(colors['input-border']), luminance(colors.card)].sort(
        (a, b) => b - a,
      );
      expect((values[0] + 0.05) / (values[1] + 0.05)).toBeGreaterThanOrEqual(3);
    });
  });
}
