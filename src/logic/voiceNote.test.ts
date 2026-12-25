import { LONGEST_MS, voiceRecording } from './voiceNote';

function setup({ allowed = true } = {}) {
  let time = 0;
  let ready: (ok: boolean) => void = () => {};
  const recorder = {
    prepare: jest.fn(() => new Promise<boolean>((done) => (ready = done))),
    start: jest.fn(),
    stop: jest.fn(async () => 'file://note.m4a' as string | null),
  };
  const on = { state: jest.fn(), note: jest.fn(), problem: jest.fn() };
  const voice = voiceRecording(recorder, on, () => time);
  return { voice, recorder, on, ready: () => ready(allowed), wait: (ms: number) => (time += ms) };
}

test('hold, then release, gives a note', async () => {
  const t = setup();
  const pressed = t.voice.press();
  t.ready();
  await pressed;
  t.wait(1500);
  await t.voice.release();
  expect(t.on.note).toHaveBeenCalledWith({ uri: 'file://note.m4a', ms: 1500 });
  expect(t.voice.state()).toBe('idle');
});

test('released before the microphone is ready: nothing is recorded', async () => {
  const t = setup();
  const pressed = t.voice.press();
  await t.voice.release();
  t.ready();
  await pressed;
  expect(t.recorder.start).not.toHaveBeenCalled();
  expect(t.voice.state()).toBe('idle');
});

test('too short, cancelled and refused recordings send nothing', async () => {
  const short = setup();
  const one = short.voice.press();
  short.ready();
  await one;
  await short.voice.release();
  expect(short.on.problem).toHaveBeenCalledWith('Too short. Hold to record.');

  const gone = setup();
  const two = gone.voice.press();
  gone.ready();
  await two;
  gone.wait(2000);
  await gone.voice.cancel();
  expect(gone.recorder.stop).toHaveBeenCalled();

  const no = setup({ allowed: false });
  const three = no.voice.press();
  no.ready();
  await three;
  expect(no.on.problem).toHaveBeenCalledWith('The microphone is not allowed.');

  for (const t of [short, gone, no]) expect(t.on.note).not.toHaveBeenCalled();
});

test('a recording stops by itself at the longest length, and is kept', async () => {
  jest.useFakeTimers();
  const t = setup();
  const pressed = t.voice.press();
  t.ready();
  await pressed;
  t.wait(LONGEST_MS);
  await jest.advanceTimersByTimeAsync(LONGEST_MS);
  jest.useRealTimers();
  expect(t.on.note).toHaveBeenCalledWith({ uri: 'file://note.m4a', ms: LONGEST_MS });
  await t.voice.release();
  expect(t.on.note).toHaveBeenCalledTimes(1);
});
