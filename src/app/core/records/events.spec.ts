import { BIRTH, CENSUS, DUBOIS_FAMILY, MARRIAGE, relatedTo } from '../../../testing/events';
import { IVAN, JOHN } from '../../../testing/people';
import { familyPartners, mainPeople } from './events';
import { noRelated } from '../../../testing/people';

describe('events', () => {
  it('names the family’s partners, who take part through it', () => {
    expect(familyPartners(MARRIAGE, relatedTo(MARRIAGE))).toEqual(DUBOIS_FAMILY.partners);
    // A family the user may not view has none to name.
    expect(familyPartners(MARRIAGE, noRelated())).toEqual([]);
    expect(familyPartners(BIRTH, relatedTo(BIRTH))).toEqual([]);
  });

  it('names whom an event is about: the partners, else the main people, else everyone', () => {
    expect(mainPeople(MARRIAGE, relatedTo(MARRIAGE))).toEqual(DUBOIS_FAMILY.partners);
    expect(
      mainPeople(
        { ...BIRTH, participants: [...BIRTH.participants, { person: JOHN.id, role: 'witness' }] },
        noRelated(),
      ),
    ).toEqual([IVAN.id]);
    expect(
      mainPeople(
        { family: null, participants: [{ person: JOHN.id, role: 'witness' }] },
        noRelated(),
      ),
    ).toEqual([JOHN.id]);
    expect(mainPeople(CENSUS, noRelated())).toEqual([]);
  });
});
