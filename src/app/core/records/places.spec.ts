import { AURA, ELLIS_ISLAND, LOYASSE, LYON, relatedPlaces } from '../../../testing/places';
import { canLieIn, enclosingTypes, liesIn, placeChain } from './places';

describe('places', () => {
  it('lets a place lie only in places of a level above its own', () => {
    expect(canLieIn('city', 'county')).toBe(true);
    expect(canLieIn('city', 'country')).toBe(true);
    // The same level isn't above.
    expect(canLieIn('city', 'town')).toBe(false);
    expect(canLieIn('parish', 'village')).toBe(false);
    expect(canLieIn('region', 'city')).toBe(false);
    expect(canLieIn('cemetery', 'address')).toBe(true);
    expect(canLieIn('cemetery', 'building')).toBe(false);
    // Other places have no level, and a place without a type yet fits anywhere.
    expect(canLieIn('other', 'cemetery')).toBe(true);
    expect(canLieIn('country', 'other')).toBe(true);
    expect(canLieIn(null, 'address')).toBe(true);
  });

  it('lists the types above, the largest first and other places last', () => {
    expect(enclosingTypes('city')).toEqual([
      'country',
      'region',
      'county',
      'municipality',
      'other',
    ]);
    // Bulgaria's град › община › област › държава.
    expect(enclosingTypes('municipality')).toEqual(['country', 'region', 'county', 'other']);
    expect(enclosingTypes('building')).toEqual([
      'country',
      'region',
      'county',
      'municipality',
      'city',
      'town',
      'village',
      'parish',
      'address',
      'other',
    ]);
    expect(enclosingTypes('country')).toEqual(['other']);
    // Any type will do.
    expect(enclosingTypes('other')).toBeNull();
    expect(enclosingTypes(null)).toBeNull();
  });

  it('follows the places a place lies in, the nearest first', () => {
    const related = relatedPlaces(LOYASSE);

    expect(placeChain(LOYASSE, related).map((place) => place.name)).toEqual([
      'Lyon',
      'Auvergne-Rhône-Alpes',
      'France',
    ]);
    expect(placeChain(ELLIS_ISLAND, related)).toEqual([]);
    expect(liesIn(LOYASSE, AURA.id, related)).toBe(true);
    expect(liesIn(LOYASSE, LYON.id, related)).toBe(true);
    expect(liesIn(LYON, LOYASSE.id, related)).toBe(false);
  });

  it('stops at a place the answer doesn’t name, and at a loop', () => {
    const related = relatedPlaces(LOYASSE);
    delete related.places[AURA.id];
    expect(placeChain(LOYASSE, related).map((place) => place.name)).toEqual(['Lyon']);

    const loop = relatedPlaces();
    loop.places['a'] = { id: 'a', name: 'A', type: 'other', enclosedBy: 'b', deleted: false };
    loop.places['b'] = { id: 'b', name: 'B', type: 'other', enclosedBy: 'a', deleted: false };
    expect(placeChain({ enclosedBy: 'a' }, loop).map((place) => place.name)).toEqual(['A', 'B']);
  });
});
