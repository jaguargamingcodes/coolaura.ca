import { CreateMLCEngine } from 
    "https://esm.run/@mlc-ai/web-llm";

const MODEL = "Llama-3.2-1B-Instruct-q4f16_1-MLC";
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
                content: "You are Coolaura AI, a helpful assistant."
            
            }, {
                role: "user",
                content: prompt
            }
        ],
        temperature: 0.7
    })
    return result.choices[0].message.content;
 }

