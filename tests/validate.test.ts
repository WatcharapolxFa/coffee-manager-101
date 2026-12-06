import { describe, it, expect } from 'vitest';
import { ValidationError, parseMenuFlags } from '../src/lib/validate';

describe('parseMenuFlags', () => {
  it('accepts visible alone',  () => expect(parseMenuFlags({ visible: false })).toEqual({ visible: false }));
  it('accepts featured alone', () => expect(parseMenuFlags({ featured: true })).toEqual({ featured: true }));
  it('accepts both',           () => expect(parseMenuFlags({ visible: true, featured: false })).toEqual({ visible: true, featured: false }));
  it('ignores other fields',   () => expect(parseMenuFlags({ visible: true, name: 'x', ingredients: [] })).toEqual({ visible: true }));
  it('rejects an empty body',  () => expect(() => parseMenuFlags({})).toThrow(ValidationError));
  it('rejects non-booleans',   () => expect(() => parseMenuFlags({ visible: 'false' })).toThrow(ValidationError));
  it('rejects a non-object',   () => expect(() => parseMenuFlags(null)).toThrow(ValidationError));
});
