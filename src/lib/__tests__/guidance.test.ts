import { firstTimeGuidance } from '../guidance';

const base = { log_type: 'weight_reps' as const, load_type: 'total' as const, equipment: 'barbell', compound: true };

describe('first-time guidance', () => {
  it('starts compound barbell lifts with the bar and uses the target reps', () => {
    const g = firstTimeGuidance(base, { min: 6, max: 10 })!;
    expect(g).toContain('just the bar');
    expect(g).toContain('6–10 reps');
  });

  it('words isolation moves differently and falls back to 8–12', () => {
    const g = firstTimeGuidance({ ...base, compound: false, equipment: 'cable' }, null)!;
    expect(g).not.toContain('bar');
    expect(g).toContain('8–12');
  });

  it('has its own wording for bodyweight and assisted moves', () => {
    expect(firstTimeGuidance({ ...base, log_type: 'bodyweight_reps', load_type: 'bodyweight_plus' }, null)).toContain('body weight');
    expect(firstTimeGuidance({ ...base, load_type: 'assisted' }, { min: 8, max: 8 })).toContain('assistance so 8 reps');
  });

  it('says nothing for timed or distance work', () => {
    expect(firstTimeGuidance({ ...base, log_type: 'duration' }, null)).toBeNull();
    expect(firstTimeGuidance({ ...base, log_type: 'distance_duration' }, null)).toBeNull();
  });

  it('never invents a starting weight', () => {
    for (const g of [firstTimeGuidance(base, null), firstTimeGuidance({ ...base, compound: false }, null)]) {
      expect(g).not.toMatch(/\d+\s?(kg|lb)/);
    }
  });
});
