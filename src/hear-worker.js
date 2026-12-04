// Hear the call: an on-device speech model (Whisper base.en) turns the interviewer's audio into text, in this worker so the page never stalls.
// The library and the model download once from public servers (jsDelivr, Hugging Face) and the browser caches them. The audio never leaves this machine.
import { pipeline } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
let asr = null;
async function load() {
  const gpu = !!(navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null));
  asr = await pipeline("automatic-speech-recognition", "onnx-community/whisper-base.en", {
    device: gpu ? "webgpu" : "wasm", dtype: gpu ? { encoder_model: "fp32", decoder_model_merged: "q4" } : "q8",
    progress_callback: p => { if (p.status === "progress" && p.total) postMessage({ type: "progress", file: p.file, loaded: p.loaded, total: p.total }); } });
  await asr(new Float32Array(16000));  // warm up, so the first real question isn't the slow one
  postMessage({ type: "ready", device: gpu ? "webgpu" : "wasm" });
}
// One message at a time, in order: audio waits for the model, and a final never overtakes its own caption.
let chain = Promise.resolve();
onmessage = ({ data: m }) => { chain = chain.then(async () => {
  try {
    if (m.type === "load") await load();
    else if (m.type === "audio") { const t0 = performance.now(), r = await asr(m.audio); postMessage({ type: "text", id: m.id, final: m.final, text: (r.text || "").trim(), ms: Math.round(performance.now() - t0) }); }
  } catch (e) { postMessage({ type: "error", id: m.id, message: String(e && e.message || e) }); }
}); };
