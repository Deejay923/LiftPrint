import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { PhotosSection } from '@/components/ProgressSections';
import { saveWeighIn } from '@/db/bodyweight';
import { addPhoto, getPhoto, listPhotos } from '@/db/progressPhotos';
import { migrateDb } from '@/db/schema';
import { saveSettings } from '@/db/settings';
import type { Db } from '@/db/types';
import { addDays, toLocalDate } from '@/lib/dates';
import { SettingsProvider } from '@/state/SettingsContext';
import { UndoProvider } from '@/state/UndoContext';
import { createTestDb } from '@/test/nodeDb';

import Compare from '../photos/compare';
import PhotoScreen from '../photos/[id]';
import Photos from '../photos/index';

let mockDb: Db;
/** File names (progress-photos/<id>.jpg) that "exist on the phone". */
const mockOnPhone = new Set<string>();
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn() };
let mockParams: Record<string, string> = {};
const mockPick = jest.fn();
const mockSave = jest.fn();
const mockDeleteFile = jest.fn();

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));
jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc', cache: 'cache' },
  Directory: jest.fn(),
  File: class {
    name: string;
    constructor(_dir: unknown, name: string) {
      this.name = name;
    }
    get exists() {
      return mockOnPhone.has(this.name);
    }
    get uri() {
      return `file:///doc/${this.name}`;
    }
    delete() {}
  },
}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }));
jest.mock('@/lib/progressPhotos', () => ({
  ...jest.requireActual<object>('@/lib/progressPhotos'),
  pickProgressImage: (...a: unknown[]) => mockPick(...a),
  saveProgressImage: (...a: unknown[]) => mockSave(...a),
  deleteProgressPhotoFile: (...a: unknown[]) => mockDeleteFile(...a),
}));

const today = toLocalDate();
const add = (id: string, date: string, pose?: string, present = true) => {
  if (present) mockOnPhone.add(`progress-photos/${id}.jpg`);
  return addPhoto(mockDb, { id, date, file: `progress-photos/${id}.jpg`, pose });
};

async function show(ui: React.ReactElement) {
  await render(
    <SettingsProvider>
      <UndoProvider>
        {ui}
        <DialogHost />
      </UndoProvider>
    </SettingsProvider>,
  );
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  mockOnPhone.clear();
  mockParams = {};
  jest.clearAllMocks();
});
afterEach(async () => {
  await act(async () => resetDialogs());
});

