
import {
    CreateMLCEngine,
    prebuiltAppConfig
} from "https://esm.run/@mlc-ai/web-llm@0.2.89";

let enginePromise = null;

function aiDebug(message, type = "AI") {
    const box = document.getElementById("debugContainer");

    console.log(`[${type}]`, message);

    if (!box) return;

    const line = document.createElement("div");
    line.className = "debugLog";

    const time = document.createElement("span");
    time.className = "debugTime";
    time.textContent = new Date().toLocaleTimeString();

    const category = document.createElement("span");
    category.className = "debugType";
    category.textContent = type;

    const content = document.createElement("span");
    content.className = "debugMessage";
    content.textContent = String(message);

    line.append(time, category, content);
    box.appendChild(line);

    box.scrollTop = box.scrollHeight;
}
async function loadAI() {
    aiDebug("Checking persistent storage...");

    try {
        const persistent = await navigator.storage.persist();
        aiDebug(`Persistent storage granted: ${persistent}`);

        if (!enginePromise) {
            enginePromise = (async () => {
                aiDebug("Requesting WebGPU adapter...");

                const gpu = await navigator.gpu?.requestAdapter();

                if (!gpu) {
                    throw new Error("WebGPU unavailable");
                }

                aiDebug("WebGPU adapter found");

                const models = prebuiltAppConfig.model_list;

                const candidates = gpu.features.has("shader-f16")
                    ? [
                        "Llama-3.2-1B-Instruct-q4f16_1-MLC",
                        "Llama-3.2-1B-Instruct-q4f32_1-MLC"
                    ]
                    : ["Llama-3.2-1B-Instruct-q4f32_1-MLC"];

                aiDebug(`Available candidates: ${candidates.join(", ")}`);

                const model = candidates.find(id =>
                    models.some(m => m.model_id === id)
                );

                aiDebug(`Selected model: ${model || "None"}`);

                if (!model) {
                    throw new Error("No compatible model found");
                }

                aiDebug(`Loading model: ${model}`);

                const engine = await CreateMLCEngine(model, {
                    appConfig: {
                        ...prebuiltAppConfig,
                        cacheBackend: "opfs"
                    },

                    initProgressCallback: p => {
                        aiDebug(
                            `${Math.round((p.progress || 0) * 100)}% - ${p.text || "Loading..."}`,
                            "AI PROGRESS"
                        );
                    }
                });

                aiDebug("AI model loaded successfully", "SUCCESS");

                return engine;

            })().catch(error => {
                enginePromise = null;

                aiDebug(
                    error.stack || error.message || String(error),
                    "AI LOAD ERROR"
                );

                console.error("COOLAURA AI LOAD ERROR:", error);
                throw error;
            });
        }

        return await enginePromise;

    } catch (error) {
        aiDebug(error.stack || error.message || String(error), "AI ERROR");
        throw error;
    }
}

export async function ask(prompt, update = () => {}, history = []) {
    aiDebug("New chatbot request");

    try {
        const engine = await loadAI();

        aiDebug("Searching for relevant web information...");

        const web = await fetch("https://api.tavily.com/search", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Tavily-Access-Mode": "keyless"
            },
            body: JSON.stringify({ query: prompt, max_results: 3 })
        })
            .then(r => r.ok ? r.json() : { results: [] })
            .catch(error => {
                aiDebug(error.message, "WEB SEARCH ERROR");
                return { results: [] };
            });

        const results = Array.isArray(web.results) ? web.results : [];

        aiDebug(`Web search returned ${results.length} results`);

        const messages = [
            {
                role: "system",
                content: "You are Coolaura AI. Answer the latest user question directly. Use conversation history only when it helps understand the latest question. Do not bring up unrelated previous topics. Treat a question as a new topic unless the user clearly refers to earlier messages. Use web results only when relevant to the latest question. Never invent facts. Be concise."
            },
            ...history.slice(-4).map(m => ({
                role: m.role,
                content: m.text
            })),
            {
                role: "user",
                content: prompt + "\n\n" + results.map(r => r.content).join("\n\n")
            }
        ];

        aiDebug("Generating AI response...");

        let answer = "";

        const stream = await engine.chat.completions.create({
            messages,
            stream: true,
            max_tokens: Infinity,
            temperature: 0.6
        });

        for await (const c of stream) {
            answer += c.choices[0]?.delta?.content || "";
            update(answer);
        }

        aiDebug("AI response completed", "SUCCESS");

        return answer.trim();

    } catch (error) {
        aiDebug(
            error.stack || error.message || String(error),
            "AI CHAT ERROR"
        );

        throw error;
    }
}

export function preload() {
    aiDebug("AI preload started");
    return loadAI();
}
