import type { AppState, Store } from '../app/store';
import type { TrimZones } from '../app/trimZones';
import { boat } from '../model/boat';
import { entryFor } from '../model/panelEntries';
import {
  isKeyOpen,
  isOpen,
  shownTailSpecs,
  stationWinch,
  tailSpec,
  type RealisticAction,
  type TailSpec,
} from '../model/realistic';
import type { Side } from './consoleLines';
import { el } from './dom';
import { createHelpPopup } from './helpPopup';
import { part, t } from './i18n';
import { statusLines, tailName, walkText } from './realisticPanel';
import { ropeCss } from './ropeColours';
import { clutchAriaLabel, leadAriaLabel } from './stationDrawing';
import { cardLine, cardLines, shortLineName, stationSay } from './stationSay';
import { setText, stepButton } from './stepper';
import { createZoneMark, zoneText } from './zoneMark';

/** A drag on a clutch switch opens or closes it from this far (CSS px), like on the big drawing. */
const DRAG_PX = 14;

/** The drum seen from above, in the units of its 84 x 94 drawing. */
const DRUM = { cx: 40, cy: 50, radius: 19, jaw: 8, ringFrom: 20.5, ringStep: 3.9 } as const;

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag: string, attrs: Record<string, string | number>, children: SVGElement[] = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

