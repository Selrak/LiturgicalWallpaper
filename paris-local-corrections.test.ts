import { France_Paris_Fr } from '@dist/rite-roman1969/bundles/france.paris';
import { France_Fr } from '@dist/rite-roman1969/bundles/france';
import { LiturgicalDay, Romcal } from '@src/rite-roman1969';

const { Precedences } = Romcal;
const paris = new Romcal({ localizedCalendar: France_Paris_Fr });
const france = new Romcal({ localizedCalendar: France_Fr });
const bat = 'jean_batiffol_jean_mestre_and_companions_martyrs';
const pla = 'henri_planchat_and_companions_martyrs';
const ghi = 'vladimir_ghika_priest';
const ded = 'dedication_of_the_notre_dame_de_paris_cathedral_paris_france';
const gen = 'genevieve_of_paris_virgin';
const den = 'denis_of_paris_bishop';
const leo = 'john_leonardi_priest';
const por = 'martin_de_porres_religious';
const newman = 'john_henry_newman_priest';
const louise = 'louise_de_marillac_religious';
const cache = new Map<number, Promise<LiturgicalDay[]>>();
async function days(date: string): Promise<LiturgicalDay[]> {
  const year = Number(date.slice(0, 4));
  if (!cache.has(year)) cache.set(year, paris.generateCalendar(year).then((c) => Object.values(c).flat()));
  const result = (await cache.get(year)!).filter((d) => d.date === date);
  expect(result.length).toBeGreaterThan(0);
  return result;
}

describe('Paris corrections 2026-12', () => {
  const optionalCases = [
    ['2027-05-05', bat], ['2028-05-16', ghi], ['2027-05-27', pla],
    ['2028-10-10', leo], ['2026-11-05', por],
  ];
  test.each(optionalCases)('%s offers %s as an optional memorial', async (date, id) => {
    const day = (await days(date)).find((d) => d.id === id);
    expect(day?.precedence).toBe(Precedences.OptionalMemorial_12);
    expect(day?.name).toBeTruthy();
  });
  test.each([
    ['2027-01-03', 'epiphany_of_the_lord'], ['2027-01-04', gen],
    ['2027-04-05', 'annunciation_of_the_lord'], ['2027-05-06', 'ascension_of_the_lord'],
    ['2027-05-16', 'pentecost_sunday'], ['2028-10-09', den],
    ['2026-11-03', 'marcellus_of_paris_bishop'], ['2031-09-14', 'exaltation_of_the_holy_cross'],
    ['2033-10-09', den],
  ])('%s has %s as its principal celebration', async (date, id) => {
    expect((await days(date))[0].id).toBe(id);
  });
  test.each([2021, 2027, 2038, 2044])('Genevieve is transferred once to January 4 in %s', async (year) => {
    const calendar = Object.values(await paris.generateCalendar(year)).flat();
    const matches = calendar.filter((d) => d.id === gen);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      date: year + '-01-04',
      precedence: Precedences.ProperSolemnity_PrincipalPatron_4a,
    });
    expect((await days(year + '-01-03'))[0].id).toBe('epiphany_of_the_lord');
    expect((await days(year + '-01-04'))[0].id).toBe(gen);
  });
  test('French Corpus Christi is celebrated on Sunday in 2027', async () => {
    expect((await days('2027-05-30'))[0].id).toBe('most_holy_body_and_blood_of_christ');
  });
  test('cathedral dedication is a diocesan feast on June 1 only', async () => {
    expect((await days('2027-06-01'))[0]).toMatchObject({id:ded,precedence:Precedences.ProperFeast_DedicationOfTheCathedralChurch_8b});
    expect((await days('2027-06-16')).some((d) => d.id === ded)).toBe(false);
  });
  test.each([
    ['2027-01-03', gen], ['2027-05-16', ghi], ['2028-10-09', leo],
    ['2028-10-09', newman], ['2026-11-03', por],
  ])('%s does not offer the impeded celebration %s', async (date, id) => {
    expect((await days(date)).some((d) => d.id === id)).toBe(false);
  });
  test('Newman is not automatically transferred to October 10', async () => {
    expect((await days('2028-10-10')).some((d) => d.id === newman)).toBe(false);
  });
  test.each(['2026-05-09','2028-05-09'])('Louise inherits the French May 9 date on %s', async (date) => {
    const day = (await days(date)).find((d) => d.id === louise);
    expect(day?.precedence).toBe(Precedences.OptionalMemorial_12);
    expect(day?.name).toBeTruthy();
    expect((await days(date.slice(0,4)+'-03-15')).some((d) => d.id === louise)).toBe(false);
  });
  test('Louise retains ordinary Sunday omission and is not transferred', async () => {
    const calendar = Object.values(await paris.generateCalendar(2027)).flat();
    expect(calendar.some((d) => d.id === louise)).toBe(false);
  });
  test('French calendar still offers Louise in May', async () => {
    const calendar = Object.values(await france.generateCalendar(2028)).flat();
    expect(calendar.find((d) => d.id === louise)?.date).toBe('2028-05-09');
  });
  test('unknown-date church dedication is not the default main celebration', async () => {
    expect((await days('2027-10-31'))[0].id).not.toBe('dedication_of_consecrated_churches');
  });
  test('new Paris memorials do not leak into the French national calendar', async () => {
    const definitions = await france.getAllDefinitions();
    const frenchDays = Object.values(await france.generateCalendar(2027)).flat();
    expect(frenchDays.some((d) => [bat,pla,ghi].includes(d.id))).toBe(false);
    expect(definitions).toBeDefined();
  });
});
