import { pipeline, TextStreamer } from "@huggingface/transformers";

let modelPromise;

function report(message, type = "log") {
    self.postMessage({
        type: "log",
        level: type,
        message
    });
}

function reportProgress(progress) {
    const details = [];

    if (progress.status) details.push(progress.status);
    if (progress.file) details.push(progress.file);

    if (typeof progress.progress === "number") {
        details.push(`${progress.progress.toFixed(1)}%`);
    }

    if (typeof progress.loaded === "number") {
        details.push(`Loaded: ${(progress.loaded / 1048576).toFixed(1)} MB`);
    }

    if (typeof progress.total === "number") {
        details.push(`Total: ${(progress.total / 1048576).toFixed(1)} MB`);
    }

    self.postMessage({
        type: "progress",
        message: details.join(" | ") || JSON.stringify(progress)
    });
}

async function loadAI() {
    if (!modelPromise) {
        modelPromise = (async () => {
            report("Checking WebGPU support.");

            const adapter = await navigator.gpu?.requestAdapter();

            if (adapter) {
                try {
                    report("WebGPU adapter found. Loading model with WebGPU.");

                    const ai = await pipeline(
                        "text-generation",
                        "HuggingFaceTB/SmolLM2-1.7B-Instruct",
                        {
                            device: "webgpu",
                            dtype: "q4f16",
                            progress_callback: reportProgress
                        }
                    );

                    report("WebGPU enabled. Model loaded successfully.");
                    return ai;

                } catch (error) {
                    report(
                        `WebGPU failed. Switching to WASM/CPU: ${error.message}`,
                        "warn"
                    );
                }
            } else {
                report("WebGPU unavailable. Using WASM/CPU.", "warn");
            }

            report("Loading model with WASM/CPU.");

            const ai = await pipeline(
                "text-generation",
                "HuggingFaceTB/SmolLM2-1.7B-Instruct",
                {
                    dtype: "q4",
                    progress_callback: reportProgress
                }
            );

            report("WASM/CPU model loaded successfully.");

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
            self.postMessage({
                id: data.id,
                done: true
            });

            report("Preload request completed.");
            return;
        }

        let answer = "";

        const start = performance.now();

        const history = Array.isArray(data.history) ? data.history : [];

        report(`Generating answer. Previous messages: ${history.length}.`);

        await ai(
            [
                {
                    role: "system",
                    content: "You are Coolaura AI. Use conversation history to answer follow-up questions. Prioritize facts the user explicitly stated over general discussion or assumptions. Distinguish between what the user told you and what you merely discussed. Never infer personal preferences from topics discussed. If you don't know a personal detail, say so. Answer directly, accurately, and concisely."
                },
                ...history.map(message => ({
                    role: message.role === "assistant" ? "assistant" : "user",
                    content: message.text
                })),
                {
                    role: "user",
                    content: data.prompt
                }
            ],
            {
                max_new_tokens: 64,
                do_sample: false,
                repetition_penalty: 1.15,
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
            }
        );

        const tokenCount = ai.tokenizer(answer).input_ids.length;

        const speed = (
            tokenCount / ((performance.now() - start) / 1000)
        ).toFixed(2);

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