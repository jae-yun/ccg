import { describe, it, expect } from 'vitest';
import {
  createTriggerQueue,
  registerTrigger,
  unregisterTrigger,
  getMatchingTriggers,
  fireTriggers,
  getActionTriggers,
} from '../../src/effects/TriggerQueue.js';
import {
  createGameState, addZone, addCard, getPlayer,
} from '../../src/engine/GameState.js';
import { createZone } from '../../src/engine/Zone.js';
import { createCard } from '../../src/engine/Card.js';
import { createPlayer } from '../../src/engine/Player.js';

// ─── Fixtures ──────────────────────────────────────────────────────────────────

function makeState() {
  const players = [
    createPlayer({ index: 0, name: 'Alice', counters: { damage: 0 } }),
    createPlayer({ index: 1, name: 'Bob',   counters: { damage: 0 } }),
  ];
  let state = createGameState({ players });
  state = addZone(state, createZone({ id: 'p0-deck', owner: 0, visibility: 'hidden', ordering: 'ordered' }));
  state = addZone(state, createZone({ id: 'p0-hand', owner: 0, visibility: 'owner',  ordering: 'ordered' }));
  state = addCard(state, createCard({ id: 'c1', definitionId: 'd1', zoneId: 'p0-deck' }));
  return state;
}

// ─── Registration ─────────────────────────────────────────────────────────────

describe('TriggerQueue registration', () => {
  it('registers a trigger', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, {
      id: 't1', triggerType: 'forced', event: 'cardPlayed',
      effects: [{ type: 'drawCard', player: 0, amount: 1 }],
    });
    expect(queue.registrations).toHaveLength(1);
  });

  it('throws on duplicate id', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, { id: 't1', triggerType: 'forced', event: 'e', effects: [] });
    expect(() =>
      registerTrigger(queue, { id: 't1', triggerType: 'when', event: 'e', effects: [] })
    ).toThrow();
  });

  it('unregisters a trigger', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, { id: 't1', triggerType: 'forced', event: 'e', effects: [] });
    queue = unregisterTrigger(queue, 't1');
    expect(queue.registrations).toHaveLength(0);
  });

  it('does not mutate original queue on register', () => {
    const q1 = createTriggerQueue();
    const q2 = registerTrigger(q1, { id: 't1', triggerType: 'forced', event: 'e', effects: [] });
    expect(q1.registrations).toHaveLength(0);
    expect(q2.registrations).toHaveLength(1);
  });
});

// ─── Matching and ordering ────────────────────────────────────────────────────

describe('getMatchingTriggers', () => {
  it('returns only triggers matching the event', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, { id: 't1', triggerType: 'forced', event: 'draw',       effects: [] });
    queue = registerTrigger(queue, { id: 't2', triggerType: 'forced', event: 'cardPlayed', effects: [] });
    const matching = getMatchingTriggers(queue, 'draw');
    expect(matching.map(r => r.id)).toEqual(['t1']);
  });

  it('sorts forced before when before action', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, { id: 'a1', triggerType: 'action', event: 'e', effects: [] });
    queue = registerTrigger(queue, { id: 'w1', triggerType: 'when',   event: 'e', effects: [] });
    queue = registerTrigger(queue, { id: 'f1', triggerType: 'forced', event: 'e', effects: [] });
    const order = getMatchingTriggers(queue, 'e').map(r => r.triggerType);
    expect(order).toEqual(['forced', 'when', 'action']);
  });

  it('sorts by priority descending within same type', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, { id: 'f-lo', triggerType: 'forced', event: 'e', priority: 1, effects: [] });
    queue = registerTrigger(queue, { id: 'f-hi', triggerType: 'forced', event: 'e', priority: 5, effects: [] });
    const order = getMatchingTriggers(queue, 'e').map(r => r.id);
    expect(order).toEqual(['f-hi', 'f-lo']);
  });
});

// ─── fireTriggers ─────────────────────────────────────────────────────────────

describe('fireTriggers', () => {
  it('fires forced triggers and returns new state', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, {
      id: 't1', triggerType: 'forced', event: 'cardPlayed',
      effects: [{ type: 'dealDamage', targetId: 1, amount: 2 }],
    });
    const state = makeState();
    const next = fireTriggers(queue, state, 'cardPlayed');
    expect(getPlayer(next, 1).counters.damage).toBe(2);
  });

  it('fires when triggers', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, {
      id: 'w1', triggerType: 'when', event: 'turnEnd',
      effects: [{ type: 'drawCard', player: 0, amount: 1 }],
    });
    const state = makeState();
    const next = fireTriggers(queue, state, 'turnEnd');
    expect(next.zones['p0-hand'].cardIds).toContain('c1');
  });

  it('does NOT fire action triggers automatically', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, {
      id: 'a1', triggerType: 'action', event: 'cardPlayed',
      effects: [{ type: 'dealDamage', targetId: 1, amount: 5 }],
    });
    const state = makeState();
    const next = fireTriggers(queue, state, 'cardPlayed');
    expect(getPlayer(next, 1).counters.damage).toBe(0); // unchanged
  });

  it('fires multiple triggers in order and threads state', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, {
      id: 'f1', triggerType: 'forced', event: 'e', priority: 2,
      effects: [{ type: 'dealDamage', targetId: 0, amount: 1 }],
    });
    queue = registerTrigger(queue, {
      id: 'f2', triggerType: 'forced', event: 'e', priority: 1,
      effects: [{ type: 'dealDamage', targetId: 0, amount: 3 }],
    });
    const state = makeState();
    const next = fireTriggers(queue, state, 'e');
    expect(getPlayer(next, 0).counters.damage).toBe(4); // 1 + 3
  });
});

// ─── getActionTriggers ────────────────────────────────────────────────────────

describe('getActionTriggers', () => {
  it('returns only action triggers for the event', () => {
    let queue = createTriggerQueue();
    queue = registerTrigger(queue, { id: 'a1', triggerType: 'action', event: 'play',  effects: [] });
    queue = registerTrigger(queue, { id: 'f1', triggerType: 'forced', event: 'play',  effects: [] });
    queue = registerTrigger(queue, { id: 'a2', triggerType: 'action', event: 'other', effects: [] });
    const actions = getActionTriggers(queue, 'play');
    expect(actions.map(r => r.id)).toEqual(['a1']);
  });
});
