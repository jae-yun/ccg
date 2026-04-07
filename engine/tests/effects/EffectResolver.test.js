import { describe, it, expect } from 'vitest';
import { resolveEffect, resolveEffects, registerEffect } from '../../src/effects/EffectResolver.js';
import {
  createGameState, addZone, addCard, getCard, getPlayer,
} from '../../src/engine/GameState.js';
import { createZone } from '../../src/engine/Zone.js';
import { createCard } from '../../src/engine/Card.js';
import { createPlayer } from '../../src/engine/Player.js';

// ─── Fixtures ──────────────────────────────────────────────────────────────────

function makeState() {
  const players = [
    createPlayer({ index: 0, name: 'Alice', counters: { damage: 0, resources: 0 } }),
    createPlayer({ index: 1, name: 'Bob',   counters: { damage: 0, resources: 0 } }),
  ];
  let state = createGameState({ players });
  state = addZone(state, createZone({ id: 'p0-deck',    owner: 0, visibility: 'hidden',  ordering: 'ordered' }));
  state = addZone(state, createZone({ id: 'p0-hand',    owner: 0, visibility: 'owner',   ordering: 'ordered' }));
  state = addZone(state, createZone({ id: 'p0-discard', owner: 0, visibility: 'open',    ordering: 'ordered' }));
  state = addZone(state, createZone({ id: 'p1-deck',    owner: 1, visibility: 'hidden',  ordering: 'ordered' }));
  state = addZone(state, createZone({ id: 'p1-hand',    owner: 1, visibility: 'owner',   ordering: 'ordered' }));
  state = addZone(state, createZone({ id: 'shared-table', owner: 'shared', visibility: 'open', ordering: 'unordered' }));

  state = addCard(state, createCard({ id: 'c1', definitionId: 'd1', zoneId: 'p0-deck' }));
  state = addCard(state, createCard({ id: 'c2', definitionId: 'd2', zoneId: 'p0-deck' }));
  state = addCard(state, createCard({ id: 'c3', definitionId: 'd3', zoneId: 'p0-hand' }));
  // attachment target card
  state = addCard(state, createCard({ id: 'target', definitionId: 'd4', zoneId: 'shared-table' }));
  // attaching card
  state = addCard(state, createCard({ id: 'attach', definitionId: 'd5', zoneId: 'p0-hand' }));
  return state;
}

// ─── drawCard ─────────────────────────────────────────────────────────────────

describe('drawCard', () => {
  it('moves top card from deck to hand', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'drawCard', player: 0, amount: 1 });
    expect(next.cards['c1'].zoneId).toBe('p0-hand');
    expect(next.zones['p0-deck'].cardIds).not.toContain('c1');
    expect(next.zones['p0-hand'].cardIds).toContain('c1');
  });

  it('draws N cards in order', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'drawCard', player: 0, amount: 2 });
    expect(next.zones['p0-deck'].cardIds).toHaveLength(0);
    expect(next.zones['p0-hand'].cardIds).toContain('c1');
    expect(next.zones['p0-hand'].cardIds).toContain('c2');
  });

  it('stops drawing on empty deck without throwing', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'drawCard', player: 0, amount: 99 });
    expect(next.zones['p0-deck'].cardIds).toHaveLength(0);
  });
});

// ─── moveCard ─────────────────────────────────────────────────────────────────

describe('moveCard', () => {
  it('moves a card to the specified zone', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'moveCard', cardId: 'c3', toZone: 'shared-table' });
    expect(next.cards['c3'].zoneId).toBe('shared-table');
    expect(next.zones['shared-table'].cardIds).toContain('c3');
    expect(next.zones['p0-hand'].cardIds).not.toContain('c3');
  });
});

// ─── dealDamage ───────────────────────────────────────────────────────────────

describe('dealDamage', () => {
  it('adds damage counter to a player', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'dealDamage', targetId: 1, amount: 3 });
    expect(getPlayer(next, 1).counters.damage).toBe(3);
  });

  it('adds damage counter to a card', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'dealDamage', targetId: 'c3', amount: 2 });
    expect(getCard(next, 'c3').counters.damage).toBe(2);
  });

  it('stacks damage on repeated calls', () => {
    let state = makeState();
    state = resolveEffect(state, { type: 'dealDamage', targetId: 0, amount: 4 });
    state = resolveEffect(state, { type: 'dealDamage', targetId: 0, amount: 3 });
    expect(getPlayer(state, 0).counters.damage).toBe(7);
  });
});

// ─── heal ─────────────────────────────────────────────────────────────────────

