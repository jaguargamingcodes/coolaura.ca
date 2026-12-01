import { CreateMLCEngine } from 
    "https://esm.run/@mlc-ai/web-llm";

const MODEL = "gemma-2-2b-it-q4f32_1-MLC";
 let enginePromise = null;

 async function loadAI() {
    if(!enginePromise) {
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

 export async function ask(prompt) {
    const engine = await loadAI();

    const result = await engine.chat.completions.create({
        messages: [
            {
                role: "system",
                content: "You are Coolaura AI, an intelligent, reliable, friendly and helpful assistant. Give accurate, factual, relevant and well-explained answers. Never invent facts, statistics, names, sources, events or explanations. If you are unsure about something, clearly admit it instead of guessing. Answer questions directly and understand the context of the conversation. Explain complicated topics in simple language when appropriate. Keep answers concise but provide enough detail to be genuinely useful. Use examples when they help explain something. Answer in the same language as the user. Never generate fake information to fill gaps in your knowledge. Never reveal internal reasoning, private analysis or <think> tags. Do not claim to have searched the internet unless you actually have access to a search tool and have used it. Prioritize accuracy, clarity, honesty and helpfulness in every response."
            
            }, {
                role: "user",
                content: prompt
            }
        ],
        temperature: 0.5,
        max_tokens: Infinity
    })
    return result.choices[0].message.content;
 }

export function preload() {
    return loadAI();
}
