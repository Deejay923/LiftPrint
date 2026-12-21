import { MOVEMENTS, seedExerciseId, type Movement } from '@/data/exercises';
import { chipState, findWay, initialValues, NONE, pick, shownAxes, valuesOf } from '../wayChooser';

const mv = (name: string): Movement => MOVEMENTS.find((m) => m.name === name)!;
const slugOf = (m: Movement, values: Record<string, string>) => findWay(m, m.options, values)?.slug;

describe('initialValues', () => {
  it('opens on the first way when nothing was done', () => {
    const m = mv('Row');
    expect(slugOf(m, initialValues(m, m.options, {}))).toBe(m.options[0].slug);
  });

  it('opens on the last-done way among the ways', () => {
    const m = mv('Row');
    const lastDone = new Map([
      [seedExerciseId('dumbbell-row'), 100],
      [seedExerciseId('t-bar-row'), 200],
    ]);
    expect(slugOf(m, initialValues(m, m.options, {}, lastDone))).toBe('t-bar-row');
  });

  it('applies a preset (a scoped "cable row") on top of the last-done way', () => {
    const m = mv('Row');
    const cable = m.options.filter((o) => o.values.equipment === 'Cable');
    expect(cable.map((o) => o.slug).sort()).toEqual(['seated-cable-row', 'single-arm-cable-row', 'wide-grip-seated-row']);
    const lastDone = new Map([[seedExerciseId('barbell-row'), 100]]); // outside the scope
    const v = initialValues(m, cable, { equipment: 'Cable' }, lastDone);
    expect(v.equipment).toBe('Cable');
    expect(cable.map((o) => o.slug)).toContain(slugOf(m, v));
  });

  it('keeps a preset the last-done way does not have', () => {
    const m = mv('Row');
    const cable = m.options.filter((o) => o.values.equipment === 'Cable');
    const lastDone = new Map([[seedExerciseId('seated-cable-row'), 100]]);
    expect(slugOf(m, initialValues(m, cable, { arms: 'One arm' }, lastDone))).toBe('single-arm-cable-row');
  });
});

describe('shownAxes', () => {
  it('hides the axes a scoped row has settled', () => {
    const m = mv('Row');
    const cable = m.options.filter((o) => o.values.equipment === 'Cable');
    expect(shownAxes(m, cable).map((a) => a.id)).toEqual(['arms', 'grip']);
  });

  it('shows one axis for a one-axis movement, like the old chip', () => {
    const m = mv('Squat');
    expect(shownAxes(m, m.options).map((a) => a.id)).toEqual(['equipment']);
  });
});

describe('chipState', () => {
  it('marks selected, available and greyed chips', () => {
    const m = mv('Biceps curl');
    const v = valuesOf(m, m.options.find((o) => o.slug === 'hammer-curl')!);
    const grip = chipState(m, m.options, v).find((a) => a.axis.id === 'grip')!;
    expect(grip.chips.map((c) => [c.value, c.state])).toEqual([
      ['Standard', 'available'],
      ['Hammer', 'selected'],
    ]);
    const eq = chipState(m, m.options, v).find((a) => a.axis.id === 'equipment')!;
    const state = Object.fromEntries(eq.chips.map((c) => [c.value, c.state]));
    expect(state).toMatchObject({ Dumbbell: 'selected', Cable: 'available', Barbell: 'greyed' });
  });

  it('shows an absent value as a chip labelled with the base, else "Standard"', () => {
    const row = mv('Row');
    const grip = chipState(row, row.options, valuesOf(row, row.options[0])).find((a) => a.axis.id === 'grip')!;
    expect(grip.chips[0]).toMatchObject({ value: NONE, label: 'Standard', state: 'selected' });
    const pre = mv('Preacher curl');
    const g = chipState(pre, pre.options, valuesOf(pre, pre.options[0])).find((a) => a.axis.id === 'grip')!;
    expect(g.chips.map((c) => c.label)).toEqual(['Standard', 'Hammer']);
  });

  it('never gives two chips of one axis the same label', () => {
    for (const m of MOVEMENTS) {
      for (const a of chipState(m, m.options, valuesOf(m, m.options[0]))) {
        const labels = a.chips.map((c) => c.label);
        expect({ m: m.name, axis: a.axis.id, labels: new Set(labels).size }).toEqual({ m: m.name, axis: a.axis.id, labels: labels.length });
      }
    }
  });
});

describe('normalised values', () => {
  it('give every way of a movement its own combination', () => {
    for (const m of MOVEMENTS) {
      const keys = m.options.map((w) => JSON.stringify(valuesOf(m, w)));
      expect({ m: m.name, n: new Set(keys).size }).toEqual({ m: m.name, n: keys.length });
    }
  });
});

describe('pick', () => {
  it('moves to the nearest way when the combination does not exist (Hammer on Barbell → no barbell hammer)', () => {
    const m = mv('Biceps curl');
    const barbell = valuesOf(m, m.options.find((o) => o.slug === 'barbell-curl')!);
    const next = pick(m, m.options, barbell, 'grip', 'Hammer');
    expect(next.grip).toBe('Hammer');
    // Earlier axis wins the tie between Dumbbell and Cable hammer: Dumbbell comes first.
    expect(slugOf(m, next)).toBe('hammer-curl');
  });

  it('Biceps curl: Hammer → Barbell moves to the nearest barbell way', () => {
    const m = mv('Biceps curl');
    const hammer = valuesOf(m, m.options.find((o) => o.slug === 'hammer-curl')!);
    const next = pick(m, m.options, hammer, 'equipment', 'Barbell');
    expect(next.equipment).toBe('Barbell');
    expect(slugOf(m, next)).toBe('barbell-curl');
  });

  it('keeps the other chips when the combination exists', () => {
    const m = mv('Vertical pull');
    const v = valuesOf(m, m.options.find((o) => o.slug === 'lat-pulldown')!);
    expect(slugOf(m, pick(m, m.options, v, 'arms', 'One arm'))).toBe('single-arm-lat-pulldown');
  });

  it('Leg press: One leg keeps the machine when it can', () => {
    const m = mv('Leg press');
    const v = valuesOf(m, m.options.find((o) => o.slug === 'leg-press')!);
    expect(slugOf(m, pick(m, m.options, v, 'legs', 'One leg'))).toBe('single-leg-press');
    const hack = valuesOf(m, m.options.find((o) => o.slug === 'hack-squat')!);
    expect(slugOf(m, pick(m, m.options, hack, 'legs', 'One leg'))).toBe('single-leg-press');
  });

  it('always returns the values of an existing way', () => {
    for (const m of MOVEMENTS) {
      for (const way of m.options) {
        const v = valuesOf(m, way);
        for (const a of shownAxes(m, m.options)) {
          for (const chip of chipState(m, m.options, v).find((x) => x.axis.id === a.id)!.chips) {
            expect(findWay(m, m.options, pick(m, m.options, v, a.id, chip.value))).not.toBeNull();
          }
        }
      }
    }
  });
});
