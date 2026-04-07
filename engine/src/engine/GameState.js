/**
 * @module GameState
 *
 * The central state atom for the engine. Every public function here is a pure
 * transformation: it accepts a GameState and returns a *new* GameState leaving
 * the original untouched. This immutable pattern enables cheap undo/redo by
 * simply retaining previous state references.
 *
 * Serialization contract: `toJSON(state)` → JSON string → `fromJSON(json)`
 * must round-trip perfectly. No functions, no Symbols, no class instances are
 * stored inside a GameState.
 */

import { createZone, zoneAddCard, zoneRemoveCard } from './Zone.js';
import { createCard } from './Card.js';
import { createPlayer } from './Player.js';

// ─── Typedef imports (JSDoc only) ────────────────────────────────────────────
/** @typedef {import('./Zone.js').Zone}         Zone */
/** @typedef {import('./Card.js').CardInstance} CardInstance */
/** @typedef {import('./Player.js').Player}     Player */

/**
 * @typedef {Object} GameState
 * @property {Player[]}                        players      - Ordered list of players (index 0, 1, …)
 * @property {Object.<string, Zone>}           zones        - All zones keyed by zone id
 * @property {Object.<string, CardInstance>}   cards        - All card instances keyed by card id
 * @property {number}                          turn         - Current turn number (1-based)
 * @property {string}                          phase        - Current phase name
 * @property {number}                          activePlayer - Index of the player whose turn it is
 * @property {Object.<string, number>}         counters     - Global counters (e.g. round number)
 */

// ─── Factory ──────────────────────────────────────────────────────────────────

/**
 * Create a new, empty GameState.
 *
 * @param {Object}   [config={}]
 * @param {Player[]} [config.players=[]]
 * @param {Zone[]}   [config.zones=[]]       - Initial zone list (converted to map internally)
 * @param {CardInstance[]} [config.cards=[]] - Initial card list (converted to map internally)
 * @param {number}   [config.turn=1]
 * @param {string}   [config.phase='setup']
 * @param {number}   [config.activePlayer=0]
 * @param {Object.<string,number>} [config.counters={}]
 * @returns {GameState}
 */
export function createGameState({
  players = [],
  zones = [],
  cards = [],
  turn = 1,
  phase = 'setup',
  activePlayer = 0,
  counters = {},
} = {}) {
  const zoneMap = {};
  for (const z of zones) zoneMap[z.id] = z;

  const cardMap = {};
  for (const c of cards) cardMap[c.id] = c;

  return {
    players: players.map(p => ({ ...p, counters: { ...p.counters } })),
    zones: zoneMap,
    cards: cardMap,
    turn,
    phase,
    activePlayer,
    counters: { ...counters },
  };
}

// ─── Serialization ────────────────────────────────────────────────────────────

/**
 * Serialize a GameState to a JSON string.
 *
 * @param {GameState} state
 * @returns {string}
 */
export function toJSON(state) {
  return JSON.stringify(state);
}

/**
 * Reconstruct a GameState from a JSON string produced by `toJSON`.
 *
 * @param {string} json
 * @returns {GameState}
 */
export function fromJSON(json) {
  return JSON.parse(json);
}

// ─── Zone mutations ───────────────────────────────────────────────────────────

/**
 * Return a new GameState with the given zone added.
 * Throws if a zone with that id already exists.
 *
 * @param {GameState} state
 * @param {Zone}      zone
 * @returns {GameState}
 */
export function addZone(state, zone) {
  if (state.zones[zone.id]) throw new Error(`Zone "${zone.id}" already exists`);
  return { ...state, zones: { ...state.zones, [zone.id]: zone } };
}

/**
 * Return a new GameState with an existing zone replaced.
 * Throws if the zone does not exist.
 *
 * @param {GameState} state
 * @param {Zone}      zone
 * @returns {GameState}
 */
export function updateZone(state, zone) {
  if (!state.zones[zone.id]) throw new Error(`Zone "${zone.id}" not found`);
  return { ...state, zones: { ...state.zones, [zone.id]: zone } };
}

// ─── Card mutations ───────────────────────────────────────────────────────────

/**
 * Return a new GameState with the card added to `state.cards` AND appended to
 * its zone's cardIds list. The card's zoneId must reference an existing zone.
 *
 * @param {GameState}    state
 * @param {CardInstance} card
 * @returns {GameState}
 */
export function addCard(state, card) {
  if (state.cards[card.id]) throw new Error(`Card "${card.id}" already exists`);
  const zone = state.zones[card.zoneId];
  if (!zone) throw new Error(`Zone "${card.zoneId}" not found when adding card "${card.id}"`);

  return {
    ...state,
    cards: { ...state.cards, [card.id]: card },
    zones: { ...state.zones, [card.zoneId]: zoneAddCard(zone, card.id) },
  };
}

