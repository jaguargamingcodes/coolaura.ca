import {
    CreateMLCEngine,
    prebuiltAppConfig
} from "https://esm.run/@mlc-ai/web-llm@0.2.89";

let enginePromise = null;



async function loadAI() {
    const persistent = await navigator.storage.persist();
console.log("Persistent storage granted:", persistent);
    if (!enginePromise) {
        enginePromise = (async () => {
            const gpu = await navigator.gpu?.requestAdapter();
            if (!gpu) { throw new Error("WebGPU unavailable"); alert('NO web gpu!!!')};

            const models = prebuiltAppConfig.model_list;
            const candidates = gpu.features.has("shader-f16")
                ? [
                    "Llama-3.2-1B-Instruct-q4f16_1-MLC",
                    "Llama-3.2-1B-Instruct-q4f32_1-MLC"
                  ]
                : ["Llama-3.2-1B-Instruct-q4f32_1-MLC"];

            const model = candidates.find(id =>
                models.some(m => m.model_id === id)
            );

            if (!model) { throw new Error("No compatible model found"); alert('NO compatible model :(') };

            console.log("Loading:", model);

            return await CreateMLCEngine(model, {
    appConfig: {
        ...prebuiltAppConfig,
        cacheBackend: "opfs"
    },
    initProgressCallback: p => {
        console.log("AI loading:", p.progress, p.text);
    }
});
        })().catch(error => {
            enginePromise = null;
            console.error("COOLAURA AI LOAD ERROR:", error);
            throw error;
            alert(error);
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
