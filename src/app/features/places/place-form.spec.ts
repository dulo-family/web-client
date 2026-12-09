import { noRelated } from '../../../testing/people';
import { LYON } from '../../../testing/places';
import {
  EnclosingPlace,
  PlaceDraft,
  blankDraft,
  coordinatePair,
  coordinatesProblem,
  draftOf,
  draftValid,
  misfit,
  parseDegrees,
  placeRequest,
  sameDraft,
} from './place-form';

const IN_LYON: EnclosingPlace = {
  id: LYON.id,
  label: 'Lyon',
  detail: 'City',
  type: 'city',
  related: noRelated(),
};

const draft = (change: Partial<PlaceDraft>): PlaceDraft => ({
  ...blankDraft(),
  name: 'Cimetière de Loyasse',
  type: 'cemetery',
  ...change,
});

describe('place form', () => {
  it('starts from the place as saved, with the coordinates as text', () => {
    expect(draftOf(LYON, null)).toEqual({
      name: 'Lyon',
      type: 'city',
      customType: '',
      enclosedBy: null,
      latitude: '45.764',
      longitude: '4.8357',
    });
    // A new place has no type until one is chosen.
    expect(blankDraft(IN_LYON)).toEqual({
      name: '',
      type: '',
      customType: '',
      enclosedBy: IN_LYON,
      latitude: '',
      longitude: '',
    });
  });

  it('reads degrees with a point or a comma, and a minus sign of either kind', () => {
    expect(parseDegrees(' 45.764 ')).toBe(45.764);
    expect(parseDegrees('45,764')).toBe(45.764);
    expect(parseDegrees('-103.3475')).toBe(-103.3475);
    expect(parseDegrees('−71.0589')).toBe(-71.0589);
    expect(parseDegrees('45° N')).toBeNull();
    expect(parseDegrees('')).toBeNull();
  });

  it('splits both coordinates pasted at once, but not a decimal comma', () => {
    expect(coordinatePair('45.764, 4.8357')).toEqual({ latitude: '45.764', longitude: '4.8357' });
    expect(coordinatePair('20.6767 -103.3475')).toEqual({
      latitude: '20.6767',
      longitude: '-103.3475',
    });
    expect(coordinatePair('45.764;4.8357')).toEqual({ latitude: '45.764', longitude: '4.8357' });
    expect(coordinatePair('45,764')).toBeNull();
    expect(coordinatePair('45.764')).toBeNull();
  });

  it('wants both coordinates or neither, each in its range', () => {
    expect(coordinatesProblem(draft({}))).toBeNull();
    expect(coordinatesProblem(draft({ latitude: '45.7699' }))).toBe('longitudeMissing');
    expect(coordinatesProblem(draft({ longitude: '4.8131' }))).toBe('latitudeMissing');
    expect(coordinatesProblem(draft({ latitude: '91', longitude: '4' }))).toBe('latitudeRange');
    expect(coordinatesProblem(draft({ latitude: 'north', longitude: '4' }))).toBe('latitudeRange');
    expect(coordinatesProblem(draft({ latitude: '45', longitude: '-180.5' }))).toBe(
      'longitudeRange',
    );
    expect(coordinatesProblem(draft({ latitude: '-90', longitude: '180' }))).toBeNull();
  });

  it('needs a name and a type, and a larger place that fits the type', () => {
    expect(draftValid(draft({}))).toBe(true);
    expect(draftValid(draft({ name: '  ' }))).toBe(false);
    expect(draftValid(draft({ type: '' }))).toBe(false);
    expect(draftValid(draft({ enclosedBy: IN_LYON }))).toBe(true);
    expect(misfit(draft({ type: 'region', enclosedBy: IN_LYON }))).toBe(true);
    expect(draftValid(draft({ type: 'region', enclosedBy: IN_LYON }))).toBe(false);
    expect(misfit(draft({ type: 'other', enclosedBy: IN_LYON }))).toBe(false);
  });

  it('sends the place trimmed, with coordinates only when both are there', () => {
    expect(
      placeRequest(
        draft({ name: ' Loyasse ', enclosedBy: IN_LYON, latitude: '45,7699', longitude: '4.8131' }),
      ),
    ).toEqual({
      name: 'Loyasse',
      type: 'cemetery',
      customType: null,
      enclosedBy: LYON.id,
      coordinates: { latitude: 45.7699, longitude: 4.8131 },
    });
    expect(placeRequest(draft({}))).toEqual({
      name: 'Cimetière de Loyasse',
      type: 'cemetery',
      customType: null,
      enclosedBy: null,
      coordinates: null,
    });
  });

  it('sends the kind of place only for other places, trimmed', () => {
    expect(placeRequest(draft({ type: 'other', customType: ' околия ' })).customType).toBe(
      'околия',
    );
    expect(placeRequest(draft({ type: 'other', customType: ' ' })).customType).toBeNull();
    // Kept while another type is tried, but not saved with it.
    expect(placeRequest(draft({ type: 'city', customType: 'околия' })).customType).toBeNull();
    expect(sameDraft(draft({ customType: 'околия' }), draft({}))).toBe(true);
    expect(
      sameDraft(draft({ type: 'other', customType: 'околия' }), draft({ type: 'other' })),
    ).toBe(false);
  });

  it('compares forms by what they would save', () => {
    expect(sameDraft(draft({ name: 'Loyasse ' }), draft({ name: 'Loyasse' }))).toBe(true);
    expect(sameDraft(draft({ enclosedBy: IN_LYON }), draft({ enclosedBy: { ...IN_LYON } }))).toBe(
      true,
    );
    expect(sameDraft(draft({ enclosedBy: IN_LYON }), draft({}))).toBe(false);
    expect(sameDraft(draft({ latitude: '1' }), draft({}))).toBe(false);
  });
});
