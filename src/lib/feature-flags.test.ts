import { describe, expect, it } from 'vitest';
import { fieldModeEnabled } from './feature-flags';

describe('feature flags', () => {
  it('menonaktifkan mode lapangan secara default', () => {
    expect(fieldModeEnabled).toBe(false);
  });
});
