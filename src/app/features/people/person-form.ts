import { NameType, Person, PersonName, PersonRequest, Sex } from '../../core/records/records';

/** The parts of a name the form edits, as typed. */
export const NAME_PARTS = ['given', 'surname', 'nickname', 'prefix', 'suffix'] as const;
export type NamePart = (typeof NAME_PARTS)[number];

/** A name in the form: each part as typed (empty for none), and a key that follows it as it moves. */
export type DraftName = { readonly key: number; readonly type: NameType } & Readonly<
  Record<NamePart, string>
>;

/** What the person form holds. */
export interface PersonDraft {
  readonly names: readonly DraftName[];
  readonly sex: Sex;
  readonly notes: string;
}

let nextKey = 0;

export function blankName(): DraftName {
  return {
    key: nextKey++,
    type: 'birth',
    given: '',
    surname: '',
    nickname: '',
    prefix: '',
    suffix: '',
  };
}

/** A new person's form: one empty name to start with. */
export function blankDraft(): PersonDraft {
  return { names: [blankName()], sex: 'unknown', notes: '' };
}

/** The form of a person as saved. */
export function draftOf(person: Person): PersonDraft {
  return {
    names: person.names.map((name) => ({
      key: nextKey++,
      type: name.type,
      given: name.given ?? '',
      surname: name.surname ?? '',
      nickname: name.nickname ?? '',
      prefix: name.prefix ?? '',
      suffix: name.suffix ?? '',
    })),
    sex: person.sex,
    notes: person.notes ?? '',
  };
}

/** A name needs a given name or a surname. */
export function nameValid(name: DraftName): boolean {
  return name.given.trim() !== '' || name.surname.trim() !== '';
}

/** What `POST /people` and `PUT /people/{id}` take: parts trimmed, empty ones left out. */
export function personRequest(draft: PersonDraft): PersonRequest {
  return {
    names: draft.names.map((name) => {
      const saved: PersonName = { type: name.type };
      for (const part of NAME_PARTS) {
        const value = name[part].trim();
        if (value) {
          saved[part] = value;
        }
      }
      return saved;
    }),
    sex: draft.sex,
    notes: draft.notes.trim() || null,
  };
}

/** Whether two forms would save the same person. */
export function sameDraft(a: PersonDraft, b: PersonDraft): boolean {
  return JSON.stringify(personRequest(a)) === JSON.stringify(personRequest(b));
}
