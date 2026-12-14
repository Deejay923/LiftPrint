import { formatMachine, kmhFrom, kmhTo, machineSettings, resistanceLabel, speedUnitFor } from '../cardio';

describe('cardio machine settings', () => {
  it('shows only the settings each machine has', () => {
    expect(machineSettings('seed:treadmill-run')).toEqual(['incline', 'speed']);
    expect(machineSettings('seed:stationary-bike')).toEqual(['resistance']);
    expect(machineSettings('seed:outdoor-run')).toEqual([]);
    expect(machineSettings('seed:barbell-bench-press')).toEqual([]);
    expect(machineSettings('custom-id')).toEqual([]);
  });

  it('calls a rower setting a damper', () => {
    expect(resistanceLabel('seed:rowing-machine')).toBe('Damper');
    expect(resistanceLabel('seed:elliptical')).toBe('Level');
  });

  it('stores km/h and shows mph with miles', () => {
    expect(speedUnitFor('mi')).toBe('mph');
    expect(speedUnitFor('km')).toBe('km/h');
    expect(kmhFrom(3, 'mi')).toBeCloseTo(4.828, 3);
    expect(kmhTo(kmhFrom(3, 'mi'), 'mi')).toBe(3);
    expect(kmhTo(10, 'km')).toBe(10);
    expect(kmhTo(kmhFrom(6.5, 'mi'), 'mi')).toBe(6.5);
  });

  it('formats a short summary', () => {
    expect(formatMachine({ incline_pct: 12, speed_kmh: kmhFrom(3, 'mi'), resistance: null }, 'seed:incline-walk', 'mi')).toBe('12% · 3 mph');
    expect(formatMachine({ incline_pct: null, speed_kmh: null, resistance: 5 }, 'seed:rowing-machine', 'km')).toBe('D5');
    expect(formatMachine({ incline_pct: null, speed_kmh: null, resistance: null }, 'seed:elliptical', 'km')).toBe('');
  });
});
