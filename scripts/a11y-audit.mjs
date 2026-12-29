// M5 accessibility pass (PHASE1_SPEC 5.1, 10): checks a page as it is shown.
// - every visible control has an accessible name;
// - text is at least 13 px (secondary text; labels 15 px is checked by eye);
// - touch targets are at least 44 × 44 px, except the compact clutch drawing of Easy mode,
//   which the owner accepted narrower (ROADMAP decisions, M4a review), and the section headers
//   on a phone, which the owner asked to be thinner lines (issue #79, M35);
// - text on a plain ground stands out from it (4.5 to 1; 3 to 1 for large text), PHASE_LOOK_SPEC 2;
// - the Tab key reaches every control in order and never gets stuck.
// Used by scripts/shots-m5.mjs; returns a list of problems (empty = fine).

/**
 * Controls that may be smaller than 44 px (owner decisions: the compact clutches after M4a; the
 * 34 px section headers and their "?" buttons on a phone, issue #79; M39: the narrow grip on a
 * panel column's border; PR #320: the console's menu buttons get lower, 44 px down to 24 px, where
 * a low window has no room for them between the instrument card and the band).
 */
const SMALL_OK = [
  '.clutch-drawing .clutch',
  '.section-toggle',
  '.section-explain',
  // M39: the 8 px grip on a column's border is a mouse drag handle; the keyboard has its arrow
  // keys and the 44 px button folds the column.
  '.col-grip',
  // M51: 27 px handle strip; the tabs row under it also drags the sheet.
  '.sheet-handle',
  // The menu stays above the band since M160; tests/lowWindow.test.ts keeps it at 44 px elsewhere.
  '.console-menu-item',
];

/** Text that may be smaller than 13 px: none since M5 (owner, PR #19: taller clutches). */
const SMALL_TEXT_OK = [];

