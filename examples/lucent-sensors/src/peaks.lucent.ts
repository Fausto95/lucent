/** A fixed number of readings, preserving the earliest peak on ties. */
export type Peak = { x: number; y: number; z: number; timestamp: number };

/** No queue of past readings. Every complete window produces exactly one reading. */
export function peakWindow(size: number, emit: (peak: Peak) => void): (sample: Peak) => void {
  if (!Number.isInteger(size) || size < 1 || size > 10000)
    throw new RangeError("Choose 1 to 10000 samples");
  let count = 0;
  let best: Peak | null = null;
  let maximum = -1;
  return (sample: Peak) => {
    const magnitude = Math.hypot(sample.x, sample.y, sample.z);
    if (!best || magnitude > maximum) {
      best = sample;
      maximum = magnitude;
    }
    count++;
    if (count === size) {
      const current = best;
      count = 0;
      best = null;
      maximum = -1;
      emit(current);
    }
  };
}
