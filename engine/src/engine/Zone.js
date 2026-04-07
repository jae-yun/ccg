/**
 * @module Zone
 * Factory and utilities for Zone objects.
 *
 * A Zone is a named location that holds cards (e.g. "hand", "deck", "discard").
 */

/** @typedef {'open'|'hidden'|'owner'} ZoneVisibility */
/** @typedef {'ordered'|'unordered'} ZoneOrdering */

/**
 * @typedef {Object} Zone
 * @property {string}           id         - Unique zone identifier, e.g. "p0-hand"
 * @property {number|'shared'}  owner      - Player index that owns this zone, or 'shared'
 * @property {ZoneVisibility}   visibility - Who can see card identities in this zone
 * @property {ZoneOrdering}     ordering   - Whether card order within the zone matters
 * @property {string[]}         cardIds    - Ordered list of card instance ids
 */

const VALID_VISIBILITY = new Set(['open', 'hidden', 'owner']);
const VALID_ORDERING   = new Set(['ordered', 'unordered']);

/**
 * Create a new Zone object.
 *
 * @param {Object}            config
 * @param {string}            config.id
 * @param {number|'shared'}   config.owner
 * @param {ZoneVisibility}    [config.visibility='open']
 * @param {ZoneOrdering}      [config.ordering='ordered']
 * @param {string[]}          [config.cardIds=[]]
 * @returns {Zone}
 */
export function createZone({ id, owner, visibility = 'open', ordering = 'ordered', cardIds = [] }) {
  if (!id || typeof id !== 'string') throw new Error('Zone requires a string id');
  if (owner !== 'shared' && !Number.isInteger(owner))
    throw new Error(`Zone owner must be a player index (integer) or 'shared', got: ${owner}`);
  if (!VALID_VISIBILITY.has(visibility))
    throw new Error(`Zone visibility must be one of ${[...VALID_VISIBILITY]}, got: ${visibility}`);
  if (!VALID_ORDERING.has(ordering))
    throw new Error(`Zone ordering must be one of ${[...VALID_ORDERING]}, got: ${ordering}`);

  return { id, owner, visibility, ordering, cardIds: [...cardIds] };
}

/**
 * Return a new Zone with cardId appended to the end (bottom of pile).
 *
 * @param {Zone}   zone
 * @param {string} cardId
 * @returns {Zone}
 */
export function zoneAddCard(zone, cardId) {
  return { ...zone, cardIds: [...zone.cardIds, cardId] };
}

/**
 * Return a new Zone with the given cardId removed.
 *
 * @param {Zone}   zone
 * @param {string} cardId
 * @returns {Zone}
 */
export function zoneRemoveCard(zone, cardId) {
  return { ...zone, cardIds: zone.cardIds.filter(id => id !== cardId) };
}

/**
 * Return a new Zone with cardId inserted at position index (default: top = 0).
 *
 * @param {Zone}   zone
 * @param {string} cardId
 * @param {number} [index=0]
 * @returns {Zone}
 */
export function zoneInsertCard(zone, cardId, index = 0) {
  const ids = [...zone.cardIds];
  ids.splice(index, 0, cardId);
  return { ...zone, cardIds: ids };
}
