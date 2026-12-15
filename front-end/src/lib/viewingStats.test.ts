import { newViewing } from './viewingDiary';
import { stepViewingPeriod, viewingActivity, viewingSummary } from './viewingStats';

const visit = (date: string) => ({...newViewing(), title:'Perfect Days', date});

test('weeks cross year boundaries and monthly bars count just the days within that month', () => {
  const visits = ['2025-12-28','2025-12-29','2026-01-01','2026-01-04','2026-01-05'].map(visit);
  const week = viewingActivity(visits, 'Week', '2026-01-01');
  expect(week.selected).toEqual(visits.slice(1,4));
  expect(week.buckets.map(bucket => bucket.visits)).toEqual([1,0,0,1,0,0,1]);
  const january = viewingActivity(visits, 'Month', '2026-01-01');
  expect(january.buckets.map(bucket => bucket.visits)).toEqual([2,1,0,0,0]);
  expect(stepViewingPeriod('Month','2026-01-31',-1)).toBe('2025-12-01');
  expect(stepViewingPeriod('Day','2024-02-28',1)).toBe('2024-02-29');
});

test('repeat visits and missing metadata do not inflate film counts or dilute averages', () => {
  const first = {...visit('2026-02-14'), rating:4.5, runtime:123, languages:'en,en-GB'};
  expect(viewingSummary([first, visit(first.date)])).toMatchObject({
    visits:2, cinemaDays:1, films:1, doubleBills:1, runtime:123, withRuntime:1,
    averageRating:4.5, rated:1, languages:[['English',1]],
  });
});
