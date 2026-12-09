import type { FastifyBaseLogger } from 'fastify';
import { parisClock } from '../dates.ts';

export type DailyJob = { name: string; hour: number; run: () => Promise<unknown> };

/**
 * Tâches quotidiennes à l'heure de Paris (spécification de l'API), sans bibliothèque :
 * une vérification par minute lance chaque tâche une fois par jour, dès son heure passée.
 * Si l'API redémarre après l'heure, la tâche du jour est rattrapée au démarrage.
 * Les tâches sont faites pour être relancées sans effet en double.
 */
export function startDailyJobs(jobs: DailyJob[], log: FastifyBaseLogger, now = () => new Date()) {
  const lastRun = new Map<string, string>();
  const running = new Set<string>();
  const tick = () => {
    const { day, hour } = parisClock(now());
    for (const job of jobs) {
      if (hour < job.hour || lastRun.get(job.name) === day || running.has(job.name)) continue;
      running.add(job.name);
      job
        .run()
        .then((result) => {
          lastRun.set(job.name, day);
          log.info({ job: job.name, result }, 'tâche planifiée terminée');
        })
        .catch((error: unknown) =>
          log.error({ job: job.name, err: error }, 'tâche planifiée en échec'),
        )
        .finally(() => running.delete(job.name));
    }
  };
  tick();
  const timer = setInterval(tick, 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
