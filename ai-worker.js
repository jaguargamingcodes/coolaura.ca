
import { pipeline, TextStreamer } from "@huggingface/transformers";

let modelPromise;

function report(message, level = "info") {
    self.postMessage({ type: "log", level, message });
}

async function loadAI() {
    if (!modelPromise) {
        modelPromise = (async () => {
            report("Loading Gemma 3 1B.");

            try {
                report("Trying WebGPU.");

                const ai = await pipeline(
                    "text-generation",
                    "onnx-community/gemma-3-1b-it-ONNX",
                    {
                        device: "webgpu",
                        dtype: "q4",
                        progress_callback: p => {
                            if (p.status) report(p.status);
                        }
                    }
                );

                report("Gemma loaded using WebGPU.");
                return ai;

            } catch (error) {
                report(`WebGPU unavailable: ${error.message}`, "warn");
                report("Trying WASM CPU.");

                const ai = await pipeline(
                    "text-generation",
                    "onnx-community/gemma-3-1b-it-ONNX",
                    {
                        device: "wasm",
                        dtype: "q4",
                        progress_callback: p => {
                            if (p.status) report(p.status);
                        }
                    }
                );

                report("Gemma loaded using WASM.");
                return ai;
            }
        })().catch(error => {
            modelPromise = null;
            throw error;
        });
    }

    return modelPromise;
}

self.onmessage = async ({ data }) => {
    try {
        report(`Received ${data.type} request.`);

        const ai = await loadAI();

        if (data.type === "load") {
            self.postMessage({ id: data.id, done: true });
            return;
        }

        const conversation = (data.history || [])
            .filter(item => item.text?.trim())
            .map(item => ({
                role: item.role === "assistant" ? "assistant" : "user",
                content: String(item.text)
            }));

        conversation.push({
            role: "user",
            content: data.prompt
        });

        const messages = [
            {
                role: "system",
                content: "You are Coolaura, a friendly, intelligent and confident assistant. Give clear, natural answers."
            },
            ...conversation
        ];

        let answer = "";
        const start = performance.now();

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

        report(`AI ERROR: ${message}`, "error");

        self.postMessage({
            id: data.id,
            error: message
        });
    }
};
