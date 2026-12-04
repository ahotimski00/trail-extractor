import { describe, expect, it } from 'vitest';
import { dbfFieldNames } from './dbfFieldNames';

describe('dbfFieldNames', () => {
  it('keeps short names and cuts long ones to 10 characters', () => {
    expect(dbfFieldNames(['name', 'highway', 'trail_visibility'])).toEqual([
      'name',
      'highway',
      'trail_visi',
    ]);
  });

  it('resolves collisions after truncation with numeric suffixes that still fit', () => {
    expect(dbfFieldNames(['trail_visibility', 'trail_visits', 'trail_visible'])).toEqual([
      'trail_visi',
      'trail_vi_1',
      'trail_vi_2',
    ]);
  });

  it('treats names that differ only by case as collisions', () => {
    expect(dbfFieldNames(['Name', 'name', 'NAME'])).toEqual(['Name', 'name_1', 'NAME_2']);
  });

  it('collides with an existing short name that looks like a suffix', () => {
    expect(dbfFieldNames(['surface_a', 'surface_type_x', 'surface_ty'])).toEqual([
      'surface_a',
      'surface_ty',
      'surface__1',
    ]);
  });

  it('replaces invalid characters and avoids leading digits or empty names', () => {
    expect(dbfFieldNames(['osm:id', '2nd', '', 'naïve'])).toEqual([
      'osm_id',
      'f2nd',
      'field',
      'na_ve',
    ]);
  });
});
