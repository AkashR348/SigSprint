import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { WhenField } from './WhenField';

jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: ({ mode, display, minimumDate, onValueChange }: { mode: string; display: string; minimumDate?: Date; onValueChange: (event: object, date: Date) => void }) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`phone picker, ${mode}, ${display}, from ${minimumDate?.getDate()}`}
        onPress={() => onValueChange({}, new Date(2027, 0, 11))}
      />
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

const onChange = jest.fn();
const opens = new Date(2026, 11, 30);
const field = (action: 'Choose' | 'Change') => (
  <WhenField mode="date" label="Exam date" icon="calendar" text="Pick your exam date" spoken="not chosen" value={opens} min={new Date(2026, 11, 1)} action={action} onChange={onChange} />
);

beforeEach(() => jest.clearAllMocks());

test('on iOS the row opens the picker in the page, and what it shows becomes the choice', async () => {
  await render(field('Choose'));
  expect(screen.queryByRole('button', { name: /^phone picker/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Exam date, not chosen. Choose' }));
  // The picker opens on a date, so that date is chosen rather than only looking chosen.
  expect(onChange).toHaveBeenCalledWith(opens);
  await fireEvent.press(screen.getByRole('button', { name: 'phone picker, date, inline, from 1' }));
  expect(onChange).toHaveBeenLastCalledWith(new Date(2027, 0, 11));
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByRole('button', { name: /^phone picker/ })).toBeNull();
});

test('opening a field that already has a value changes nothing until a date is picked', async () => {
  await render(field('Change'));
  await fireEvent.press(screen.getByRole('button', { name: 'Exam date, not chosen. Change' }));
  expect(onChange).not.toHaveBeenCalled();
});

test("on Android the row opens the phone's dialog with the value and limits, and a pick comes back", async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  await render(field('Choose'));
  await fireEvent.press(screen.getByRole('button', { name: 'Exam date, not chosen. Choose' }));
  expect(screen.queryByRole('button', { name: /^phone picker/ })).toBeNull();
  const open = jest.mocked(DateTimePickerAndroid.open);
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ value: opens, mode: 'date', minimumDate: new Date(2026, 11, 1) }));
  // Dismissing the dialog picks nothing.
  expect(onChange).not.toHaveBeenCalled();
  open.mock.calls[0][0].onValueChange?.({ nativeEvent: { timestamp: 0, utcOffset: 0 } }, new Date(2027, 0, 11));
  expect(onChange).toHaveBeenCalledWith(new Date(2027, 0, 11));
  os.restore();
});