export async function auditPage(page, label) {
  // Sizes are read at rest: the console band's columns ease over 200 ms when a block appears.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation instanceof CSSTransition)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  const found = await page.evaluate(
    ([smallOk, smallTextOk]) => {
      const problems = [];
      const visible = (element) => {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        const style = getComputedStyle(element);
        return style.visibility !== 'hidden' && style.display !== 'none';
      };
      const hiddenFromAll = (element) => element.closest('[aria-hidden="true"], [hidden], [inert]');
      const describe = (element) => {
        const id = element.id ? `#${element.id}` : '';
        const raw = element.getAttribute('class') ?? '';
        const cls = raw ? `.${raw.trim().split(/\s+/).join('.')}` : '';
        const test = element.getAttribute('data-testid');
        return `${element.tagName.toLowerCase()}${id}${cls}${test ? `[${test}]` : ''}`;
      };
      const nameOf = (element) => {
        const aria = element.getAttribute('aria-label');
        if (aria?.trim()) return aria.trim();
        const by = element.getAttribute('aria-labelledby');
        if (by) {
          const text = by
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
            .trim();
          if (text) return text;
        }
        if (element.id) {
          const label = document.querySelector(`label[for="${element.id}"]`);
          if (label?.textContent?.trim()) return label.textContent.trim();
        }
        const wrapping = element.closest('label');
        if (wrapping?.textContent?.trim()) return wrapping.textContent.trim();
        const title = element.getAttribute('title') ?? element.querySelector('title')?.textContent;
        if (title?.trim()) return title.trim();
        if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(element.tagName)) {
          const text = element.textContent?.trim();
          if (text) return text;
        }
        return '';
      };
      const controls = [
        ...document.querySelectorAll(
          'button, input, select, textarea, a[href], [role="button"], [role="tab"], [role="slider"], [role="switch"], [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((element) => visible(element) && !hiddenFromAll(element));
      for (const element of controls) {
        if (!nameOf(element)) problems.push(`no accessible name: ${describe(element)}`);
        if (smallOk.some((selector) => element.matches(selector))) continue;
        // An input inside a label is hit through the label.
        const target =
          element.tagName === 'INPUT' && element.closest('label')
            ? element.closest('label')
            : element;
        const rect = target.getBoundingClientRect();
        if (rect.width < 43.5 || rect.height < 43.5) {
          problems.push(
            `small touch target ${Math.round(rect.width)}×${Math.round(rect.height)}: ${describe(target)} "${nameOf(element).slice(0, 30)}"`,
          );
        }
      }
      // Text size: every visible element with its own text.
      const seen = new Set();
      for (const element of document.querySelectorAll('body *')) {
        if (!visible(element) || hiddenFromAll(element)) continue;
        const own = [...element.childNodes].some(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
        );
        if (!own || smallTextOk.some((selector) => element.matches(selector))) continue;
        const size = parseFloat(getComputedStyle(element).fontSize);
        // SVG text is drawn in its own units: check the size it ends up on screen.
        const shown =
          element instanceof SVGElement ? element.getBoundingClientRect().height * 0.8 : size;
        if (shown < 12.5) {
          const key = `${describe(element)} ${Math.round(shown)}`;
          if (!seen.has(key)) {
            seen.add(key);
            problems.push(
              `text ${shown.toFixed(1)} px < 13 px: ${describe(element)} "${element.textContent.trim().slice(0, 30)}"`,
            );
          }
        }
      }
      // Contrast: text against the plain colours behind it. What lies under a see-through ground is
      // the 3D picture, so the worse of black and white counts. A drawing, a gradient and a control
      // that cannot be used now are left out.
      const rgba = (colour) => {
        const n = (colour.match(/-?[\d.]+/g) ?? [0, 0, 0, 0]).map(Number);
        const scale = colour.startsWith('color(') ? 255 : 1;
        return [n[0] * scale, n[1] * scale, n[2] * scale, n[3] ?? 1];
      };
      const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
      const light = (colour) => {
        const [r, g, b] = colour.map((v) =>
          v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const faint = new Set();
      for (const element of document.querySelectorAll('body *')) {
        if (element instanceof SVGElement || !visible(element) || hiddenFromAll(element)) continue;
        if (element.closest(':disabled, [aria-disabled="true"]')) continue;
        const words = [...element.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent.trim())
          .join(' ')
          .trim();
        if (!words) continue;
        const grounds = [];
        let plain = false;
        let seeThrough = 1;
        for (let node = element; node; node = node.parentElement) {
          const style = getComputedStyle(node);
          seeThrough *= Number(style.opacity);
          if (style.backgroundImage !== 'none') break;
          // A badge's pill is a ::before laid behind its words.
          const pill = getComputedStyle(node, '::before');
          const ground = rgba(
            pill.content !== 'none' && pill.zIndex === '-1' && pill.position === 'absolute'
              ? pill.backgroundColor
              : style.backgroundColor,
          );
          if (ground[3] > 0) grounds.push(ground);
          if (ground[3] >= 0.75) {
            plain = true;
            break;
          }
        }
        if (!plain || seeThrough < 0.95) continue;
        const style = getComputedStyle(element);
        const size = parseFloat(style.fontSize);
        const large = size >= 24 || (size >= 18.6 && Number(style.fontWeight) >= 700);
        const ratio = Math.min(
          ...[0, 255].map((v) => {
            const ground = grounds.reduceRight((under, top) => over(top, under), [v, v, v]);
            const a = light(over(rgba(style.color), ground));
            const b = light(ground);
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          }),
        );
        const key = describe(element);
        if (ratio < (large ? 3 : 4.5) && !faint.has(key)) {
          faint.add(key);
          problems.push(`faint text ${ratio.toFixed(2)} to 1: ${key} "${words.slice(0, 30)}"`);
        }
      }
      return problems;
    },
    [SMALL_OK, SMALL_TEXT_OK],
  );

  // Keyboard: Tab through everything; focus must move to a named control each time.
  const tabProblems = [];
  await page.evaluate(() => document.activeElement?.blur());
  const visited = [];
  for (let i = 0; i < 150; i += 1) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const a = document.activeElement;
      if (!a || a === document.body) return null;
      const r = a.getBoundingClientRect();
      const style = getComputedStyle(a);
      // A focus style on the element itself, or a :focus / :focus-visible rule for it that styles
      // a part inside it (the SVG drawings ring the clutch body, the drum, the button disc).
      const focusRule = [...document.styleSheets].some((sheet) =>
        [...sheet.cssRules].some((rule) =>
          (rule.selectorText ?? '').split(',').some((selector) => {
            const head = selector.trim().split(/:focus(-visible)?/)[0];
            return /:focus/.test(selector) && head && a.matches(head);
          }),
        ),
      );
      const cls = typeof a.className === 'string' ? a.className : a.getAttribute('class');
      return {
        key: `${a.tagName}#${a.id}.${cls}@${Math.round(r.x)},${Math.round(r.y)}:${a.getAttribute('aria-label') ?? a.textContent?.trim().slice(0, 20)}`,
        outline: focusRule || style.outlineStyle !== 'none' || style.boxShadow !== 'none',
      };
    });
    if (!info) break;
    if (visited.includes(info.key)) break; // wrapped around
    visited.push(info.key);
    if (!info.outline) tabProblems.push(`no visible focus: ${info.key}`);
  }
  return [...found, ...tabProblems].map((problem) => `${label}: ${problem}`);
}
