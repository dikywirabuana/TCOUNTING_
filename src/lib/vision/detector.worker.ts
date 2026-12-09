type DetectRequest = { type: "detect"; id: number; width: number; height: number; buffer: ArrayBuffer };
type WorkerModel = {
  detect: (
    source: ImageData,
    maxBoxes?: number,
    minScore?: number,
  ) => Promise<Array<{ bbox: [number, number, number, number]; class: string; score: number }>>;
};
let model: WorkerModel | null = null;

async function boot() {
  try {
    self.postMessage({ type: "state", state: "boot" });
    const tf = await import("@tensorflow/tfjs");
    const accelerated = await tf.setBackend("webgl").catch(() => false);
    if (!accelerated) await tf.setBackend("cpu");
    await tf.ready();
    self.postMessage({ type: "state", state: "loading-model" });
    const coco = await import("@tensorflow-models/coco-ssd");
    model = await coco.load({ base: "lite_mobilenet_v2" });
    self.postMessage({ type: "ready" });
  } catch (error) {
    self.postMessage({ type: "error", message: error instanceof Error ? error.message : "Model gagal dimuat" });
  }
}

self.onmessage = async (event: MessageEvent<DetectRequest>) => {
  const request = event.data;
  if (request.type !== "detect" || !model) return;
  try {
    const pixels = new ImageData(new Uint8ClampedArray(request.buffer), request.width, request.height);
    // Keep low-confidence candidates for the application-level temporal
    // filter. The COCO-SSD default of 0.5 discards small/distant motorcycles
    // in high-angle views before rider fusion and tracking can help.
    const predictions = await model.detect(pixels, 50, 0.1);
    self.postMessage({ type: "result", id: request.id, predictions });
  } catch (error) {
    self.postMessage({ type: "error", id: request.id, message: error instanceof Error ? error.message : "Inference gagal" });
  }
};

void boot();
