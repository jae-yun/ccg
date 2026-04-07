/**
 * @module games/demo
 *
 * Minimal two-player demo game (Layer 5 interface).
 *
 * Rules:
 *   - Each player has a 10-card deck (cards numbered 1–10), a hand, and a discard pile.
 *   - There is one shared "table" zone.
 *   - Each turn the active player: draws 1 card, then plays 1 card from hand to table.
 *   - Playing a card deals 1 damage to the opponent.
 *   - First player to reach 10 damage loses (the other player wins).
 *
 * Phases (Layer 4 format, minimal — PhaseEngine is Layer 4):
 *   { name, automated: [fn(state, queue) → {state, queue}], actionWindow: bool }
 */

import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

import { createGameState, addZone, addCard, getZone, getPlayer, updatePlayer, moveCard } from '../../engine/GameState.js';
import { createZone } from '../../engine/Zone.js';
import { createCard } from '../../engine/Card.js';
import { createPlayer, playerAdjustCounter } from '../../engine/Player.js';
import { loadFromFile, clearRegistry } from '../../loader/CardLoader.js';
import { resolveEffect } from '../../effects/EffectResolver.js';
import { createTriggerQueue, registerTrigger, fireTriggers } from '../../effects/TriggerQueue.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CARDS_YAML = join(__dirname, 'cards.yaml');

// Definition ids for the 10 demo cards
const DEF_IDS = ['demo-01','demo-02','demo-03','demo-04','demo-05',
                 'demo-06','demo-07','demo-08','demo-09','demo-10'];

const DAMAGE_LIMIT = 10;

// ─── setup ────────────────────────────────────────────────────────────────────

/**
 * Build the initial GameState for two players.
 * Also loads card definitions into the registry (idempotent if already loaded).
 *
 * @param {Array<{name: string}>} players - e.g. [{name:'Alice'},{name:'Bob'}]
 * @returns {{ state: import('../../engine/GameState.js').GameState,
 *             queue: import('../../effects/TriggerQueue.js').TriggerQueue }}
 */
export function setup(players) {
  if (players.length !== 2) throw new Error('Demo game requires exactly 2 players');

  // Load card definitions (guard against double-load in test environments)
  try { loadFromFile(CARDS_YAML); } catch (_) { /* already registered */ }

  // Build empty state with two players
  let state = createGameState({
    players: players.map((p, i) => createPlayer({ index: i, name: p.name, counters: { damage: 0 } })),
    turn:    1,
    phase:   'draw',
    activePlayer: 0,
  });

  // Create zones for each player
  for (let pi = 0; pi < 2; pi++) {
    state = addZone(state, createZone({ id: `p${pi}-deck`,    owner: pi, visibility: 'hidden',  ordering: 'ordered' }));
    state = addZone(state, createZone({ id: `p${pi}-hand`,    owner: pi, visibility: 'owner',   ordering: 'ordered' }));
    state = addZone(state, createZone({ id: `p${pi}-discard`, owner: pi, visibility: 'open',    ordering: 'ordered' }));
  }
  // Shared table zone
  state = addZone(state, createZone({ id: 'shared-table', owner: 'shared', visibility: 'open', ordering: 'unordered' }));

  // Add cards: each player gets their own copy of all 10 cards, placed in their deck
  let cardSeq = 0;
  for (let pi = 0; pi < 2; pi++) {
    for (const defId of DEF_IDS) {
      const cardId = `p${pi}-${defId}`;
      state = addCard(state, createCard({
        id:           cardId,
        definitionId: defId,
        zoneId:       `p${pi}-deck`,
        faceUp:       false,
      }));
      cardSeq++;
    }
  }

  // Build trigger queue: playing any card to the table fires "deal 1 damage to opponent"
  // Triggers are registered once here and matched by event name "cardPlayed".
  let queue = createTriggerQueue();

  for (let pi = 0; pi < 2; pi++) {
    const opponent = 1 - pi;
    for (const defId of DEF_IDS) {
      const cardId = `p${pi}-${defId}`;
      queue = registerTrigger(queue, {
        id:           `${cardId}-deal-damage`,
        triggerType:  'forced',
        event:        `cardPlayed:${cardId}`,   // card-specific event
        sourceCardId: cardId,
        effects: [{ type: 'dealDamage', targetId: opponent, amount: 1 }],
      });
    }
  }

  return { state, queue };
}

