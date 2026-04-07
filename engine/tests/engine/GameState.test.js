import { describe, it, expect, beforeEach } from 'vitest';
import {
  createGameState,
  addZone,
  addCard,
  updateCard,
  moveCard,
  updatePlayer,
  setPhase,
  setActivePlayer,
  incrementTurn,
  adjustGlobalCounter,
  getZone,
  getCard,
  getPlayer,
  getCardsInZone,
  toJSON,
  fromJSON,
} from '../../src/engine/GameState.js';
import { createZone } from '../../src/engine/Zone.js';
import { createCard } from '../../src/engine/Card.js';
import { createPlayer } from '../../src/engine/Player.js';

// ─── Fixtures ──────────────────────────────────────────────────────────────────

function makeState() {
  const players = [
    createPlayer({ index: 0, name: 'Alice' }),
    createPlayer({ index: 1, name: 'Bob' }),
  ];
  let state = createGameState({ players, turn: 1, phase: 'setup' });
  state = addZone(state, createZone({ id: 'p0-deck', owner: 0, visibility: 'hidden', ordering: 'ordered' }));
  state = addZone(state, createZone({ id: 'p0-hand', owner: 0, visibility: 'owner',  ordering: 'ordered' }));
  state = addZone(state, createZone({ id: 'p0-discard', owner: 0, visibility: 'open', ordering: 'ordered' }));
  state = addCard(state, createCard({ id: 'card-1', definitionId: 'def-a', zoneId: 'p0-deck' }));
  state = addCard(state, createCard({ id: 'card-2', definitionId: 'def-b', zoneId: 'p0-deck' }));
  return state;
}

// ─── Immutability ──────────────────────────────────────────────────────────────

describe('GameState immutability', () => {
  it('addZone does not mutate original state', () => {
    let state = createGameState({ players: [createPlayer({ index: 0, name: 'A' })] });
    const original = state;
    state = addZone(state, createZone({ id: 'z1', owner: 0 }));
    expect(original.zones).not.toHaveProperty('z1');
    expect(state.zones).toHaveProperty('z1');
  });

  it('addCard does not mutate original zones', () => {
    let state = createGameState({ players: [createPlayer({ index: 0, name: 'A' })] });
    state = addZone(state, createZone({ id: 'deck', owner: 0 }));
    const zoneSnapshot = state.zones['deck'].cardIds.slice();
    const originalState = state;
    state = addCard(state, createCard({ id: 'c1', definitionId: 'd1', zoneId: 'deck' }));

    expect(originalState.zones['deck'].cardIds).toEqual(zoneSnapshot);
    expect(state.zones['deck'].cardIds).toContain('c1');
  });

  it('moveCard does not mutate original state', () => {
    const state = makeState();
    const moved = moveCard(state, 'card-1', 'p0-hand');

    // Original deck still has card-1
    expect(state.zones['p0-deck'].cardIds).toContain('card-1');
    expect(state.cards['card-1'].zoneId).toBe('p0-deck');

    // New state reflects the move
    expect(moved.zones['p0-deck'].cardIds).not.toContain('card-1');
    expect(moved.zones['p0-hand'].cardIds).toContain('card-1');
    expect(moved.cards['card-1'].zoneId).toBe('p0-hand');
  });

  it('updatePlayer does not mutate original state', () => {
    const state = makeState();
    const p = { ...state.players[0], name: 'Changed' };
    const next = updatePlayer(state, p);

    expect(state.players[0].name).toBe('Alice');
    expect(next.players[0].name).toBe('Changed');
  });

  it('setPhase does not mutate original state', () => {
    const state = makeState();
    const next = setPhase(state, 'play');
    expect(state.phase).toBe('setup');
    expect(next.phase).toBe('play');
  });

  it('adjustGlobalCounter does not mutate original state', () => {
    const state = makeState();
    const next = adjustGlobalCounter(state, 'round', 1);
    expect(state.counters.round).toBeUndefined();
    expect(next.counters.round).toBe(1);
  });
});

// ─── Zone operations ───────────────────────────────────────────────────────────

describe('Zone operations', () => {
  it('throws when adding a duplicate zone', () => {
    const state = makeState();
    expect(() => addZone(state, createZone({ id: 'p0-deck', owner: 0 }))).toThrow();
  });

  it('getZone throws on missing zone', () => {
    const state = makeState();
    expect(() => getZone(state, 'nonexistent')).toThrow();
  });
});

// ─── Card operations ───────────────────────────────────────────────────────────

describe('Card operations', () => {
  it('getCardsInZone returns cards in zone order', () => {
    const state = makeState();
    const cards = getCardsInZone(state, 'p0-deck');
    expect(cards.map(c => c.id)).toEqual(['card-1', 'card-2']);
  });

  it('moveCard keeps zone counts consistent', () => {
    const state = makeState();
    const moved = moveCard(state, 'card-1', 'p0-hand');
    expect(moved.zones['p0-deck'].cardIds).toHaveLength(1);
    expect(moved.zones['p0-hand'].cardIds).toHaveLength(1);
  });

  it('moveCard to same zone is a no-op', () => {
    const state = makeState();
    const next = moveCard(state, 'card-1', 'p0-deck');
    expect(next).toBe(state); // same reference — truly no-op
  });

  it('addCard throws on duplicate card id', () => {
    const state = makeState();
    expect(() =>
      addCard(state, createCard({ id: 'card-1', definitionId: 'x', zoneId: 'p0-deck' }))
    ).toThrow();
  });

  it('getCard throws on missing card', () => {
    const state = makeState();
    expect(() => getCard(state, 'ghost')).toThrow();
  });
});

// ─── Turn / phase ──────────────────────────────────────────────────────────────

describe('Turn and phase', () => {
  it('incrementTurn increments by 1', () => {
    const state = makeState();
    expect(incrementTurn(state).turn).toBe(2);
  });

  it('setActivePlayer validates index', () => {
    const state = makeState();
    expect(() => setActivePlayer(state, 99)).toThrow();
  });
});

// ─── Serialization ─────────────────────────────────────────────────────────────

describe('Serialization', () => {
  it('round-trips state through JSON', () => {
    const state = makeState();
    const restored = fromJSON(toJSON(state));
    expect(restored).toEqual(state);
  });

  it('restored state allows further mutations', () => {
    const state = makeState();
    const restored = fromJSON(toJSON(state));
    const moved = moveCard(restored, 'card-1', 'p0-hand');
    expect(moved.cards['card-1'].zoneId).toBe('p0-hand');
  });
});
