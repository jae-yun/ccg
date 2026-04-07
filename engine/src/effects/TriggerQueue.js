/**
 * @module TriggerQueue
 *
 * Collects trigger registrations (from card definitions or game module setup),
 * then fires them in response to events. Resolution order:
 *   1. `forced` triggers fire first, in registration order
 *   2. `when` triggers fire next — in a real UI, these would be offered to
 *      the owning player as optional responses; here they auto-resolve in
 *      registration order (the UI layer can wrap this with prompts)
 *   3. `action` triggers are NOT fired automatically — they are returned as
 *      available options when the player clicks a card
 *
 * All trigger handlers are plain serializable objects (no closures). The
 * effect list they carry is resolved by EffectResolver.
 */

import { resolveEffects } from './EffectResolver.js';

/**
 * @typedef {'forced'|'when'|'action'} TriggerType
 */

/**
 * @typedef {Object} TriggerRegistration
 * @property {string}            id          - Unique registration id
 * @property {TriggerType}       triggerType - 'forced' | 'when' | 'action'
 * @property {string}            event       - Event name that fires this trigger, e.g. "cardPlayed"
 * @property {number}            [priority=0] - Higher fires first within the same type tier
 * @property {string}            [sourceCardId] - Card that owns this trigger, if any
 * @property {import('./EffectResolver.js').EffectDescriptor[]} effects - Effects to resolve
 */

/** @typedef {import('../engine/GameState.js').GameState} GameState */

/**
 * @typedef {Object} TriggerQueue
 * @property {TriggerRegistration[]} registrations - All registered triggers
 */

/**
 * Create a new, empty TriggerQueue.
 *
 * @returns {TriggerQueue}
 */
export function createTriggerQueue() {
  return { registrations: [] };
}

/**
 * Return a new TriggerQueue with the given registration added.
 *
 * @param {TriggerQueue}        queue
 * @param {TriggerRegistration} registration
 * @returns {TriggerQueue}
 */
export function registerTrigger(queue, registration) {
  if (!registration.id)          throw new Error('TriggerRegistration requires an id');
  if (!registration.event)       throw new Error('TriggerRegistration requires an event');
  if (!registration.triggerType) throw new Error('TriggerRegistration requires a triggerType');
  if (!Array.isArray(registration.effects))
    throw new Error('TriggerRegistration requires an effects array');

  const existing = queue.registrations.find(r => r.id === registration.id);
  if (existing) throw new Error(`Trigger "${registration.id}" is already registered`);

  return {
    ...queue,
    registrations: [...queue.registrations, { priority: 0, ...registration }],
  };
}

/**
 * Return a new TriggerQueue with the registration matching `id` removed.
 *
 * @param {TriggerQueue} queue
 * @param {string}       id
 * @returns {TriggerQueue}
 */
export function unregisterTrigger(queue, id) {
  return { ...queue, registrations: queue.registrations.filter(r => r.id !== id) };
}

/**
 * Return all trigger registrations that match the given event name,
 * sorted by resolution order (forced first, then when, then action),
 * with ties broken by descending priority then registration order.
 *
 * @param {TriggerQueue} queue
 * @param {string}       event
 * @param {Object}       [context={}] - Event context passed to condition checks (future use)
 * @returns {TriggerRegistration[]}
 */
export function getMatchingTriggers(queue, event, context = {}) {
  const TYPE_ORDER = { forced: 0, when: 1, action: 2 };

  return queue.registrations
    .filter(r => r.event === event)
    .sort((a, b) => {
      const typeDiff = (TYPE_ORDER[a.triggerType] ?? 99) - (TYPE_ORDER[b.triggerType] ?? 99);
      if (typeDiff !== 0) return typeDiff;
      return (b.priority ?? 0) - (a.priority ?? 0); // higher priority first
    });
}

/**
 * Fire all `forced` and `when` triggers for the given event in order,
 * threading state through effect resolution. `action` triggers are skipped
 * (they must be explicitly activated by the player).
 *
 * Returns the new GameState after all automatic triggers have resolved.
 *
 * @param {TriggerQueue} queue
 * @param {GameState}    state
 * @param {string}       event
 * @param {Object}       [context={}]
 * @returns {GameState}
 */
export function fireTriggers(queue, state, event, context = {}) {
  const matching = getMatchingTriggers(queue, event, context).filter(
    r => r.triggerType === 'forced' || r.triggerType === 'when',
  );

  return matching.reduce((s, trigger) => resolveEffects(s, trigger.effects), state);
}

/**
 * Return only the `action` triggers matching the given event.
 * Used by the UI to present available player choices.
 *
 * @param {TriggerQueue} queue
 * @param {string}       event
 * @returns {TriggerRegistration[]}
 */
export function getActionTriggers(queue, event) {
  return getMatchingTriggers(queue, event).filter(r => r.triggerType === 'action');
}
