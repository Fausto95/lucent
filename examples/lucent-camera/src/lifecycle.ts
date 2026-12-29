/** Serializes one screen's ownership of the example's single camera. */
export function cameraLifecycle<T>(camera: {
  open(facing: "front" | "back"): Promise<void>;
  close(): Promise<void>;
  takePhoto(): Promise<T>;
}) {
  let generation = 0;
  let disposed = false;
  let active = false;
  let tail = Promise.resolve();
  function enqueue<R>(run: () => Promise<R>): Promise<R> {
    const result = tail.then(run);
    tail = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  async function stop() {
    if (!active) return;
    await camera.close();
    active = false;
  }
  function suspend() {
    generation++;
    return enqueue(stop);
  }
  return {
    resume(facing: "front" | "back" = "back") {
      if (disposed) return Promise.reject(new Error("Camera owner disposed"));
      const ticket = ++generation;
      return enqueue(async () => {
        if (ticket !== generation) return;
        await stop();
        if (ticket !== generation) return;
        active = true;
        try {
          await camera.open(facing);
        } catch (e) {
          await stop();
          throw e;
        }
        if (ticket !== generation) await stop();
      });
    },
    suspend,
    capture() {
      const ticket = generation;
      return enqueue(async () => {
        if (!active || disposed || ticket !== generation) throw new Error("Camera inactive");
        const photo = await camera.takePhoto();
        if (disposed || ticket !== generation) throw new Error("Camera interrupted");
        return photo;
      });
    },
    dispose() {
      disposed = true;
      return suspend();
    },
  };
}
