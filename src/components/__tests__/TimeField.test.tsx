import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { TimeField } from '../TimeField';

const onChange = jest.fn();

function Harness({ initial }: { initial: number | null }) {
  const [seconds, setSeconds] = useState(initial);
  return (
    <TimeField
      accessibilityLabel="Time"
      seconds={seconds}
      onChangeSeconds={(s) => {
        onChange(s);
        setSeconds(s);
      }}
    />
  );
}

const field = () => screen.getByLabelText('Time');
/** A key typed at the end of what's showing. */
const type = (key: string) => fireEvent.changeText(field(), field().props.value + key);
const backspace = () => fireEvent.changeText(field(), field().props.value.slice(0, -1));

beforeEach(() => onChange.mockClear());

describe('TimeField', () => {
  it('fills from the right as digits are typed', async () => {
    await render(<Harness initial={null} />);
    await type('1');
    expect(field().props.value).toBe('0:01');
    await type('3');
    expect(field().props.value).toBe('0:13');
    await type('0');
    expect(field().props.value).toBe('1:30');
    expect(onChange).toHaveBeenLastCalledWith(90);
  });

  it('drops the last digit on backspace, down to empty', async () => {
    await render(<Harness initial={null} />);
    for (const k of '130') await type(k);
    await backspace();
    expect(field().props.value).toBe('0:13');
    await backspace();
    await backspace();
    expect(field().props.value).toBe('');
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('replaces the old time with the first digit typed', async () => {
    await render(<Harness initial={180} />);
    expect(field().props.value).toBe('3:00');
    await fireEvent(field(), 'focus');
    await type('4');
    await type('5');
    expect(field().props.value).toBe('0:45');
  });

  it('starts over when an already focused field is tapped again', async () => {
    await render(<Harness initial={180} />);
    await fireEvent(field(), 'focus');
    await type('4');
    await fireEvent(field(), 'pressIn');
    await type('5');
    expect(field().props.value).toBe('0:05');
  });

  it('works wherever the caret is', async () => {
    await render(<Harness initial={null} />);
    for (const k of '13') await type(k);
    await fireEvent.changeText(field(), '50:13'); // typed at the start
    expect(field().props.value).toBe('1:35');
  });

  it('keeps 1:90 while typing and shows 2:30 after leaving', async () => {
    await render(<Harness initial={null} />);
    for (const k of '190') await type(k);
    expect(field().props.value).toBe('1:90');
    expect(onChange).toHaveBeenLastCalledWith(150);
    await fireEvent(field(), 'blur');
    expect(field().props.value).toBe('2:30');
  });

  it('accepts a pasted 1:30', async () => {
    await render(<Harness initial={null} />);
    await fireEvent.changeText(field(), '1:30');
    expect(onChange).toHaveBeenLastCalledWith(90);
  });
});
