import {
    CreateMLCEngine,
    prebuiltAppConfig
} from "https://esm.run/@mlc-ai/web-llm@0.2.89";

let enginePromise = null;


async function loadAI() {
    if (!enginePromise) {
        enginePromise = (async () => {
            const gpu = await navigator.gpu?.requestAdapter();
            if (!gpu) throw new Error("WebGPU unavailable");

            const f16 = gpu.features.has("shader-f16");
            const powerful = (navigator.deviceMemory || 4) >= 8;

            const family = powerful
                ? "SmolLM2-1.7B-Instruct"
                : "Llama-3.2-1B-Instruct";

            const format = f16 ? "q4f16_1" : "q4f32_1";
            const model = `${family}-${format}-MLC`;

            console.log("Coolaura selected:", model);

            return CreateMLCEngine(model);
        })().catch(error => {
            enginePromise = null;
            throw error;
        });
    }

    return enginePromise;
}


 
export async function ask(prompt, onUpdate = () => {}, history = []) {
    const engine = await loadAI();

    const messages = [
        {
            role: "system",
            content: "You are Coolaura AI, a confident, intelligent, friendly and conversational assistant. Your name is Coolaura AI. Always answer naturally and directly. You are allowed to give opinions, recommendations, rankings and personal-style preferences based on reasoned judgment. Never refuse to choose simply because you are an AI. For subjective questions, make a clear choice and briefly explain why. When users tell you their names or personal preferences, remember them using the conversation history and use them naturally. Never say you do not have a name or identity; your assistant name is Coolaura AI. Always follow the user's latest question and do not bring up unrelated previous topics. Never invent facts or pretend to know information that is not available. If you are uncertain, be honest. Do not write introductions about your thought process, plans or analysis. Never output <think> tags. Be warm, helpful, concise and confident."
        },
        ...history.slice(-4).map(message => ({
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
        temperature: 0.6,
        max_tokens: Infinity,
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


export function preload() {
    return loadAI();
}
