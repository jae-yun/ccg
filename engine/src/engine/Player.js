/**
 * @module Player
 * Factory and utilities for Player objects.
 */

/**
 * @typedef {Object} Player
 * @property {number}                  index    - Zero-based player index
 * @property {string}                  name     - Display name
 * @property {Object.<string,number>}  counters - Named integer counters (e.g. threat, life)
 */

/**
 * Create a new Player object.
 *
 * @param {Object} config
 * @param {number} config.index
 * @param {string} config.name
 * @param {Object.<string,number>} [config.counters={}]
 * @returns {Player}
 */
export function createPlayer({ index, name, counters = {} }) {
  if (!Number.isInteger(index) || index < 0)
    throw new Error(`Player index must be a non-negative integer, got: ${index}`);
  if (!name || typeof name !== 'string') throw new Error('Player requires a string name');

  return { index, name, counters: { ...counters } };
}

/**
 * Return a new Player with the counter incremented by delta.
 * The counter is clamped to >= 0.
 *
 * @param {Player} player
 * @param {string} name
 * @param {number} delta
 * @returns {Player}
 */
export function playerAdjustCounter(player, name, delta) {
  const current = player.counters[name] ?? 0;
  return {
    ...player,
    counters: { ...player.counters, [name]: Math.max(0, current + delta) },
  };
}

/**
 * Return a new Player with the named counter set to a specific value.
 *
 * @param {Player} player
 * @param {string} name
 * @param {number} value
 * @returns {Player}
 */
export function playerSetCounter(player, name, value) {
  return {
    ...player,
    counters: { ...player.counters, [name]: Math.max(0, value) },
  };
}