// ─── Turn actions ─────────────────────────────────────────────────────────────

/**
 * Draw one card from the active player's deck into their hand.
 *
 * @param {import('../../engine/GameState.js').GameState} state
 * @param {import('../../effects/TriggerQueue.js').TriggerQueue} queue
 * @returns {{ state, queue }}
 */
export function drawStep(state, queue) {
  const pi = state.activePlayer;
  const nextState = resolveEffect(state, { type: 'drawCard', player: pi, amount: 1 });
  return { state: nextState, queue };
}

/**
 * Play the first card from the active player's hand to the shared table,
 * then fire all "cardPlayed" triggers for that card.
 *
 * @param {import('../../engine/GameState.js').GameState} state
 * @param {import('../../effects/TriggerQueue.js').TriggerQueue} queue
 * @param {string} cardId - Card instance id to play
 * @returns {{ state, queue }}
 */
export function playCard(state, queue, cardId) {
  // Move the card to the table
  let nextState = resolveEffect(state, { type: 'moveCard', cardId, toZone: 'shared-table' });
  // Flip face-up
  const card = nextState.cards[cardId];
  nextState = { ...nextState, cards: { ...nextState.cards, [cardId]: { ...card, faceUp: true } } };
  // Fire triggers
  nextState = fireTriggers(queue, nextState, `cardPlayed:${cardId}`);
  return { state: nextState, queue };
}

/**
 * Advance to the next player's turn, cycling between 0 and 1.
 *
 * @param {import('../../engine/GameState.js').GameState} state
 * @param {import('../../effects/TriggerQueue.js').TriggerQueue} queue
 * @returns {{ state, queue }}
 */
export function endTurn(state, queue) {
  const nextPlayer = 1 - state.activePlayer;
  const nextState  = {
    ...state,
    activePlayer: nextPlayer,
    turn:         state.turn + 1,
    phase:        'draw',
  };
  return { state: nextState, queue };
}

// ─── Win / lose conditions ────────────────────────────────────────────────────

/**
 * Return the winning player index, or null if the game is not yet over.
 *
 * @param {import('../../engine/GameState.js').GameState} state
 * @returns {number|null}
 */
export function winCondition(state) {
  for (let pi = 0; pi < state.players.length; pi++) {
    const opponent = 1 - pi;
    if ((state.players[opponent].counters.damage ?? 0) >= DAMAGE_LIMIT) {
      return pi; // this player wins because opponent reached 10 damage
    }
  }
  return null;
}

/**
 * Return a loss-reason string if the game is lost, or null otherwise.
 * (In this game, a player losing IS the win condition for the other side;
 * this is kept for the Layer 5 interface contract.)
 *
 * @param {import('../../engine/GameState.js').GameState} state
 * @returns {string|null}
 */
export function loseCondition(state) {
  for (let pi = 0; pi < state.players.length; pi++) {
    if ((state.players[pi].counters.damage ?? 0) >= DAMAGE_LIMIT) {
      return `Player ${pi} (${state.players[pi].name}) reached ${DAMAGE_LIMIT} damage`;
    }
  }
  return null;
}

// ─── Phase descriptors (Layer 4) ──────────────────────────────────────────────

/**
 * Phase sequence for the demo game.
 * Each phase has automated steps (functions run without player input) and an
 * actionWindow flag (true = pause for player actions).
 *
 * @type {Array<{name: string, automated: Function[], actionWindow: boolean}>}
 */
export const phases = [
  {
    name:       'Draw',
    automated:  [drawStep],
    actionWindow: false,
  },
  {
    name:       'Play',
    automated:  [],
    actionWindow: true, // player chooses which card to play
  },
];
