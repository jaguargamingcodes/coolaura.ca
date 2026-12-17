
import { pipeline, TextStreamer } from "@huggingface/transformers";

let modelPromise;

function report(message, type = "log") {
    self.postMessage({ type: "log", level: type, message });
}

function reportProgress(progress) {
    const details = [];

    if (progress.status) details.push(progress.status);
    if (progress.file) details.push(progress.file);
    if (typeof progress.progress === "number") details.push(`${progress.progress.toFixed(1)}%`);
    if (typeof progress.loaded === "number") details.push(`Loaded: ${(progress.loaded / 1048576).toFixed(1)} MB`);
    if (typeof progress.total === "number") details.push(`Total: ${(progress.total / 1048576).toFixed(1)} MB`);

    self.postMessage({
        type: "progress",
        message: details.join(" | ") || JSON.stringify(progress)
    });
}

async function loadAI() {
    if (!modelPromise) {
        modelPromise = (async () => {
            const model = "onnx-community/gemma-3-1b-it-ONNX";

            report("Checking WebGPU support.");

            const adapter = await navigator.gpu?.requestAdapter();

            if (adapter) {
                try {
                    report("Loading Gemma 3 1B IT with WebGPU.");

                    const ai = await pipeline("text-generation", model, {
                        device: "webgpu",
                        dtype: "q4",
                        progress_callback: reportProgress
                    });

                    report("Gemma loaded successfully with WebGPU.");
                    return ai;
                } catch (error) {
                    report(`WebGPU failed: ${error.message}. Switching to CPU.`, "warn");
                }
            } else {
                report("WebGPU unavailable. Using CPU.", "warn");
            }

            report("Loading Gemma with WASM/CPU.");

            const ai = await pipeline("text-generation", model, {
                dtype: "q4",
                progress_callback: reportProgress
            });

            report("Gemma loaded successfully with CPU.");
            return ai;
        })().catch(error => {
            modelPromise = null;
            report(`Model loading failed: ${error.stack || error}`, "error");
            throw error;
        });
    }

    return modelPromise;
}

self.onmessage = async ({ data }) => {
    try {
        report(`Received ${data.type} request. ID: ${data.id}`);

        const ai = await loadAI();

        if (data.type === "load") {
            self.postMessage({ id: data.id, done: true });
            report("Preload request completed.");
            return;
        }

        const history = Array.isArray(data.history) ? data.history : [];
        const conversation = [];

        for (const item of history) {
            const role = item.role === "assistant" ? "assistant" : "user";
            const content = String(item.text || "");

            if (!content.trim()) continue;

            const last = conversation[conversation.length - 1];

            if (last && last.role === role) {
                last.content += "\n" + content;
            } else {
                conversation.push({ role, content });
            }
        }

        while (conversation.length && conversation[0].role === "assistant") {
            conversation.shift();
        }

        const last = conversation[conversation.length - 1];

        if (last && last.role === "user") {
            last.content += "\n" + data.prompt;
        } else {
            conversation.push({ role: "user", content: data.prompt });
        }

        const messages = [
            {
                role: "system",
                content: "You are Coolaura, a friendly, intelligent assistant, be freindly and confident."
            },
            ...conversation
        ];

        let answer = "";
        const start = performance.now();

        report(`Generating answer. Previous messages: ${history.length}.`);

        await ai(messages, {
            max_new_tokens: 128,
            do_sample: true,
            temperature: 0.7,
            top_p: 0.9,
            repetition_penalty: 1.1,
            streamer: new TextStreamer(ai.tokenizer, {
                skip_prompt: true,
                callback_function: chunk => {
                    answer += chunk;
                    self.postMessage({ id: data.id, chunk: answer });
                }
            })
        });

        const tokenCount = ai.tokenizer(answer).input_ids.length;
        const speed = (tokenCount / ((performance.now() - start) / 1000)).toFixed(2);

        report(`Generation completed. ${tokenCount} tokens.`);

        self.postMessage({
            id: data.id,
            done: true,
            answer,
            speed
        });

    } catch (error) {
        report(`AI error: ${error.stack || error}`, "error");
        self.postMessage({
            id: data.id,
            error: error?.stack || String(error)
        });
    }
};
