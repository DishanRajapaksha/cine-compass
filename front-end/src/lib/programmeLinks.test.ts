import { programmeHref, readProgrammeLink } from './programmeLinks';

test('round-trips programme filters and encodes custom list IDs', () => {
  const link = {
    page:'schedule' as const, query:'Été & après?',
    filters:{selectedCity:'Den Haag', selectedTheaters:['cinema'], selectedSpokenLanguages:['fr'],
      selectedSubtitleLanguages:['en'], selectedSpecials:[], startDate:'2026-12-14', endDate:'2026-12-16',
      startTime:'18:00', endTime:null, finishBefore:'22:30'},
  };
  expect(readProgrammeLink(programmeHref(link))).toMatchObject(link);
  expect(readProgrammeLink(programmeHref({page:'lists', listId:'my/list & other'})))
    .toEqual({page:'lists',listId:'my/list & other',filmId:undefined});
});

test('ignores malformed dates in programme links', () => {
  const link = readProgrammeLink('#schedule?film=film&screening=abc&date=2026-02-31');
  expect(link.screeningId).toBe('abc');
  expect(link.screeningDate).toBeUndefined();
});
