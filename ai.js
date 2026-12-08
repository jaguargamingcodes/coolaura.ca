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



 


export async function ask(prompt, update = () => {}, history = []) {
    const engine = await loadAI();

    const web = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Tavily-Access-Mode": "keyless" },
        body: JSON.stringify({ query: prompt, max_results: 3 })
    }).then(r => r.json()).catch(() => ({ results: [] }));

    const messages = [
        { role: "system", content: "You are Coolaura AI. Answer the latest user question directly. Use conversation history only when it helps understand the latest question. Do not bring up unrelated previous topics. Treat a question as a new topic unless the user clearly refers to earlier messages. Use web results only when relevant to the latest question. Never invent facts. Be concise." },
        ...history.slice(-4).map(m => ({ role: m.role, content: m.text })),
        { role: "user", content: prompt + "\n\n" + web.results.map(r => r.content).join("\n\n")
            }
    ];

    let answer = "";
    const stream = await engine.chat.completions.create({ messages, stream: true });
    for await (const c of stream) {
        answer += c.choices[0]?.delta?.content || "";
        update(answer);
    }
    return answer.trim();
}


export function preload() {
    return loadAI();
}
