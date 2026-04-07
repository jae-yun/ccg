import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerDefinition,
  loadFromYAML,
  getDefinition,
  getAllDefinitions,
  clearRegistry,
} from '../../src/loader/CardLoader.js';

beforeEach(() => clearRegistry());

describe('CardLoader', () => {
  it('registers a definition by id', () => {
    registerDefinition({ id: 'test-001', name: 'Tester', type: 'Hero' });
    const def = getDefinition('test-001');
    expect(def).toBeDefined();
    expect(def.id).toBe('test-001');
    expect(def.name).toBe('Tester');
  });

  it('normalizes missing optional fields', () => {
    registerDefinition({ id: 'bare-card' });
    const def = getDefinition('bare-card');
    expect(def.traits).toEqual([]);
    expect(def.keywords).toEqual([]);
    expect(def.effects).toEqual([]);
    expect(def.attributes).toEqual({});
  });

  it('throws on duplicate registration', () => {
    registerDefinition({ id: 'dup-001' });
    expect(() => registerDefinition({ id: 'dup-001' })).toThrow();
  });

  it('throws if id is missing', () => {
    expect(() => registerDefinition({ name: 'No Id' })).toThrow();
  });

  it('loads multiple cards from YAML array', () => {
    const yaml = `
cards:
  - id: "y-001"
    name: "Alpha"
    type: "Event"
    traits: ["Noble"]
    keywords: ["Surge"]
    attributes:
      cost: 2
    effects:
      - trigger: "forced"
        event: "played"
        effect: "draw(1)"
  - id: "y-002"
    name: "Beta"
    type: "Ally"
`;
    const defs = loadFromYAML(yaml);
    expect(defs).toHaveLength(2);
    expect(getDefinition('y-001').name).toBe('Alpha');
    expect(getDefinition('y-001').traits).toEqual(['Noble']);
    expect(getDefinition('y-001').effects[0].trigger).toBe('forced');
    expect(getDefinition('y-002').name).toBe('Beta');
  });

  it('loads a single-object YAML', () => {
    const yaml = `
id: "solo-01"
name: "Solo Card"
type: "Hero"
`;
    loadFromYAML(yaml);
    expect(getDefinition('solo-01')).toBeDefined();
  });

  it('getAllDefinitions returns a copy', () => {
    registerDefinition({ id: 'snap-01' });
    const all = getAllDefinitions();
    expect(Object.keys(all)).toContain('snap-01');
    // Mutating returned copy does not affect registry
    delete all['snap-01'];
    expect(getDefinition('snap-01')).toBeDefined();
  });

  it('clearRegistry removes all entries', () => {
    registerDefinition({ id: 'gone-01' });
    clearRegistry();
    expect(getDefinition('gone-01')).toBeUndefined();
  });
});