/**
 * Return a new GameState with the card instance replaced.
 * Throws if the card does not exist. Does NOT change zone membership.
 *
 * @param {GameState}    state
 * @param {CardInstance} card
 * @returns {GameState}
 */
export function updateCard(state, card) {
  if (!state.cards[card.id]) throw new Error(`Card "${card.id}" not found`);
  return { ...state, cards: { ...state.cards, [card.id]: card } };
}

/**
 * Move a card from its current zone to a new zone.
 * The card is appended to the bottom of the destination zone.
 *
 * @param {GameState} state
 * @param {string}    cardId
 * @param {string}    toZoneId
 * @returns {GameState}
 */
export function moveCard(state, cardId, toZoneId) {
  const card = state.cards[cardId];
  if (!card) throw new Error(`Card "${cardId}" not found`);
  const fromZone = state.zones[card.zoneId];
  if (!fromZone) throw new Error(`Source zone "${card.zoneId}" not found`);
  const toZone = state.zones[toZoneId];
  if (!toZone) throw new Error(`Destination zone "${toZoneId}" not found`);

  if (card.zoneId === toZoneId) return state; // no-op

  const updatedCard = { ...card, zoneId: toZoneId };
  const updatedFrom = zoneRemoveCard(fromZone, cardId);
  const updatedTo   = zoneAddCard(toZone, cardId);

  return {
    ...state,
    cards: { ...state.cards, [cardId]: updatedCard },
    zones: {
      ...state.zones,
      [fromZone.id]: updatedFrom,
      [toZoneId]:    updatedTo,
    },
  };
}

// ─── Player mutations ─────────────────────────────────────────────────────────

/**
 * Return a new GameState with the given player replaced.
 * Throws if the player index is out of range.
 *
 * @param {GameState} state
 * @param {Player}    player
 * @returns {GameState}
 */
export function updatePlayer(state, player) {
  if (player.index < 0 || player.index >= state.players.length)
    throw new Error(`Player index ${player.index} out of range`);
  const players = [...state.players];
  players[player.index] = player;
  return { ...state, players };
}

// ─── Turn / phase mutations ───────────────────────────────────────────────────

/**
 * Return a new GameState with the phase name updated.
 *
 * @param {GameState} state
 * @param {string}    phase
 * @returns {GameState}
 */
export function setPhase(state, phase) {
  return { ...state, phase };
}

/**
 * Return a new GameState with the active player index updated.
 *
 * @param {GameState} state
 * @param {number}    playerIndex
 * @returns {GameState}
 */
export function setActivePlayer(state, playerIndex) {
  if (playerIndex < 0 || playerIndex >= state.players.length)
    throw new Error(`Player index ${playerIndex} out of range`);
  return { ...state, activePlayer: playerIndex };
}

/**
 * Return a new GameState with turn incremented by 1.
 *
 * @param {GameState} state
 * @returns {GameState}
 */
export function incrementTurn(state) {
  return { ...state, turn: state.turn + 1 };
}

/**
 * Return a new GameState with a global counter adjusted by delta.
 *
 * @param {GameState} state
 * @param {string}    name
 * @param {number}    delta
 * @returns {GameState}
 */
export function adjustGlobalCounter(state, name, delta) {
  const current = state.counters[name] ?? 0;
  return { ...state, counters: { ...state.counters, [name]: Math.max(0, current + delta) } };
}

// ─── Convenience getters ──────────────────────────────────────────────────────

/**
 * Return the Zone object for the given id, or throw.
 *
 * @param {GameState} state
 * @param {string}    zoneId
 * @returns {Zone}
 */
export function getZone(state, zoneId) {
  const zone = state.zones[zoneId];
  if (!zone) throw new Error(`Zone "${zoneId}" not found`);
  return zone;
}

/**
 * Return the CardInstance for the given id, or throw.
 *
 * @param {GameState} state
 * @param {string}    cardId
 * @returns {CardInstance}
 */
export function getCard(state, cardId) {
  const card = state.cards[cardId];
  if (!card) throw new Error(`Card "${cardId}" not found`);
  return card;
}

/**
 * Return the Player at the given index, or throw.
 *
 * @param {GameState} state
 * @param {number}    index
 * @returns {Player}
 */
export function getPlayer(state, index) {
  const player = state.players[index];
  if (!player) throw new Error(`Player ${index} not found`);
  return player;
}

/**
 * Return all card instances currently in the given zone, in zone order.
 *
 * @param {GameState} state
 * @param {string}    zoneId
 * @returns {CardInstance[]}
 */
export function getCardsInZone(state, zoneId) {
  const zone = getZone(state, zoneId);
  return zone.cardIds.map(id => getCard(state, id));
}
