import { swipeOutcome } from '../daySwipe';

const W = 400; // 25% = 100 px

describe('swipeOutcome', () => {
  it('a long slow drag right goes to the previous day, left to the next', () => {
    expect(swipeOutcome(120, 50, W)).toBe('prev');
    expect(swipeOutcome(-120, -50, W)).toBe('next');
  });

  it('a short slow drag does nothing', () => {
    expect(swipeOutcome(80, 100, W)).toBe('cancel');
    expect(swipeOutcome(-99, 0, W)).toBe('cancel');
  });

  it('a fast short flick changes the day once it has travelled 40 px', () => {
    expect(swipeOutcome(45, 900, W)).toBe('prev');
    expect(swipeOutcome(-45, -900, W)).toBe('next');
    expect(swipeOutcome(30, 900, W)).toBe('cancel');
  });

  it('flicking back the other way at the end of a long drag cancels it', () => {
    expect(swipeOutcome(150, -800, W)).toBe('cancel');
    expect(swipeOutcome(-150, 800, W)).toBe('cancel');
  });

  it('a gentle backwards drift at the end of a long drag still counts', () => {
    expect(swipeOutcome(150, -100, W)).toBe('prev');
  });
});