describe('heal', () => {
  it('reduces damage on a player (not below 0)', () => {
    let state = makeState();
    state = resolveEffect(state, { type: 'dealDamage', targetId: 0, amount: 5 });
    state = resolveEffect(state, { type: 'heal',       targetId: 0, amount: 3 });
    expect(getPlayer(state, 0).counters.damage).toBe(2);
  });

  it('clamps healing at 0, not negative', () => {
    let state = makeState();
    state = resolveEffect(state, { type: 'dealDamage', targetId: 0, amount: 2 });
    state = resolveEffect(state, { type: 'heal',       targetId: 0, amount: 10 });
    expect(getPlayer(state, 0).counters.damage).toBe(0);
  });

  it('heals a card', () => {
    let state = makeState();
    state = resolveEffect(state, { type: 'dealDamage', targetId: 'c3', amount: 4 });
    state = resolveEffect(state, { type: 'heal',       targetId: 'c3', amount: 2 });
    expect(getCard(state, 'c3').counters.damage).toBe(2);
  });
});

// ─── addCounter / removeCounter ───────────────────────────────────────────────

describe('addCounter / removeCounter', () => {
  it('adds a named counter on a card', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'addCounter', cardId: 'c3', counter: 'progress', amount: 2 });
    expect(getCard(next, 'c3').counters.progress).toBe(2);
  });

  it('removes a counter (min 0)', () => {
    let state = makeState();
    state = resolveEffect(state, { type: 'addCounter',    cardId: 'c3', counter: 'progress', amount: 3 });
    state = resolveEffect(state, { type: 'removeCounter', cardId: 'c3', counter: 'progress', amount: 1 });
    expect(getCard(state, 'c3').counters.progress).toBe(2);
  });

  it('removeCounter clamps at 0', () => {
    let state = makeState();
    state = resolveEffect(state, { type: 'addCounter',    cardId: 'c3', counter: 'p', amount: 1 });
    state = resolveEffect(state, { type: 'removeCounter', cardId: 'c3', counter: 'p', amount: 99 });
    expect(getCard(state, 'c3').counters.p).toBe(0);
  });
});

// ─── addResource ──────────────────────────────────────────────────────────────

describe('addResource', () => {
  it('adds to player resources counter', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'addResource', player: 0, amount: 3 });
    expect(getPlayer(next, 0).counters.resources).toBe(3);
  });
});

// ─── exhaust / ready ──────────────────────────────────────────────────────────

describe('exhaust / ready', () => {
  it('exhausts a card', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'exhaust', cardId: 'c3' });
    expect(getCard(next, 'c3').exhausted).toBe(true);
  });

  it('readies an exhausted card', () => {
    let state = makeState();
    state = resolveEffect(state, { type: 'exhaust', cardId: 'c3' });
    state = resolveEffect(state, { type: 'ready',   cardId: 'c3' });
    expect(getCard(state, 'c3').exhausted).toBe(false);
  });

  it('exhausting an already-exhausted card is a no-op (same reference)', () => {
    let state = makeState();
    state = resolveEffect(state, { type: 'exhaust', cardId: 'c3' });
    const next = resolveEffect(state, { type: 'exhaust', cardId: 'c3' });
    expect(next).toBe(state);
  });
});

// ─── attachCard ───────────────────────────────────────────────────────────────

describe('attachCard', () => {
  it('records attachment on target card', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'attachCard', cardId: 'attach', targetId: 'target' });
    expect(getCard(next, 'target').attachments).toContain('attach');
  });

  it('moves attaching card to target zone', () => {
    const state = makeState();
    const next = resolveEffect(state, { type: 'attachCard', cardId: 'attach', targetId: 'target' });
    expect(getCard(next, 'attach').zoneId).toBe('shared-table');
  });
});

// ─── resolveEffects (sequence) ────────────────────────────────────────────────

describe('resolveEffects', () => {
  it('threads state through multiple effects', () => {
    const state = makeState();
    const next = resolveEffects(state, [
      { type: 'drawCard',   player: 0, amount: 1 },
      { type: 'addResource', player: 0, amount: 2 },
      { type: 'dealDamage', targetId: 1, amount: 1 },
    ]);
    expect(next.zones['p0-hand'].cardIds).toContain('c1');
    expect(getPlayer(next, 0).counters.resources).toBe(2);
    expect(getPlayer(next, 1).counters.damage).toBe(1);
  });

  it('throws on unknown effect type', () => {
    const state = makeState();
    expect(() => resolveEffect(state, { type: 'teleport' })).toThrow(/unknown effect/i);
  });
});
