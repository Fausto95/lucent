import { expect, it, vi } from "vite-plus/test";
import { cameraLifecycle } from "../../../examples/lucent-camera/src/lifecycle.ts";
import { peakWindow, type Peak } from "../../../examples/lucent-sensors/src/peaks.lucent.ts";

it("drops partial windows, preserves the first equal peak and resets before calling out", () => {
  const results: Peak[] = [];
  const receive = peakWindow(2, (p) => {
    results.push(p);
    if (results.length === 1) receive({ ...p, timestamp: 3 });
  });
  const sample = (timestamp: number, x: number) => ({ timestamp, x, y: 0, z: 0 });
  receive(sample(1, -5));
  receive(sample(2, 5));
  receive(sample(4, 4));
  receive(sample(5, 9));
  expect(results.map((p) => p.timestamp)).toEqual([1, 3]);
  for (const size of [0, -1, 1.5, NaN, Infinity, 10001])
    expect(() => peakWindow(size, () => {})).toThrow(RangeError);
});
it("closes a pending open once on disposal, without starting a queued capture", async () => {
  let finish!: () => void;
  const open = vi.fn<() => Promise<void>>(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const camera = {
    open,
    close: vi.fn<() => Promise<void>>(async () => {}),
    takePhoto: vi.fn<() => Promise<number>>(async () => 1),
  };
  const owner = cameraLifecycle(camera);
  const started = owner.resume();
  await Promise.resolve();
  await Promise.resolve();
  expect(open).toHaveBeenCalledOnce();
  const shot = owner.capture();
  const done = owner.dispose();
  finish();
  await started;
  await expect(shot).rejects.toThrow("inactive");
  await done;
  await owner.dispose();
  expect(camera.close).toHaveBeenCalledOnce();
  expect(camera.takePhoto).not.toHaveBeenCalled();
  await expect(owner.resume()).rejects.toThrow("disposed");
});
it("recovers after a failed open and drops results after interruption", async () => {
  const camera = {
    open: vi.fn<() => Promise<void>>(async () => {}).mockRejectedValueOnce(new Error("busy")),
    close: vi.fn<() => Promise<void>>(async () => {}),
    takePhoto: vi.fn<() => Promise<number>>(async () => 1),
  };
  const owner = cameraLifecycle(camera);
  await expect(owner.resume()).rejects.toThrow("busy");
  await owner.resume("front");
  const shot = owner.capture();
  await Promise.resolve();
  const stopped = owner.suspend();
  await expect(shot).rejects.toThrow("interrupted");
  await stopped;
  expect(camera.close).toHaveBeenCalledTimes(2);
  await owner.resume();
  expect(await owner.capture()).toBe(1);
  await owner.dispose();
});
