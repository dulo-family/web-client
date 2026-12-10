import { Event, Related } from './records';

/**
 * The partners of the event's family, who take part through it (a marriage, a divorce); none when
 * it has no family, or the user may not view it.
 */
export function familyPartners(event: Pick<Event, 'family'>, related: Related): readonly string[] {
  return event.family ? (related.families[event.family]?.partners ?? []) : [];
}

/**
 * The people an event is about, as lists name it: the family's partners for a family event, else
 * its main people, else everyone named in it.
 */
export function mainPeople(
  event: Pick<Event, 'family' | 'participants'>,
  related: Related,
): readonly string[] {
  const partners = familyPartners(event, related);
  if (partners.length > 0) {
    return partners;
  }
  const principals = event.participants.filter((p) => p.role === 'principal');
  return (principals.length > 0 ? principals : event.participants).map((p) => p.person);
}
