import { describe, expect, it } from 'vitest';
import { goalPeriod, goalStart, goalStats, goalStreak, waterHabit } from '../../js/domain/daily-goals.js';

describe('daily goals', () => {
  const today = '2024-03-08';
  const week = goalPeriod(today, 'week');

  it('counts consecutive local days through the selection, leaving only today open',()=>{
    const goal={days:['2024-02-28','2024-02-29','2024-03-01','2024-03-01','2024-03-03']};
    expect(goalStreak(goal,'2024-03-02','2024-03-02')).toBe(3);
    expect(goalStreak(goal,'2024-03-02',today)).toBe(0);
    expect(goalStreak(goal,'2024-03-03',today)).toBe(1);
    expect(goalStreak(goal,'2024-03-01',today)).toBe(3);
    expect(goalStreak(goal,'2024-03-03','2024-03-02')).toBe(0);
  });

  it('uses Monday through Sunday across years, and calendar months and years', () => {
    expect(goalPeriod('2023-01-01', 'week')).toEqual({ start: '2022-12-26', end: '2023-01-01' });
    expect(goalPeriod('2024-02-11', 'month')).toEqual({ start: '2024-02-01', end: '2024-02-29' });
    expect(goalPeriod(today, 'year')).toEqual({ start: '2024-01-01', end: '2024-12-31' });
  });

  it('uses the earliest valid completion for legacy or backfilled goals', () => {
    const days = ['2024-03-07', '2024-02-30', null, '2024-03-04'];
    expect(goalStart({ days }, today)).toBe('2024-03-04');
    expect(goalStart({ startedOn: today, days }, today)).toBe('2024-03-04');
    expect(goalStart({ startedOn: 'unknown', days: ['2023-02-29'] }, today)).toBe(today);
  });

  it('excludes future, duplicate and invalid dates, and leaves today open until checked', () => {
    const days = Object.freeze(['2024-03-05', '2024-03-05', '2024-03-06', '2024-03-09', '2024-03-07x']);
    const item = Object.freeze({ startedOn: '2024-03-05', days });
    expect(goalStats(item, week, today)).toEqual({ completed: 2, missed: 1, percent: 67, pending: true });
    expect(goalStats({ ...item, days: [...days, today] }, week, today))
      .toEqual({ completed: 3, missed: 1, percent: 75, pending: false });
  });

  it('distinguishes no eligible days from an elapsed day without a check', () => {
    const item = { startedOn: today, days: [] };
    const empty = { completed: 0, missed: 0, percent: null, pending: false };
    expect(goalStats(item, week, today)).toEqual({ ...empty, pending: true });
    expect(goalStats(item, goalPeriod('2024-02-12', 'month'), today)).toEqual(empty);
    expect(goalStats(item, goalPeriod('2024-03-11', 'week'), today)).toEqual(empty);
    expect(goalStats(item, week, '2024-03-09')).toEqual({ completed: 0, missed: 1, percent: 0, pending: true });
  });

  it('counts completed calendar periods without penalizing days outside the period', () => {
    const item = { startedOn: '2023-11-17', days: ['2023-12-28', '2024-02-29', '2024-03-04', '2025-01-01'] };
    const count = (date, period) => goalStats(item, goalPeriod(date, period), '2025-01-04');
    expect(count('2024-02-18', 'month')).toEqual({ completed: 1, missed: 28, percent: 3, pending: false });
    expect(count('2024-03-10', 'week')).toEqual({ completed: 1, missed: 6, percent: 14, pending: false });
    expect(count('2024-11-03', 'week')).toEqual({ completed: 0, missed: 7, percent: 0, pending: false });
    expect(count(today, 'year')).toEqual({ completed: 2, missed: 364, percent: 1, pending: false });
  });

  it('adds drinks by day, honors the last valid target and recalculates after undo', () => {
    const entries = Object.freeze([
      { date: '2024-03-07', ml: 1000, target: 2000 },
      { date: '2024-03-05', ml: 100 },
      { date: '2024-03-06', ml: 2100 },
      { date: '2024-03-07', ml: 250, target: 1500 },
      { date: '2024-03-07', ml: 250, target: 0 },
    ]);
    const water = waterHabit(entries, 2000, today);
    expect(water).toEqual({ startedOn: '2024-03-05', days: ['2024-03-06', '2024-03-07'] });
    expect(goalStats(water, week, today)).toEqual({ completed: 2, missed: 1, percent: 67, pending: true });
    expect(waterHabit(entries.slice(0, -1), 2000, today).days).toEqual(['2024-03-06']);
  });

  it('starts on the first valid drink, leaving an untouched water goal open today', () => {
    const entries = [null, { date: '2024-02-31', ml: 500 }, ...[0, -500, 10001, '500', 0.5].map(ml => ({ date: '2024-03-06', ml }))];
    expect(waterHabit(entries, 2000, today)).toEqual({ startedOn: today, days: [] });
  });
});
