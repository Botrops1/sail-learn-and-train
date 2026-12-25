import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import registry from '../content/registry/parts.json';
import { panelEntries } from '../src/model/panelEntries';
import { partInfo } from '../src/model/registry';
import { createRest, createRopeGlow } from '../src/render3d/pointer';
import { onPointing, point, pointingNow, unpoint } from '../src/ui/pointing';

const LANGUAGES = ['en', 'de', 'no', 'ru'];

afterEach(() => point(null));

describe('pointing at a part (PHASE_DESKTOP_SPEC 10)', () => {
  it('every part of the list and every row of the panel has a name and a line, in every language', () => {
    const ids = registry.entries.map(({ id }) => id);
    const rows = panelEntries().flatMap((entry) => [entry.selectId, ...entry.partIds]);
    for (const language of LANGUAGES) {
      for (const id of [...ids, ...rows]) {
        const info = partInfo(id, language);
        expect(info?.name, `${language} ${id}`).toBeTruthy();
        expect(info?.short, `${language} ${id}`).toBeTruthy();
      }
    }
  });

  it('a resting mouse is looked up once, after 150 ms, and not while it moves', () => {
    const rest = createRest(150, 3);
    expect(rest.frame(0)).toBeNull();
    rest.move(100, 100);
    expect(rest.frame(10)).toBeNull();
    rest.move(140, 100);
    expect(rest.frame(170)).toBeNull();
    expect(rest.frame(310)).toBeNull();
    expect(rest.frame(320)).toEqual({ x: 140, y: 100 });
    expect(rest.frame(900)).toBeNull();
  });

  it('a trembling hand does not leave the part, a real move does', () => {
    const rest = createRest(150, 3);
    rest.move(100, 100);
    rest.frame(0);
    rest.frame(150);
    expect(rest.move(102, 101)).toBe(false);
    expect(rest.move(110, 100)).toBe(true);
    // Not twice for one leaving.
    expect(rest.move(130, 100)).toBe(false);
  });

  it('nothing is looked up after a button went down, until the mouse moves again', () => {
    const rest = createRest(150, 3);
    rest.move(100, 100);
    rest.frame(0);
    rest.stop();
    expect(rest.frame(500)).toBeNull();
    rest.move(100, 100);
    rest.frame(600);
    expect(rest.frame(760)).toEqual({ x: 100, y: 100 });
  });

  it('a rope that is laid anew while it shines takes the glow with it', () => {
    const rope = new THREE.Mesh(new THREE.BufferGeometry());
    rope.userData.partId = 'rope_mainsheet';
    const yacht = new THREE.Group().add(rope);
    const glow = createRopeGlow();
    glow.show([yacht], ['rope_mainsheet']);
    expect(rope.children.length).toBeGreaterThan(0);
    rope.geometry = new THREE.BufferGeometry();
    glow.update(20);
    for (const shine of rope.children) expect((shine as THREE.Mesh).geometry).toBe(rope.geometry);
    glow.show([yacht], []);
    expect(rope.children).toHaveLength(0);
  });

  it('one thing is pointed at; leaving a row does not take away what the view points at', () => {
    const heard = vi.fn();
    onPointing(heard);
    const mast = { partId: 'part_mast', from: 'view', x: 0, y: 0 } as const;
    point(mast);
    unpoint('row', 'focus');
    expect(pointingNow()).toBe(mast);
    unpoint('view');
    expect(pointingNow()).toBeNull();
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
