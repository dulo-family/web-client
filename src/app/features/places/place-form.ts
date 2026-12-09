import { canLieIn } from '../../core/records/places';
import {
  LATITUDE_MAX,
  LONGITUDE_MAX,
  Place,
  PLACE_CUSTOM_TYPE_MAX_LENGTH,
  PlaceRequest,
  PlaceType,
  Related,
} from '../../core/records/records';
import { PickerOption } from '../../ui/record-picker/record-picker';

/**
 * The place a place lies in, as the picker shows it, with its type for the ladder, and where it
 * lies itself, to describe it in whichever language is active.
 */
export interface EnclosingPlace extends PickerOption {
  readonly type: PlaceType;
  readonly enclosedBy?: string | null;
  readonly related: Related;
}

/** What the place form holds: each field as typed, the type empty until one is chosen. */
export interface PlaceDraft {
  readonly name: string;
  readonly type: PlaceType | '';
  /** What kind of place it is, for the type `other`; kept while another type is tried. */
  readonly customType: string;
  readonly enclosedBy: EnclosingPlace | null;
  readonly latitude: string;
  readonly longitude: string;
}

/** What is wrong with the coordinates; null when nothing is. */
export type CoordinatesProblem =
  'latitudeMissing' | 'longitudeMissing' | 'latitudeRange' | 'longitudeRange' | null;

/** What keeps the form from being saved. */
export interface PlaceProblems {
  readonly name: boolean;
  readonly type: boolean;
  readonly coordinates: CoordinatesProblem;
  /** The place it lies in is of a type it can't lie in. */
  readonly enclosedBy: boolean;
}

export function blankDraft(enclosedBy: EnclosingPlace | null = null): PlaceDraft {
  return { name: '', type: '', customType: '', enclosedBy, latitude: '', longitude: '' };
}

/** The form of a place as saved; `enclosedBy` is the place it lies in, as the picker shows it. */
export function draftOf(place: Place, enclosedBy: EnclosingPlace | null): PlaceDraft {
  return {
    name: place.name,
    type: place.type,
    customType: place.customType ?? '',
    enclosedBy,
    latitude: place.coordinates ? String(place.coordinates.latitude) : '',
    longitude: place.coordinates ? String(place.coordinates.longitude) : '',
  };
}

/** A number of degrees as typed: a minus sign, a decimal point or comma; null when it isn't one. */
export function parseDegrees(text: string): number | null {
  const normalized = text.trim().replace('−', '-').replace(',', '.');
  return /^[-+]?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : null;
}

const DEGREES = String.raw`[-+−]?\d+(?:\.\d+)?`;
/** Both coordinates at once, as maps copy them: "45.764, 4.8357", "45.764 4.8357". */
const PAIR = new RegExp(String.raw`^\s*(${DEGREES})\s*(?:[,;]\s*|\s+)(${DEGREES})\s*$`);

/**
 * Both coordinates in one text, when it holds a pair; null otherwise. A lone "45,764" (a decimal
 * comma) is one number, not two: a pair has a decimal point, a space or a semicolon.
 */
export function coordinatePair(text: string): { latitude: string; longitude: string } | null {
  if (!/[.\s;]/.test(text.trim())) {
    return null;
  }
  const match = PAIR.exec(text);
  return match ? { latitude: match[1], longitude: match[2] } : null;
}

export function coordinatesProblem(draft: PlaceDraft): CoordinatesProblem {
  const latitude = draft.latitude.trim();
  const longitude = draft.longitude.trim();
  if (latitude && !longitude) {
    return 'longitudeMissing';
  }
  if (longitude && !latitude) {
    return 'latitudeMissing';
  }
  if (latitude) {
    const value = parseDegrees(latitude);
    if (value === null || Math.abs(value) > LATITUDE_MAX) {
      return 'latitudeRange';
    }
    const east = parseDegrees(longitude);
    if (east === null || Math.abs(east) > LONGITUDE_MAX) {
      return 'longitudeRange';
    }
  }
  return null;
}

/** Whether the type can't lie in the place chosen for it. */
export function misfit(draft: PlaceDraft): boolean {
  return Boolean(draft.type && draft.enclosedBy && !canLieIn(draft.type, draft.enclosedBy.type));
}

export function placeProblems(draft: PlaceDraft): PlaceProblems {
  return {
    name: draft.name.trim() === '',
    type: draft.type === '',
    coordinates: coordinatesProblem(draft),
    enclosedBy: misfit(draft),
  };
}

export function draftValid(draft: PlaceDraft): boolean {
  const problems = placeProblems(draft);
  return !problems.name && !problems.type && !problems.coordinates && !problems.enclosedBy;
}

/** What `POST /places` and `PUT /places/{id}` take; call it only for a valid draft. */
export function placeRequest(draft: PlaceDraft): PlaceRequest {
  const latitude = parseDegrees(draft.latitude);
  const longitude = parseDegrees(draft.longitude);
  return {
    name: draft.name.trim(),
    type: draft.type || 'other',
    customType: customTypeOf(draft),
    enclosedBy: draft.enclosedBy?.id ?? null,
    coordinates: latitude !== null && longitude !== null ? { latitude, longitude } : null,
  };
}

/** Whether two forms would save the same place. */
export function sameDraft(a: PlaceDraft, b: PlaceDraft): boolean {
  return (
    a.name.trim() === b.name.trim() &&
    a.type === b.type &&
    customTypeOf(a) === customTypeOf(b) &&
    (a.enclosedBy?.id ?? null) === (b.enclosedBy?.id ?? null) &&
    a.latitude.trim() === b.latitude.trim() &&
    a.longitude.trim() === b.longitude.trim()
  );
}

/** The kind of place the form saves: only for other places, trimmed, null when blank. */
function customTypeOf(draft: PlaceDraft): string | null {
  const custom = draft.customType.trim().slice(0, PLACE_CUSTOM_TYPE_MAX_LENGTH);
  return draft.type === 'other' && custom ? custom : null;
}
