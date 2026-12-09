import { describe, expect, it, vi } from 'vitest';
import { startDailyJobs } from './scheduler.ts';

const log = { info: vi.fn(), error: vi.fn() } as never;

describe('tâches quotidiennes', () => {
  it('lance la tâche une fois par jour, dès son heure passée à Paris, et rattrape au démarrage', async () => {
    vi.useFakeTimers();
    let now = new Date('2026-12-09T01:00:00Z'); // 2 h à Paris : trop tôt
    const run = vi.fn().mockResolvedValue(0);
    const stop = startDailyJobs([{ name: 't', hour: 3, run }], log, () => now);
    expect(run).not.toHaveBeenCalled();

    now = new Date('2026-12-09T02:00:00Z'); // 3 h
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(1);
    now = new Date('2026-12-09T10:00:00Z');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(1); // déjà faite aujourd'hui

    now = new Date('2026-12-10T05:00:00Z'); // lendemain
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(2);
    stop();

    // Redémarrage après l'heure : la tâche du jour part tout de suite.
    const late = vi.fn().mockResolvedValue(0);
    startDailyJobs([{ name: 't', hour: 3, run: late }], log, () => now)();
    expect(late).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('relance une tâche en échec à la minute suivante', async () => {
    vi.useFakeTimers();
    const now = new Date('2026-12-09T05:00:00Z');
    const run = vi.fn().mockRejectedValueOnce(new Error('base indisponible')).mockResolvedValue(0);
    const stop = startDailyJobs([{ name: 't', hour: 3, run }], log, () => now);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(2);
    stop();
    vi.useRealTimers();
  });
});
