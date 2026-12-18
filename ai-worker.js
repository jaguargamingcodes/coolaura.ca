
import { pipeline, TextStreamer } from "transformers-v4";

const MODEL = "onnx-community/LFM2.5-350M-ONNX";

let modelPromise, busy = false;
const progressMap = new Map();

function report(message, level = "info") {
    self.postMessage({ type: "log", level, message });
}

function progress(p) {
    const file = p.file || p.name || "Model";
    const percent = typeof p.progress === "number"
        ? Math.floor(p.progress)
        : p.total > 0 ? Math.floor(p.loaded / p.total * 100) : null;

    if (percent !== null && progressMap.get(file) !== percent) {
        progressMap.set(file, percent);
        report(`${file}: ${percent}%`);
    } else if (p.status) report(`${p.status}: ${file}`);
}

async function createModel(device) {
    report(`Loading ${MODEL} with ${device.toUpperCase()}.`);
    return pipeline("text-generation", MODEL, {
        device,
        dtype: "q4",
        progress_callback: progress
    });
}

async function loadAI() {
    if (!modelPromise) {
        modelPromise = (async () => {
            progressMap.clear();

            if (self.navigator?.gpu) {
                try {
                    if (await self.navigator.gpu.requestAdapter()) {
                        const ai = await createModel("webgpu");
                        report("Model loaded with WebGPU.");
                        return ai;
                    }
                } catch (error) {
                    report(`WebGPU failed: ${error.message}. Trying CPU.`);
                }
            }

            const ai = await createModel("wasm");
            report("Model loaded with CPU.");
            return ai;
        })().catch(error => {
            modelPromise = null;
            report(`Loading failed: ${error.message}`, "error");
            throw error;
        });
    }

    return modelPromise;
}

function getHistory(history, prompt) {
    const followUp = /^(what about|why|how|and|also|it|they|that|those|which|more|explain|continue|tell me more|what if)\b/i.test(prompt.trim());
    const greeting = /^(hi|hello|hey|yo|good morning|good afternoon|good evening)\b/i.test(prompt.trim());

    if (greeting || !followUp) return [];

    return (Array.isArray(history) ? history : [])
        .filter(item => item.text?.trim())
        .slice(-2)
        .map(item => ({
            role: item.role === "assistant" ? "assistant" : "user",
            content: String(item.text).slice(-400)
        }));
}

self.onmessage = async ({ data }) => {
    if (busy) {
        self.postMessage({ id: data.id, error: "AI is busy. Please wait." });
        return;
    }

    busy = true;

    try {
        const ai = await loadAI();

        if (data.type === "load") {
            self.postMessage({ id: data.id, done: true });
            return;
        }

        const prompt = String(data.prompt || "").slice(-1500);

        const messages = [
            {
                role: "system",
                content: "You are Coolaura, a helpful assistant. Answer the latest message directly. Use conversation history only when it is provided and clearly relevant. Never pretend to be human or invent personal experiences. Do not ask unnecessary follow-up questions. Be natural, concise, and accurate."
            },
            ...getHistory(data.history, prompt),
            { role: "user", content: prompt }
        ];

        let answer = "";
        const start = performance.now();

        await ai(messages, {
            max_new_tokens: 512,
            do_sample: false,
            repetition_penalty: 1.05,
            streamer: new TextStreamer(ai.tokenizer, {
                skip_prompt: true,
                skip_special_tokens: true,
                callback_function: chunk => {
                    answer += chunk;
                    self.postMessage({ id: data.id, chunk: answer });
                }
            })
        });

        const seconds = (performance.now() - start) / 1000;

        self.postMessage({
            id: data.id,
            done: true,
            answer,
            speed: seconds > 0
                ? (answer.trim().split(/\s+/).length / seconds).toFixed(2)
                : "0"
        });

    } catch (error) {
        const message = error?.stack || String(error);
        report(message, "error");
        self.postMessage({ id: data.id, error: message });
    } finally {
        busy = false;
    }
};
