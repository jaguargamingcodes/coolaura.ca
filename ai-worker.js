
import { pipeline, TextStreamer } from "@huggingface/transformers";

let modelPromise;

function report(message, level = "info") {
    self.postMessage({ type: "log", level, message });
}

async function loadAI() {
    if (!modelPromise) {
        modelPromise = (async () => {
            const model = "HuggingFaceTB/SmolLM2-360M-Instruct";

            try {
                report("Trying WebGPU.");

                const ai = await pipeline("text-generation", model, {
                    device: "webgpu",
                    dtype: "q4",
                    progress_callback: p => {
                        if (p.status) report(p.status);
                    }
                });

                report("SmolLM2 loaded with WebGPU.");
                return ai;
            } catch (error) {
                report(`WebGPU failed: ${error.message}`, "warn");
                report("Trying WASM.");

                const ai = await pipeline("text-generation", model, {
                    device: "wasm",
                    dtype: "q4",
                    progress_callback: p => {
                        if (p.status) report(p.status);
                    }
                });

                report("SmolLM2 loaded with WASM.");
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
        const ai = await loadAI();

        if (data.type === "load") {
            self.postMessage({ id: data.id, done: true });
            return;
        }

        const history = Array.isArray(data.history) ? data.history : [];

        const conversation = history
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
                content: "You are Coolaura, a friendly, intelligent assistant. Be natural, clear, concise, and confident. Answer the user's actual question."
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
                    self.postMessage({
                        id: data.id,
                        chunk: answer
                    });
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

        self.postMessage({
            id: data.id,
            error: message
        });
    }
};
