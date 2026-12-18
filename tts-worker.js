
import { KokoroTTS } from "kokoro-js";

let model, loading;
let queue = [];
let busy = false;
let finished = false;

async function load() {
    if (!loading) {
        loading = KokoroTTS.from_pretrained(
            "onnx-community/Kokoro-82M-v1.0-ONNX",
            { dtype: "q8", device: "wasm" }
        );
    }
    model = await loading;
}

async function process() {
    if (busy) return;
    busy = true;

    try {
        await load();

        while (queue.length) {
            const text = queue.shift();
            const audio = await model.generate(text, { voice: "am_fenrir" });
            self.postMessage({ type: "audio", blob: audio.toBlob() });
        }
    } catch (error) {
        self.postMessage({ type: "error", message: error.message });
    }

    busy = false;

    if (finished && !queue.length) {
        finished = false;
        self.postMessage({ type: "finished" });
    }

    if (queue.length) process();
}

self.onmessage = ({ data }) => {
    if (data.type === "load") {
        load().catch(error =>
            self.postMessage({ type: "error", message: error.message })
        );
    }

    if (data.type === "speak") {
        queue.push(data.text);
        process();
    }

    if (data.type === "finish") {
        finished = true;
        process();
    }
};
