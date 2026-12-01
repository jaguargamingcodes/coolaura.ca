
import { CreateMLCEngine } from
    "https://esm.run/@mlc-ai/web-llm";

const MODEL = "gemma-2-2b-it-q4f32_1-MLC";

let enginePromise = null;

async function loadAI() {
    if (!enginePromise) {
        enginePromise = CreateMLCEngine(MODEL, {
            initProgressCallback: (progress) => {
                console.log("Coolaura AI:", progress.text);
            }
        }).catch(error => {
            enginePromise = null;
            throw error;
        });
    }

    return enginePromise;
}

export async function preload() {
    return loadAI();
}

export async function ask(prompt, onUpdate = () => {}, history = []) {
    const engine = await loadAI();

    const messages = [
        {
            role: "system",
            content: "You are Coolaura AI, a smart, friendly and helpful assistant. Remember previous messages and use conversation context. Give accurate answers, never invent personal information, and never display internal reasoning or think tags."
        },
        ...history.slice(-10).map(message => ({
            role: message.role,
            content: message.text
        })),
        {
            role: "user",
            content: prompt
        }
    ];

    const stream = await engine.chat.completions.create({
        messages,
        temperature: 0.5,
        max_tokens: 400,
        stream: true
    });

    let answer = "";

    for await (const chunk of stream) {
        const token = chunk.choices[0]?.delta?.content || "";
        answer += token;

        if (token) onUpdate(answer);
    }

    return answer.trim();
}
