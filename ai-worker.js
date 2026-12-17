
import { pipeline, TextStreamer } from "@huggingface/transformers";

let modelPromise;

function report(message, level = "INFO") {
    self.postMessage({ type: "log", level: level.toLowerCase(), message });
}

function progress(p) {
    const parts = [];
    if (p.status) parts.push(p.status);
    if (p.file) parts.push(p.file);
    if (typeof p.progress === "number") parts.push(`${p.progress.toFixed(1)}%`);
    report(parts.join(" | ") || JSON.stringify(p), "progress");
}

async function loadAI() {
    if (!modelPromise) {
        modelPromise = pipeline(
            "text-generation",
            "onnx-community/gemma-3-1b-it-ONNX",
            {
                device: "wasm",
                dtype: "q4",
                progress_callback: progress
            }
        ).catch(error => {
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
                content: item.text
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

        const streamer = new TextStreamer(ai.tokenizer, {
            skip_prompt: true,
            callback_function: chunk => {
                answer += chunk;
                self.postMessage({ id: data.id, chunk: answer });
            }
        });

        await ai(messages, {
            max_new_tokens: 128,
            do_sample: true,
            temperature: 0.7,
            top_p: 0.9,
            repetition_penalty: 1.1,
            streamer
        });

        const seconds = (performance.now() - start) / 1000;
        const speed = seconds > 0
            ? (answer.trim().split(/\s+/).length / seconds).toFixed(2)
            : "0";

        self.postMessage({
            id: data.id,
            done: true,
            answer,
            speed
        });

    } catch (error) {
        const message = error?.stack || String(error);
        report(`AI ERROR: ${message}`, "ERROR");
        self.postMessage({
            id: data.id,
            error: message
        });
    }
};
