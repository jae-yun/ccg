/**
 * Full turn-cycle integration test for the demo game.
 *
 * Scenario:
 *   - Two players, 10-card decks
 *   - Each turn: draw 1, play 1 → opponent takes 1 damage
 *   - After 10 turns (one player plays 10 cards), opponent reaches 10 damage → game over
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { clearRegistry } from '../../src/loader/CardLoader.js';
import {
  setup,
  drawStep,
  playCard,
  endTurn,
  winCondition,
  loseCondition,
} from '../../src/games/demo/index.js';
import { getCardsInZone, getPlayer } from '../../src/engine/GameState.js';

beforeEach(() => clearRegistry());

describe('Demo game setup', () => {
  it('creates two players with 10-card decks', () => {
    const { state } = setup([{ name: 'Alice' }, { name: 'Bob' }]);
    expect(state.players).toHaveLength(2);
    expect(state.zones['p0-deck'].cardIds).toHaveLength(10);
    expect(state.zones['p1-deck'].cardIds).toHaveLength(10);
  });

  it('all zones exist', () => {
    const { state } = setup([{ name: 'A' }, { name: 'B' }]);
    for (const id of ['p0-deck','p0-hand','p0-discard','p1-deck','p1-hand','p1-discard','shared-table']) {
      expect(state.zones[id]).toBeDefined();
    }
  });

  it('players start with 0 damage', () => {
    const { state } = setup([{ name: 'A' }, { name: 'B' }]);
    expect(getPlayer(state, 0).counters.damage).toBe(0);
    expect(getPlayer(state, 1).counters.damage).toBe(0);
  });

  it('throws with wrong player count', () => {
    expect(() => setup([{ name: 'Solo' }])).toThrow();
  });
});

describe('Demo game win condition', () => {
  it('no winner at start', () => {
    const { state } = setup([{ name: 'A' }, { name: 'B' }]);
    expect(winCondition(state)).toBeNull();
    expect(loseCondition(state)).toBeNull();
  });
});

describe('Demo turn cycle', () => {
  it('draw step moves top card to hand', () => {
    let { state, queue } = setup([{ name: 'Alice' }, { name: 'Bob' }]);
    const topCard = state.zones['p0-deck'].cardIds[0];
    ({ state, queue } = drawStep(state, queue));
    expect(state.zones['p0-hand'].cardIds).toContain(topCard);
    expect(state.zones['p0-deck'].cardIds).toHaveLength(9);
  });

  it('play card moves card to table and deals damage', () => {
    let { state, queue } = setup([{ name: 'Alice' }, { name: 'Bob' }]);
    ({ state, queue } = drawStep(state, queue));

    const cardId = state.zones['p0-hand'].cardIds[0];
    ({ state, queue } = playCard(state, queue, cardId));

    expect(state.zones['shared-table'].cardIds).toContain(cardId);
    expect(state.zones['p0-hand'].cardIds).not.toContain(cardId);
    expect(getPlayer(state, 1).counters.damage).toBe(1); // opponent took 1 damage
  });

  it('endTurn switches active player', () => {
    let { state, queue } = setup([{ name: 'Alice' }, { name: 'Bob' }]);
    expect(state.activePlayer).toBe(0);
    ({ state, queue } = endTurn(state, queue));
    expect(state.activePlayer).toBe(1);
    ({ state, queue } = endTurn(state, queue));
    expect(state.activePlayer).toBe(0);
  });

  it('a full turn does not mutate the pre-turn state', () => {
    let { state, queue } = setup([{ name: 'Alice' }, { name: 'Bob' }]);
    const frozen = state; // snapshot reference

    let s = state;
    ({ state: s, queue } = drawStep(s, queue));
    const cardId = s.zones['p0-hand'].cardIds[0];
    ({ state: s, queue } = playCard(s, queue, cardId));
    ({ state: s, queue } = endTurn(s, queue));

    // Original state unchanged
    expect(frozen.zones['p0-deck'].cardIds).toHaveLength(10);
    expect(getPlayer(frozen, 1).counters.damage).toBe(0);
    expect(frozen.activePlayer).toBe(0);
  });

  it('player 0 wins after dealing 10 damage to player 1', () => {
    let { state, queue } = setup([{ name: 'Alice' }, { name: 'Bob' }]);

    // Play all 10 cards from player 0, each deals 1 damage to player 1
    for (let i = 0; i < 10; i++) {
      ({ state, queue } = drawStep(state, queue));
      const cardId = state.zones['p0-hand'].cardIds[0];
      ({ state, queue } = playCard(state, queue, cardId));
    }

    expect(getPlayer(state, 1).counters.damage).toBe(10);
    expect(winCondition(state)).toBe(0);   // player 0 wins
    expect(loseCondition(state)).toMatch(/player 1/i);
  });

  it('game is not over before 10 damage', () => {
    let { state, queue } = setup([{ name: 'Alice' }, { name: 'Bob' }]);

    for (let i = 0; i < 9; i++) {
      ({ state, queue } = drawStep(state, queue));
      const cardId = state.zones['p0-hand'].cardIds[0];
      ({ state, queue } = playCard(state, queue, cardId));
    }

    expect(getPlayer(state, 1).counters.damage).toBe(9);
    expect(winCondition(state)).toBeNull();
    expect(loseCondition(state)).toBeNull();
  });
});
