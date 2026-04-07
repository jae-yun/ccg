/**
 * @module Card
 * Factory and utilities for CardInstance objects.
 *
 * A CardInstance is a specific copy of a card in play, with its own id,
 * current zone, counters, and state flags. It references a card definition
 * by definitionId but does not embed the definition itself.
 */

/**
 * @typedef {Object} CardInstance
 * @property {string}                  id           - Unique instance id, e.g. "card-42"
 * @property {string}                  definitionId - References a card definition in the registry
 * @property {string}                  zoneId       - Current zone this card occupies
 * @property {Object.<string,number>}  counters     - Named integer counters (e.g. damage, resources)
 * @property {string[]}                attachments  - Ids of CardInstances attached to this card
 * @property {boolean}                 faceUp       - Whether the card is face-up (visible)
 * @property {boolean}                 exhausted    - Whether the card is exhausted/tapped
 */

/**
 * Create a new CardInstance.
 *
 * @param {Object}  config
 * @param {string}  config.id
 * @param {string}  config.definitionId
 * @param {string}  config.zoneId
 * @param {Object.<string,number>}  [config.counters={}]
 * @param {string[]}                [config.attachments=[]]
 * @param {boolean}                 [config.faceUp=true]
 * @param {boolean}                 [config.exhausted=false]
 * @returns {CardInstance}
 */
export function createCard({
  id,
  definitionId,
  zoneId,
  counters = {},
  attachments = [],
  faceUp = true,
  exhausted = false,
}) {
  if (!id || typeof id !== 'string') throw new Error('Card requires a string id');
  if (!definitionId || typeof definitionId !== 'string')
    throw new Error('Card requires a string definitionId');
  if (!zoneId || typeof zoneId !== 'string') throw new Error('Card requires a string zoneId');

  return {
    id,
    definitionId,
    zoneId,
    counters: { ...counters },
    attachments: [...attachments],
    faceUp,
    exhausted,
  };
}

/**
 * Return a new CardInstance with an updated counter value.
 * The counter is clamped to >= 0.
 *
 * @param {CardInstance} card
 * @param {string}       name
 * @param {number}       value
 * @returns {CardInstance}
 */
export function cardSetCounter(card, name, value) {
  return { ...card, counters: { ...card.counters, [name]: Math.max(0, value) } };
}

/**
 * Return a new CardInstance with the counter incremented by delta.
 *
 * @param {CardInstance} card
 * @param {string}       name
 * @param {number}       delta
 * @returns {CardInstance}
 */
export function cardAdjustCounter(card, name, delta) {
  const current = card.counters[name] ?? 0;
  return cardSetCounter(card, name, current + delta);
}

/**
 * Return a new CardInstance with the given card id added to attachments.
 *
 * @param {CardInstance} card
 * @param {string}       attachmentId
 * @returns {CardInstance}
 */
export function cardAttach(card, attachmentId) {
  if (card.attachments.includes(attachmentId)) return card;
  return { ...card, attachments: [...card.attachments, attachmentId] };
}

/**
 * Return a new CardInstance with the given attachment id removed.
 *
 * @param {CardInstance} card
 * @param {string}       attachmentId
 * @returns {CardInstance}
 */
export function cardDetach(card, attachmentId) {
  return { ...card, attachments: card.attachments.filter(id => id !== attachmentId) };
}