describe('Photos grid', () => {
  it('shows an empty state with no photos', async () => {
    await show(<Photos />);
    expect(await screen.findByText('No photos yet')).toBeTruthy();
    expect(screen.queryByTestId('photos-compare')).toBeNull();
  });

  it('lists photos newest first, with the pose, and says when a file is not on this phone', async () => {
    await add('a', addDays(today, -30), 'front');
    await add('b', addDays(today, -2), undefined, false);
    await show(<Photos />);
    expect(await screen.findByTestId('photo-a')).toHaveTextContent(/Front/);
    expect(screen.getByTestId('photo-b')).toHaveTextContent(/Not on this phone/);
    expect(screen.getByTestId('photos-compare')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('photo-a'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/photos/[id]', params: { id: 'a' } });
  });

  it('adds a photo from the gallery with a pose, dated today', async () => {
    mockPick.mockResolvedValue('file:///cache/picked.jpg');
    mockSave.mockImplementation(async (_uri: string, id: string) => `progress-photos/${id}.jpg`);
    await show(<Photos />);
    await fireEvent.press(await screen.findByTestId('photos-add'));
    await fireEvent.press(screen.getByRole('button', { name: 'Choose from gallery' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Side' }));
    await screen.findByTestId(/^photo-/);
    const rows = await listPhotos(mockDb);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ date: today, pose: 'side' });
    expect(mockPick).toHaveBeenCalledWith('library');
    expect(rows[0].file).toBe(`progress-photos/${rows[0].id}.jpg`);
  });

  it('adds a photo with no pose, and adds nothing if the picker is cancelled', async () => {
    mockPick.mockResolvedValueOnce(null);
    await show(<Photos />);
    await fireEvent.press(await screen.findByTestId('photos-add'));
    await fireEvent.press(screen.getByRole('button', { name: 'Take a photo' }));
    expect(await listPhotos(mockDb)).toEqual([]);
    expect(screen.queryByRole('button', { name: 'No pose' })).toBeNull();

    mockPick.mockResolvedValueOnce('file:///cache/p.jpg');
    mockSave.mockImplementation(async (_uri: string, id: string) => `progress-photos/${id}.jpg`);
    await fireEvent.press(screen.getByTestId('photos-add'));
    await fireEvent.press(screen.getByRole('button', { name: 'Take a photo' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'No pose' }));
    await screen.findByTestId(/^photo-/);
    expect((await listPhotos(mockDb))[0].pose).toBeNull();
  });

  it('deletes the new file when the row cannot be saved', async () => {
    mockPick.mockResolvedValue('file:///cache/p.jpg');
    mockSave.mockResolvedValue('progress-photos/zzz.jpg');
    await mockDb.execAsync(`CREATE TRIGGER no_photos BEFORE INSERT ON progress_photos BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
    await show(<Photos />);
    await fireEvent.press(await screen.findByTestId('photos-add'));
    await fireEvent.press(screen.getByRole('button', { name: 'Choose from gallery' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'No pose' }));
    expect(await screen.findByText("Couldn't add the photo")).toBeTruthy();
    expect(mockDeleteFile).toHaveBeenCalledWith('progress-photos/zzz.jpg');
  });
});

describe('Photo screen', () => {
  it('shows the placeholder when the file is missing, and saves a new date, pose and note', async () => {
    await add('a', addDays(today, -10), undefined, false);
    mockParams = { id: 'a' };
    await show(<PhotoScreen />);
    expect(await screen.findByTestId('photo-full-missing')).toHaveTextContent(/This photo isn't on this phone/);
    expect(screen.getByTestId('photo-save')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('photo-pose-back'));
    await fireEvent.changeText(screen.getByTestId('photo-note'), 'after the cut');
    await fireEvent.press(screen.getByTestId('date-prev'));
    await fireEvent.press(screen.getByTestId('photo-save'));
    expect(await getPhoto(mockDb, 'a')).toMatchObject({ pose: 'back', note: 'after the cut', date: addDays(today, -11) });
  });

  it('deletes after a confirm, and Undo brings the row back', async () => {
    await add('a', addDays(today, -10), 'front');
    mockParams = { id: 'a' };
    await show(<PhotoScreen />);
    await fireEvent.press(await screen.findByTestId('photo-delete'));
    await fireEvent.press(screen.getByTestId('dialog-destructive'));
    expect(await listPhotos(mockDb)).toEqual([]);
    expect(mockRouter.back).toHaveBeenCalled();
    await fireEvent.press(await screen.findByTestId('undo'));
    expect(await listPhotos(mockDb)).toHaveLength(1);
    expect((await getPhoto(mockDb, 'a'))!.pose).toBe('front');
  });

  it('says so when the photo no longer exists', async () => {
    mockParams = { id: 'gone' };
    await show(<PhotoScreen />);
    expect(await screen.findByText('This photo no longer exists.')).toBeTruthy();
  });
});

describe('Compare', () => {
  it('opens on the oldest and newest photo of the same pose', async () => {
    await add('f1', '2026-01-01', 'front');
    await add('s1', '2026-02-01', 'side');
    await add('f2', '2026-03-01', 'front');
    await show(<Compare />);
    expect(await screen.findByTestId('compare-pair')).toBeTruthy();
    expect(screen.getByTestId('compare-date-left')).toHaveTextContent(/2026|Jan/);
    expect(screen.getByTestId('compare-summary')).toHaveTextContent(/59 days apart/);
    expect(screen.getByTestId('compare-summary')).toHaveTextContent(/No weight average/);
  });

  it('lets you pick other photos, and shows the 7-day average weights when there are enough', async () => {
    await saveSettings(mockDb, { unit: 'kg' });
    await add('a', addDays(today, -40));
    await add('b', addDays(today, -20));
    await add('c', today);
    // Two weigh-ins in the 7 days to each photo date and in the 14 days before those.
    for (const [offset, kg] of [[-40, 90], [-41, 90], [-50, 90], [-51, 90], [0, 85], [-1, 85], [-8, 86], [-9, 86]] as const) {
      await saveWeighIn(mockDb, addDays(today, offset), kg, kg, 'kg');
    }
    await show(<Compare />);
    await screen.findByTestId('compare-pair');
    expect(screen.getByTestId('compare-weights')).toHaveTextContent(/90\.0 kg → 85\.0 kg \(−5\.0 kg\)/);
    await fireEvent.press(screen.getByTestId('compare-pick-left-b'));
    expect(screen.getByTestId('compare-summary')).toHaveTextContent(/20 days apart/);
  });

  it('asks for a second photo', async () => {
    await add('a', today);
    await show(<Compare />);
    expect(await screen.findByText('Add one more photo')).toBeTruthy();
  });
});

describe('Progress photos section', () => {
  it('invites a first photo and states the privacy note', async () => {
    const onAdd = jest.fn();
    await render(<PhotosSection count={0} newest={null} onAdd={onAdd} />);
    expect(screen.getByText(/No photos yet/)).toBeTruthy();
    expect(screen.getByText(/Photos stay on this phone/)).toBeTruthy();
    expect(screen.queryByTestId('progress-photos-all')).toBeNull();
    await fireEvent.press(screen.getByTestId('progress-photo-add'));
    expect(onAdd).toHaveBeenCalled();
  });

  it('shows the newest photo and links to all of them', async () => {
    const newest = { id: 'n', date: today, file: 'progress-photos/n.jpg', pose: 'side', note: null };
    await render(<PhotosSection count={3} newest={newest} onAdd={jest.fn()} />);
    expect(screen.getByTestId('progress-photo-newest')).toHaveTextContent(/Side · 3 photos/);
    await fireEvent.press(screen.getByTestId('progress-photos-all'));
    expect(mockRouter.push).toHaveBeenCalledWith('/photos');
  });
});