function attr(node: Element, name: string, value: string): void {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

/** What a line's value counts: how far a furled sail is out, or how far a line is eased. */
function valueText(state: AppState, spec: TailSpec): string {
  if (!spec.controlId) return '';
  const furl = spec.controlId === 'ctl_main_furl' || spec.controlId === 'ctl_jib_furl';
  const n = Math.round(state.controls[spec.controlId]);
  return t(furl ? 'lines.out' : 'lines.eased', { n });
}

interface LineRow {
  spec: TailSpec;
  element: HTMLElement;
  refresh(state: AppState, selected: string | null): void;
}

export interface StationCard {
  element: HTMLElement;
  /** Rebuilds the rows: called when the captain arrives at a side. */
  setSide(side: Side): void;
  /** Chooses a line (the key of its tail). */
  select(key: string): void;
  selected(): string | null;
}

/**
 * The card of the side the captain stands at with Realistic ropes on the console
 * (PHASE_CONSOLE_SPEC 16.2): a row with a clutch switch for every line, and the winch with its
 * controls and one line of text beside them. There is one card; `consoleLines.ts` moves it.
 */
export function createStationCard(
  store: Store,
  openEntry: (id: string) => void,
  zones: TrimZones | null = null,
): StationCard {
  const dispatch = (action: RealisticAction) => store.dispatch({ type: 'realistic', action });
  let side: Side = 'port';
  let selected: string | null = null;
  const winchId = () => stationWinch(side) ?? '';
  const winchNow = () => store.getState().realistic.winches[winchId()];
  const line = () => cardLine(store.getState(), side, selected);

  const select = (key: string) => {
    const spec = tailSpec(key);
    if (!spec) return;
    selected = key;
    store.dispatch({ type: 'select', partId: spec.ropeId });
    refresh(store.getState());
  };

  // ---- the lines -------------------------------------------------------------------------------
  const list = el('div', { class: 'card-lines', role: 'group' });
  let rows: LineRow[] = [];
  let rowKeys = '';
  let shownKey: string | null = null;

  const createSwitch = (spec: TailSpec): HTMLElement => {
    const button = el('button', {
      type: 'button',
      class: 'card-switch',
      'data-key': spec.key,
      'data-rope-id': spec.ropeId,
      'data-target': `clutch:${spec.station}:${spec.key}`,
    });
    button.append(
      el('span', { class: 'card-slot', 'aria-hidden': 'true' }, [
        el('span', { class: 'card-lever' }),
      ]),
    );
    const work = (open: boolean) => {
      select(spec.key);
      dispatch({ type: 'clutch', key: spec.key, open });
    };
    let startY: number | null = null;
    // The click that ends a drag must not work the clutch a second time.
    let dragged = false;
    button.addEventListener('pointerdown', (event) => {
      dragged = false;
      if (event.button > 0) return;
      startY = event.clientY;
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointerup', (event) => {
      if (startY === null) return;
      const dy = event.clientY - startY;
      startY = null;
      if (Math.abs(dy) < DRAG_PX) return;
      dragged = true;
      work(dy < 0);
    });
    button.addEventListener('pointercancel', () => {
      startY = null;
    });
    button.addEventListener('click', () => {
      if (!dragged) work(!isKeyOpen(store.getState().realistic, spec.key));
      dragged = false;
    });
    button.addEventListener('keydown', (event) => {
      dragged = false;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      work(event.key === 'ArrowUp');
    });
    return button;
  };

  const createRow = (spec: TailSpec): LineRow => {
    const tick = el('span', { class: 'rope-tick', 'aria-hidden': 'true' });
    tick.style.background = ropeCss(spec.ropeId) ?? 'var(--console-muted)';
    const value = el('span', { class: 'card-line-value' });
    const name = el(
      'button',
      { type: 'button', class: 'card-line-name', 'data-testid': `station-line-${spec.key}` },
      [
        tick,
        el('span', { class: 'card-line-text' }, [
          el('span', { class: 'card-line-label' }, [shortLineName(spec.key)]),
          ' ',
          value,
        ]),
      ],
    );
    name.addEventListener('click', () => select(spec.key));
    // The green zone of a sheet (M138): there is no bar here, so a thin one shows with the zone.
    const zone = createZoneMark(zones, spec.controlId);
    const zoneWords = el('span', { class: 'visually-hidden' });
    const element = el('div', { class: 'card-line', 'data-rope-line': spec.ropeId }, [name]);
    if (spec.controlId === 'ctl_mainsheet' || spec.controlId === 'ctl_jib_sheet') {
      const mark = el('span', { class: 'card-line-zone', 'aria-hidden': 'true' }, [
        zone.element,
        el('span', { class: 'card-line-at' }),
      ]);
      name.append(mark, zoneWords);
    }
    const lever = spec.clutch ? createSwitch(spec) : null;
    if (lever) element.append(lever);
    else {
      // A line led straight to the winch: an exercise step points at the row itself.
      name.dataset.key = spec.key;
      name.dataset.ropeId = spec.ropeId;
      name.dataset.target = `winch:${spec.station}:${spec.winchId}:${spec.key}`;
      name.title = leadAriaLabel(spec);
      element.append(el('span', { class: 'card-no-clutch' }, [t('lines.noClutch')]));
    }
    return {
      spec,
      element,
      refresh(state, now) {
        const open = isOpen(state.realistic, spec);
        element.classList.toggle('is-selected', now === spec.key);
        attr(name, 'aria-pressed', String(now === spec.key));
        const text = valueText(state, spec);
        setText(value, spec.clutch && open ? `${text} · ${t('lines.open')}` : text);
        value.classList.toggle(
          'is-running',
          state.realistic.reports[spec.key]?.motion === 'running',
        );
        const setting = spec.controlId ? state.controls[spec.controlId] : 0;
        element.style.setProperty('--at', (setting / 100).toFixed(3));
        const green = zone.refresh(element, setting);
        element.classList.toggle('has-zone', green !== null);
        setText(zoneWords, green ? zoneText(green) : '');
        if (!lever) return;
        lever.classList.toggle('is-open', open);
        attr(lever, 'aria-label', clutchAriaLabel(spec, open));
      },
    };
  };

  /** Only the list scrolls (`scrollIntoView` would also move what stands around the card). */
  const bringIntoView = (row: HTMLElement) => {
    const top = row.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top + row.offsetHeight - list.clientHeight;
    }
  };

  // ---- the winch -------------------------------------------------------------------------------
  const caption = el('span', { class: 'card-winch-caption' });
  const onName = el('span', { class: 'card-winch-line' });
  const winchButton = el('button', {
    type: 'button',
    class: 'card-button card-put',
    'data-testid': 'act-winch',
  });
  winchButton.addEventListener('click', () => {
    if (winchNow()?.tail) dispatch({ type: 'offWinch', winch: winchId() });
    else if (selected) dispatch({ type: 'onWinch', key: selected });
  });
  const help = createHelpPopup(t('real.help.label'), (close) => helpText(close), 'console-help');

  const rings = svg('g', { fill: 'none', 'stroke-width': 3 });
  const inRope = svg('path', { d: 'M 6 4 L 20 44', class: 'card-rope' });
  const handRope = svg('path', { d: 'M 57 66 L 72 86', class: 'card-rope' });
  const jaw = svg('circle', { cx: DRUM.cx, cy: DRUM.cy, r: DRUM.jaw, class: 'card-jaw' });
  const drum = svg(
    'svg',
    { viewBox: '0 0 84 94', width: 84, height: 94, class: 'card-drum', 'aria-hidden': 'true' },
    [
      inRope,
      svg('circle', { cx: DRUM.cx, cy: DRUM.cy, r: DRUM.radius, class: 'card-drum-body' }),
      rings,
      jaw,
      handRope,
    ],
  );
  const drumBox = el('div', { class: 'card-drum-box' });
  drumBox.append(drum);
  const turnButton = (glyph: string, label: string, testid: string, delta: 1 | -1) => {
    const button = el(
      'button',
      {
        type: 'button',
        class: 'card-button card-turn',
        'data-testid': testid,
        'aria-label': label,
      },
      [glyph],
    );
    button.addEventListener('click', () => dispatch({ type: 'turn', winch: winchId(), delta }));
    return button;
  };
  const turns = el('span', { class: 'card-turns' });
  const jawWord = el('span', { class: 'card-jaw-word' });
  const jawButton = el(
    'button',
    { type: 'button', class: 'card-button card-jaw-switch', 'data-testid': 'act-jaw' },
    [el('span', {}, [t('real.card.jaw')]), ' ', jawWord],
  );
  jawButton.addEventListener('click', () =>
    dispatch({ type: 'selfTailer', winch: winchId(), into: !winchNow()?.selfTailer }),
  );

  // The hold buttons. `press` is what is being held, so that a card that changes under the finger
  // (the captain walks away, the line comes off the winch) can let go of it.
  const holdText = () => el('span', { class: 'card-hold-word' }, [t('real.card.hold')]);
  const easeLabel = el('span', {});
  const ease = stepButton('', t('real.action.easeAria'), () => {
    const key = line();
    if (key) dispatch({ type: 'ease', key, metres: boat.realisticMode.hand.easeStepM });
  });
  ease.className = 'card-button card-hold';
  ease.dataset.testid = 'act-ease';
  ease.replaceChildren(easeLabel, holdText());

  let press: { button: HTMLElement; up: () => void } | null = null;
  const letGo = () => {
    const held = press;
    press = null;
    held?.up();
  };
  const holdButton = (label: string, testid: string, down: () => () => void) => {
    const button = el(
      'button',
      {
        type: 'button',
        class: 'card-button card-hold',
        'data-testid': testid,
        'aria-label': `${label} (${t('real.card.hold')})`,
      },
      [el('span', {}, [label]), holdText()],
    );
    const start = () => {
      letGo();
      press = { button, up: down() };
    };
    button.addEventListener('pointerdown', (event) => {
      if (event.button > 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      start();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'] as const) {
      button.addEventListener(type, letGo);
    }
    button.addEventListener('keydown', (event) => {
      if ((event.key !== ' ' && event.key !== 'Enter') || event.repeat) return;
      event.preventDefault();
      start();
    });
    button.addEventListener('keyup', (event) => {
      if (event.key === ' ' || event.key === 'Enter') letGo();
    });
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    return button;
  };
  const motor = holdButton(t('real.card.winchIn'), 'act-button', () => {
    // Let go of the winch that was pressed, even if the captain has walked away since.
    const winch = winchId();
    dispatch({ type: 'button', winch, held: true });
    return () => {
      if (store.getState().realistic.winches[winch]?.button) {
        dispatch({ type: 'button', winch, held: false });
      }
    };
  });
  const pull = holdButton(t('real.card.pullHand'), 'act-pull', () => {
    const key = line();
    if (key) dispatch({ type: 'pull', key });
    return () => {
      if (store.getState().realistic.pull) dispatch({ type: 'pull', key: null });
    };
  });
  const layDown = el(
    'button',
    { type: 'button', class: 'card-button card-lay-down', 'data-testid': 'act-handle-leave' },
    [t('real.handle.leave')],
  );
  layDown.addEventListener('click', () => dispatch({ type: 'handle', to: 'stow' }));

  const say = el('p', {
    class: 'card-say',
    'data-testid': 'station-say',
    'aria-live': 'polite',
  });
  const winch = el('div', { class: 'card-winch', 'data-testid': 'station-winch' }, [
    el('div', { class: 'card-head' }, [
      el('div', { class: 'card-winch-names' }, [caption, onName]),
      winchButton,
      help.button,
    ]),
    el('div', { class: 'card-drum-row' }, [
      drumBox,
      el('div', { class: 'card-drum-controls' }, [
        el('div', { class: 'card-turn-row' }, [
          turnButton('−', t('real.action.removeTurn'), 'act-remove-turn', -1),
          turns,
          turnButton('+', t('real.action.addTurn'), 'act-add-turn', 1),
        ]),
        jawButton,
      ]),
    ]),
    el('div', { class: 'card-holds' }, [ease, motor, pull, layDown]),
    say,
  ]);

  // The walk's text stays out of the part that is hidden: the browser checks wait for it.
  const walkStatus = el('p', {
    class: 'visually-hidden',
    hidden: '',
    'data-testid': 'walk-status',
  });
  const body = el('div', { class: 'station-card' }, [list, winch]);
  const element = el('div', { class: 'station-card-root' }, [body, walkStatus]);

  /** The "?" popup: the line now, what it is for, and how to work a line. */
  function helpText(close: () => void): HTMLElement[] {
    const state = store.getState();
    const key = line();
    const spec = key ? tailSpec(key) : undefined;
    const nodes: HTMLElement[] = [];
    if (spec) {
      const { lines, alert } = statusLines(state, spec);
      const learn = el(
        'button',
        { type: 'button', class: 'action-button learn-more', 'data-testid': 'real-learn' },
        [t('ropes.strip.learn')],
      );
      learn.addEventListener('click', () => {
        close();
        openEntry(spec.ropeId);
      });
      nodes.push(
        el('h3', {}, [t('real.now')]),
        ...[...(alert ? [alert] : []), ...lines].map((text) => el('p', {}, [text])),
        el('h3', {}, [tailName(spec)]),
        el('p', {}, [part(spec.ropeId)?.short ?? '']),
        learn,
      );
    }
    const steps = ['real.how.1', 'real.how.2', 'real.how.3', 'real.how.4', 'real.how.5'] as const;
    // The winch handle is a backup on a boat with electric winches, and not on the console.
    const electric = boat.realisticMode.electricWinch.fitted;
    nodes.push(
      el('h3', {}, [t('real.how.title')]),
      ...steps.map((step) => el('p', {}, [t(step)])),
      ...(electric ? [] : [el('p', {}, [t('real.how.6')])]),
    );
    return nodes;
  }

  // ---- state ----------------------------------------------------------------------------------
  const buildRows = (state: AppState) => {
    const specs = cardLines(side, state.gennaker.stage);
    const keys = `${side}:${specs.map((spec) => spec.key).join(',')}`;
    if (keys === rowKeys) return;
    rowKeys = keys;
    shownKey = null;
    rows = specs.map(createRow);
    list.replaceChildren(...rows.map((row) => row.element));
    const name = t(side === 'port' ? 'lines.port' : 'lines.starboard');
    attr(list, 'aria-label', name);
    attr(list, 'data-testid', `station-drawing-${side}`);
    attr(winch, 'data-part-id', winchId());
    // The winch answers every rope of its station (`winch:<station>:<winch>:<key>`, 11.3).
    attr(
      winch,
      'data-target',
      shownTailSpecs(state.gennaker.stage)
        .filter((spec) => spec.station === side)
        .map((spec) => `winch:${side}:${winchId()}:${spec.key}`)
        .join(' '),
    );
    setText(caption, t(side === 'port' ? 'real.winch.port' : 'real.winch.starboard'));
  };

  /** Keeps the chosen line in step with the store's selection (a rope tapped in 3D). */
  const followSelection = (state: AppState, previous?: AppState) => {
    const station = state.realistic.station;
    const spec = selected ? tailSpec(selected) : undefined;
    if (state.selection === previous?.selection && spec?.station === station) return;
    const entry = entryFor(state.selection);
    const matches = (candidate: TailSpec) =>
      candidate.ropeId === state.selection ||
      (entry !== undefined && entry.partIds.includes(candidate.ropeId));
    if (spec && matches(spec) && spec.station === station) return;
    selected =
      shownTailSpecs(state.gennaker.stage).find(
        (candidate) => candidate.station === station && matches(candidate),
      )?.key ?? null;
  };

  const refreshWinch = (state: AppState) => {
    const real = state.realistic;
    const now = real.winches[winchId()];
    const tail = now?.tail ?? null;
    const count = now?.turns ?? 0;
    const key = cardLine(state, side, selected);
    const spec = key ? tailSpec(key) : undefined;
    const onWinch = key !== null && tail === key;
    const colour = (tail && ropeCss(tailSpec(tail)?.ropeId ?? '')) || 'none';

    setText(onName, tail ? shortLineName(tail) : t('real.card.empty'));
    setText(winchButton, t(tail ? 'real.card.takeOff' : 'real.card.putOn'));
    winchButton.classList.toggle('is-put-on', tail === null);

    while (rings.childElementCount < Math.abs(count)) {
      const r = DRUM.ringFrom + rings.childElementCount * DRUM.ringStep;
      rings.append(svg('circle', { cx: DRUM.cx, cy: DRUM.cy, r }));
    }
    while (rings.childElementCount > Math.abs(count)) rings.lastElementChild?.remove();
    attr(rings, 'stroke', colour);
    attr(rings, 'stroke-dasharray', count < 0 ? '5 4' : 'none');
    const grips = now?.selfTailer === true;
    attr(inRope, 'stroke', colour);
    attr(handRope, 'stroke', grips ? 'none' : colour);
    jaw.style.fill = tail && grips ? colour : '';
    setText(
      turns,
      count < 0
        ? t('real.card.wrong', { n: -count })
        : count === 1
          ? t('real.card.turn')
          : t('real.card.turns', { n: count }),
    );
    turns.classList.toggle('is-wrong', count < 0);
    setText(jawWord, t(grips ? 'real.card.grips' : 'real.card.free'));
    attr(jawButton, 'aria-pressed', String(grips));
    winch.classList.toggle('is-empty', tail === null);

    // The two hold buttons: with the winch, or by hand while the line is not on it.
    const carried = real.handle.place === 'carried';
    ease.hidden = carried;
    motor.hidden = carried || !onWinch;
    pull.hidden = carried || onWinch;
    layDown.hidden = !carried;
    const easeText = t(onWinch ? 'real.card.ease' : 'real.card.easeHand');
    setText(easeLabel, easeText);
    attr(ease, 'aria-label', `${easeText} (${t('real.card.hold')})`);
    const none = key === null;
    winchButton.disabled = none;
    ease.disabled = none;
    pull.disabled = none;
    // Quiet: it would do nothing now. It can still be pressed; the text line says why (16.2).
    const running = rows.some((row) => real.reports[row.spec.key]?.motion === 'running');
    const easeWorks = spec !== undefined && isOpen(real, spec) && !(onWinch && grips);
    ease.classList.toggle('is-quiet', none || running || !spec?.controlId || !easeWorks);
    motor.classList.toggle('is-quiet', running || count < 1);
    pull.classList.toggle('is-quiet', none || running || !spec?.controlId);
    motor.classList.toggle('is-pressed', now?.button === true);
    pull.classList.toggle('is-pressed', real.pull !== null && real.pull === key);

    const text = stationSay(state, side, selected);
    setText(say, t(text.key, text.params));
    attr(say, 'data-tone', text.tone);
    if (press?.button.hidden) queueMicrotask(letGo);
  };

  const refresh = (state: AppState, previous?: AppState) => {
    followSelection(state, previous);
    const walk = state.realistic.walk;
    walkStatus.hidden = walk === null;
    if (walk) setText(walkStatus, walkText(walk));
    buildRows(state);
    for (const row of rows) row.refresh(state, selected);
    refreshWinch(state);
    if (selected !== shownKey && list.clientHeight > 0) {
      shownKey = selected;
      const row = rows.find((candidate) => candidate.spec.key === selected);
      if (row) bringIntoView(row.element);
    }
  };
  store.subscribe(refresh);
  refresh(store.getState());

  return {
    element,
    setSide(next) {
      if (next === side) return;
      side = next;
      refresh(store.getState());
    },
    select,
    selected: () => selected,
  };
}
