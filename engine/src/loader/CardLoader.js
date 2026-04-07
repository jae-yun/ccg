/**
 * @module CardLoader
 *
 * Parses YAML card definition files and maintains an in-memory registry
 * keyed by card definition id. The registry is a plain object — no class
 * instances — so it can be serialized if needed.
 *
 * Card definitions describe *what a card is* (static data). Card instances
 * (CardInstance objects in GameState) describe *a specific copy in play*.
 */

import { readFileSync } from 'node:fs';
import { load as yamlLoad } from 'js-yaml';

/**
 * @typedef {Object} EffectDescriptor
 * @property {string}  trigger   - 'action' | 'forced' | 'when'
 * @property {string}  [condition] - e.g. "exhaust:self"
 * @property {string}  effect    - e.g. "add_resource(controller, 1)"
 */

/**
 * @typedef {Object} CardDefinition
 * @property {string}            id         - Unique definition id, e.g. "core-001"
 * @property {string}            name        - Display name
 * @property {string}            type        - Card type, e.g. "Hero", "Ally", "Event"
 * @property {string[]}          traits      - Trait list, e.g. ["Dúnedain", "Ranger"]
 * @property {string[]}          keywords    - Keyword list, e.g. ["Sentinel"]
 * @property {Object.<string,*>} attributes  - Numeric or string attributes
 * @property {EffectDescriptor[]} effects    - List of effect descriptors
 */

/** @type {Object.<string, CardDefinition>} */
const registry = {};

/**
 * Register a single card definition. Throws if `id` is missing or already registered.
 *
 * @param {CardDefinition} def
 * @returns {CardDefinition} The registered definition (same reference)
 */
export function registerDefinition(def) {
  if (!def.id) throw new Error('Card definition must have an id field');
  if (registry[def.id]) throw new Error(`Card definition "${def.id}" is already registered`);

  const normalized = {
    id:         def.id,
    name:       def.name ?? def.id,
    type:       def.type ?? 'Unknown',
    traits:     Array.isArray(def.traits)   ? [...def.traits]   : [],
    keywords:   Array.isArray(def.keywords) ? [...def.keywords] : [],
    attributes: def.attributes ? { ...def.attributes } : {},
    effects:    Array.isArray(def.effects)  ? def.effects.map(e => ({ ...e })) : [],
  };

  registry[def.id] = normalized;
  return normalized;
}

/**
 * Load and register all card definitions from a YAML file.
 * The file may contain a single definition object or a top-level `cards` array.
 *
 * @param {string} filePath - Absolute or process-relative path to the YAML file
 * @returns {CardDefinition[]} All definitions loaded from this file
 */
export function loadFromFile(filePath) {
  const raw = readFileSync(filePath, 'utf8');
  return loadFromYAML(raw);
}

/**
 * Parse a YAML string and register all card definitions found within it.
 *
 * @param {string} yaml
 * @returns {CardDefinition[]}
 */
export function loadFromYAML(yaml) {
  const parsed = yamlLoad(yaml);
  const items = Array.isArray(parsed)           ? parsed
              : Array.isArray(parsed?.cards)    ? parsed.cards
              : parsed                          ? [parsed]
              : [];
  return items.map(registerDefinition);
}

/**
 * Retrieve a registered card definition by id.
 * Returns undefined if not found.
 *
 * @param {string} id
 * @returns {CardDefinition|undefined}
 */
export function getDefinition(id) {
  return registry[id];
}

/**
 * Return a copy of the entire registry as a plain object.
 *
 * @returns {Object.<string, CardDefinition>}
 */
export function getAllDefinitions() {
  return { ...registry };
}

/**
 * Remove all registered definitions. Primarily for use in tests.
 */
export function clearRegistry() {
  for (const key of Object.keys(registry)) {
    delete registry[key];
  }
}
