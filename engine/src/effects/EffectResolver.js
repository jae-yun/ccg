/**
 * @module EffectResolver
 *
 * Dispatches effect descriptors to pure handler functions, each of which
 * accepts a GameState and returns a new GameState.
 *
 * Effect descriptors are plain serializable objects:
 *   { type: 'drawCard', player: 0, amount: 1 }
 *
 * No closures are stored. Every handler is a pure function registered in the
 * HANDLERS map. Custom effects can be added with `registerEffect`.
 */

import {
  getCard,
  getZone,
  getPlayer,
  getCardsInZone,
  moveCard,
  updateCard,
  updatePlayer,
} from '../engine/GameState.js';
import { cardAdjustCounter, cardAttach, cardDetach } from '../engine/Card.js';
import { playerAdjustCounter } from '../engine/Player.js';

/**
 * @typedef {Object} EffectDescriptor
 * @property {string} type   - Effect type key, e.g. "drawCard"
 * @property {*}      [...]  - Effect-specific parameters
 */

/** @typedef {import('../engine/GameState.js').GameState} GameState */

/** @type {Object.<string, function(GameState, EffectDescriptor): GameState>} */
const HANDLERS = {};

/**
 * Register a custom effect handler.
 * Throws if an effect with that type is already registered.
 *
 * @param {string}   type
 * @param {function(GameState, EffectDescriptor): GameState} handler
 */
export function registerEffect(type, handler) {
  if (HANDLERS[type]) throw new Error(`Effect "${type}" is already registered`);
  HANDLERS[type] = handler;
}

/**
 * Resolve a single effect descriptor against the current state.
 *
 * @param {GameState}        state
 * @param {EffectDescriptor} effect
 * @returns {GameState}
 */
export function resolveEffect(state, effect) {
  const handler = HANDLERS[effect.type];
  if (!handler) throw new Error(`Unknown effect type: "${effect.type}"`);
  return handler(state, effect);
}

/**
 * Resolve an array of effect descriptors in sequence, threading state through.
 *
 * @param {GameState}          state
 * @param {EffectDescriptor[]} effects
 * @returns {GameState}
 */
export function resolveEffects(state, effects) {
  return effects.reduce((s, e) => resolveEffect(s, e), state);
}

// ─── Core effect handlers ─────────────────────────────────────────────────────

/**
 * drawCard — draw `amount` cards from the top of `player`'s deck zone into
 * their hand zone. Zone ids are resolved by convention: "p{player}-deck" and
 * "p{player}-hand".
 *
 * @type {EffectDescriptor} { type: 'drawCard', player: number, amount: number }
 */
HANDLERS.drawCard = (state, { player, amount = 1 }) => {
  const deckId = `p${player}-deck`;
  const handId = `p${player}-hand`;
  let s = state;
  for (let i = 0; i < amount; i++) {
    const deck = getZone(s, deckId);
    if (deck.cardIds.length === 0) break; // empty deck — no draw
    const cardId = deck.cardIds[0]; // top of deck
    s = moveCard(s, cardId, handId);
  }
  return s;
};

/**
 * moveCard — move a specific card to a target zone.
 *
 * @type {EffectDescriptor} { type: 'moveCard', cardId: string, toZone: string }
 */
HANDLERS.moveCard = (state, { cardId, toZone }) => moveCard(state, cardId, toZone);

/**
 * dealDamage — add `amount` to the `damage` counter on the target.
 * Target can be a card id or a player index (number).
 *
 * @type {EffectDescriptor} { type: 'dealDamage', targetId: string|number, amount: number }
 */
HANDLERS.dealDamage = (state, { targetId, amount }) => {
  if (typeof targetId === 'number') {
    const player = getPlayer(state, targetId);
    return updatePlayer(state, playerAdjustCounter(player, 'damage', amount));
  }
  const card = getCard(state, targetId);
  return updateCard(state, cardAdjustCounter(card, 'damage', amount));
};

/**
 * heal — remove `amount` from the `damage` counter on the target.
 *
 * @type {EffectDescriptor} { type: 'heal', targetId: string|number, amount: number }
 */
HANDLERS.heal = (state, { targetId, amount }) => {
  if (typeof targetId === 'number') {
    const player = getPlayer(state, targetId);
    const current = player.counters.damage ?? 0;
    return updatePlayer(state, playerAdjustCounter(player, 'damage', -Math.min(amount, current)));
  }
  const card = getCard(state, targetId);
  const current = card.counters.damage ?? 0;
  return updateCard(state, cardAdjustCounter(card, 'damage', -Math.min(amount, current)));
};

/**
 * addCounter — add `amount` to a named counter on a card.
 *
 * @type {EffectDescriptor} { type: 'addCounter', cardId: string, counter: string, amount: number }
 */
HANDLERS.addCounter = (state, { cardId, counter, amount }) => {
  const card = getCard(state, cardId);
  return updateCard(state, cardAdjustCounter(card, counter, amount));
};

/**
 * removeCounter — subtract `amount` from a named counter on a card (min 0).
 *
 * @type {EffectDescriptor} { type: 'removeCounter', cardId: string, counter: string, amount: number }
 */
HANDLERS.removeCounter = (state, { cardId, counter, amount }) => {
  const card = getCard(state, cardId);
  return updateCard(state, cardAdjustCounter(card, counter, -amount));
};

/**
 * addResource — add `amount` to the `resources` counter of a player.
 *
 * @type {EffectDescriptor} { type: 'addResource', player: number, amount: number }
 */
HANDLERS.addResource = (state, { player, amount }) => {
  const p = getPlayer(state, player);
  return updatePlayer(state, playerAdjustCounter(p, 'resources', amount));
};

/**
 * exhaust — set `exhausted = true` on a card.
 *
 * @type {EffectDescriptor} { type: 'exhaust', cardId: string }
 */
HANDLERS.exhaust = (state, { cardId }) => {
  const card = getCard(state, cardId);
  if (card.exhausted) return state;
  return updateCard(state, { ...card, exhausted: true });
};

/**
 * ready — set `exhausted = false` on a card.
 *
 * @type {EffectDescriptor} { type: 'ready', cardId: string }
 */
HANDLERS.ready = (state, { cardId }) => {
  const card = getCard(state, cardId);
  if (!card.exhausted) return state;
  return updateCard(state, { ...card, exhausted: false });
};

/**
 * attachCard — record that `cardId` is attached to `targetId`.
 * The attaching card is moved into the same zone as the target.
 *
 * @type {EffectDescriptor} { type: 'attachCard', cardId: string, targetId: string }
 */
HANDLERS.attachCard = (state, { cardId, targetId }) => {
  const target = getCard(state, targetId);
  const card   = getCard(state, cardId);

  // Move the attaching card to the target's zone (if needed)
  let s = card.zoneId !== target.zoneId ? moveCard(state, cardId, target.zoneId) : state;

  // Record attachment on target
  const updatedTarget = cardAttach(getCard(s, targetId), cardId);
  return updateCard(s, updatedTarget);
};
