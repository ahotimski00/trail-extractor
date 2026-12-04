import { describe, expect, it } from 'vitest';
import { formatArea, formatAreaShort, formatLength } from './format';

describe('format', () => {
  it('formats areas in imperial with acres', () => {
    expect(formatArea(2.589988110336, 'imperial')).toBe('1.0 mi² (640 acres)');
  });

  it('formats areas in metric with hectares', () => {
    expect(formatArea(12.5, 'metric')).toBe('12.5 km² (1,250 ha)');
    expect(formatArea(0.5, 'metric')).toBe('0.50 km² (50 ha)');
  });

  it('formats the limit in short form', () => {
    expect(formatAreaShort(2500, 'metric')).toBe('2,500 km²');
    expect(formatAreaShort(2500, 'imperial')).toBe('965 mi²');
  });

  it('formats lengths', () => {
    expect(formatLength(1.609344, 'imperial')).toBe('1.0 mi');
    expect(formatLength(250, 'metric')).toBe('250 km');
  });
});
