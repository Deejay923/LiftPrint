import { PROGRAMS, entrySlug, plannedSetsFor, programDrafts, suggestedProgram } from '../programs';
import { SEED_EXERCISES } from '../exercises';

const bySlug = new Map(SEED_EXERCISES.map((e) => [e.slug, e]));

describe('starter programs', () => {
  it('only uses exercises from the library', () => {
    for (const p of PROGRAMS) {
      for (const r of p.routines) {
        for (const e of r.exercises) {
          expect(bySlug.has(entrySlug(e)) ? entrySlug(e) : `missing: ${entrySlug(e)}`).toBe(entrySlug(e));
        }
      }
    }
  });

  it('only uses rep-logged exercises (no timed or distance ones)', () => {
    for (const p of PROGRAMS)
      for (const r of p.routines)
        for (const e of r.exercises) expect(['weight_reps', 'bodyweight_reps']).toContain(bySlug.get(entrySlug(e))!.logType ?? 'weight_reps');
  });

  it('has a why-note and unique routine names per program', () => {
    for (const p of PROGRAMS) {
      expect(p.why.length).toBeGreaterThan(80);
      const names = p.routines.map((r) => r.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('keeps every target inside 5–12: compounds 5–8, isolation 8–12', () => {
    expect(plannedSetsFor('back-squat')[0]).toMatchObject({ rep_min: 5, rep_max: 8, rest_after_s: 180 });
    expect(plannedSetsFor('barbell-row')[0]).toMatchObject({ rep_min: 5, rep_max: 8, rest_after_s: 150 });
    expect(plannedSetsFor('lateral-raise')[0]).toMatchObject({ rep_min: 8, rep_max: 12, rest_after_s: 90 });
    expect(plannedSetsFor({ slug: 'standing-calf-raise', sets: 4 })).toHaveLength(4);
    for (const p of PROGRAMS)
      for (const d of programDrafts(p))
        for (const e of d.exercises)
          for (const s of e.sets) {
            expect(s.rep_min).toBeGreaterThanOrEqual(5);
            expect(s.rep_max).toBeLessThanOrEqual(12);
          }
  });

  it('suggests a program by experience', () => {
    expect(suggestedProgram('new')).toBe('full-body');
    expect(suggestedProgram('1to3')).toBe('upper-lower');
    expect(suggestedProgram('3plus')).toBe('ppl');
    expect(suggestedProgram(null)).toBeNull();
  });
});
