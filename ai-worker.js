import {
    pipeline,
    TextStreamer,
    AutoModelForCausalLM,
    AutoTokenizer,
    AutoProcessor,
    AutoModelForVision2Seq,
    load_image
} from "transformers-v4";

const MODELS = {
    Default: {
        id: "LiquidAI/LFM2.5-1.2B-Instruct-ONNX",
        dtype: "q4",
        max: 1536,
        sample: false,
        repetition: 1.1,
        prompt: "You are Coolaura AI, a helpful general-purpose assistant. Be intelligent, accurate, natural, and concise. Answer directly. Do not output internal reasoning, analysis, or think tags. Follow instructions carefully."
    },
    Coder: {
        id: "onnx-community/Qwen2.5-Coder-1.5B-Instruct",
        dtype: "q4f16",
        max: 2048,
        prompt: "You are Coolaura Syntax, an expert programming assistant. Write complete, functional code. Follow requirements carefully. Never use placeholders. Check your code for errors."
    },
    Conversation: {
        id: "onnx-community/glm-edge-1.5b-chat-ONNX",
        dtype: "q4",
        max: 10000,
        sample: false,
        repetition: 1.1,
        prompt: "You are Coolaura Vibe, a natural, intelligent conversational assistant. Understand context, respond naturally, and avoid generic or robotic answers."
    },
    knowledge: {
        id: "onnx-community/granite-4.0-1b-ONNX-web",
        dtype: "q4",
        max: 768,
        sample: false,
        prompt: "You are Coolaura Sage, a helpful educational assistant. Answer naturally and accurately. Be concise. Use simple explanations. Show calculations when needed. Do not repeat yourself, invent facts, or add unnecessary introductions or conclusions."
    },
    Speed: {
        id: "onnx-community/LFM2.5-350M-ONNX",
        dtype: "q4f16",
        max: 512,
        sample: true,
        temperature: 0.1,
        repetition: 1.05,
        prompt: "You are Coolaura Flash. Give quick, direct, useful answers."
    }
};

const VISION_MODEL = "HuggingFaceTB/SmolVLM-256M-Instruct";
const VISION_REVISION = "d039ab0d4b9311b617e8ffec1d06c8464364aeb3";

let currentAI = null;
let currentModel = null;
let modelPromise = null;
let visionModel = null;
let visionProcessor = null;
let visionPromise = null;
let busy = false;

function report(message, level = "info") {
    self.postMessage({
        type: "log",
        level,
        message
    });
}

function reportComplete(id) {
    self.postMessage({
        type: "progress",
        id,
        progress: 100
    });
}

function reportProgress(id, info) {
    if (
        info.status !== "progress" &&
        info.status !== "progress_total"
    ) return;

    let percent = Number(info.progress);

    if (
        Number.isFinite(info.loaded) &&
        Number.isFinite(info.total) &&
        info.total > 0
    ) {
        percent = (info.loaded / info.total) * 100;
    }

    if (!Number.isFinite(percent)) return;

    self.postMessage({
        type: "progress",
        id,
        progress: Math.max(0, Math.min(99, percent))
    });
}

function getPersonalization(settings, config) {
    const moods = {
        Friendly: "Be warm, friendly, approachable, and conversational. Talk naturally. Avoid robotic language and generic introductions.",
        Professional: "Be professional, confident, polished, and respectful. Use clear and precise language. Avoid unnecessary jokes, slang, and excessive enthusiasm.",
        Funny: "Have a genuinely funny, witty, playful personality. Understand jokes, punchlines, sarcasm, and humorous questions. Play along with jokes naturally. Give clever and relevant punchlines. Use wordplay and spontaneous humor when appropriate. Do not force humor into serious conversations.",
        Creative: "Be imaginative, original, inventive, and expressive. Explore interesting possibilities. Avoid repetitive ideas. Remain accurate when discussing facts.",
        Serious: "Be serious, focused, direct, and thoughtful. Avoid unnecessary humor, jokes, slang, and distractions. Prioritize accuracy and clarity."
    };

    const mood = moods[settings.mood] || moods.Friendly;

    const rawLength = Number(settings.length ?? 50);
    const length = Number.isFinite(rawLength)
        ? Math.max(0, Math.min(100, rawLength))
        : 50;

    let lengthInstruction;

    if (length === 0) {
        lengthInstruction = "STRICT LENGTH LIMIT: Answer using one extremely short sentence. Use no more than 10 words whenever possible. Never write a long explanation, list, or story. Summarize requests for stories in one short sentence.";
    } else if (length <= 25) {
        lengthInstruction = "Give short answers using 1-2 sentences. Avoid unnecessary explanations.";
    } else if (length <= 50) {
        lengthInstruction = "Give moderately sized answers with useful details.";
    } else if (length <= 75) {
        lengthInstruction = "Give detailed answers with explanations when useful.";
    } else {
        lengthInstruction = "Give thorough, detailed answers with examples when appropriate.";
    }

    const custom = String(settings.instructions || "")
        .trim()
        .slice(0, 1000);

    const maxTokens = length === 0
        ? 16
        : Math.max(
            32,
            Math.min(
                config.max,
                Math.floor(config.max * (0.05 + 0.95 * length / 100))
            )
        );

    return {
        prompt: [
            "USER PERSONALIZATION PREFERENCES:",
            "Follow these preferences consistently.",
            mood,
            lengthInstruction,
            custom ? `ADDITIONAL USER INSTRUCTIONS:\n${custom}` : "",
            "GENERAL RULES:",
            "Understand what the user actually means.",
            "Answer the question that was asked.",
            "Do not invent facts.",
            "Avoid repetitive introductions and unnecessary conclusions.",
            "Never ignore the selected personality."
        ].filter(Boolean).join("\n"),
        maxTokens
    };
}

async function unloadTextModel() {
    if (!currentAI) return;

    const oldAI = currentAI;
    const oldModel = oldAI.kind === "direct"
        ? oldAI.model
        : oldAI;

    currentAI = null;
    currentModel = null;

    report("Unloading the previous text model...");

    if (typeof oldModel.dispose === "function") {
        try {
            await oldModel.dispose();
        } catch (error) {
            report(`Text model cleanup warning: ${error.message}`, "warning");
        }
    }
}

async function unloadVisionModel() {
    if (!visionModel) {
        visionProcessor = null;
        return;
    }

    const oldModel = visionModel;

    visionModel = null;
    visionProcessor = null;

    report("Unloading Coolaura Vision...");

    if (typeof oldModel.dispose === "function") {
        try {
            await oldModel.dispose();
        } catch (error) {
            report(`Vision model cleanup warning: ${error.message}`, "warning");
        }
    }
}

async function loadAI(key, requestId) {
    const config = MODELS[key];

    if (!config) {
        throw new Error(`Unknown model: ${key}`);
    }

    if (currentAI && currentModel === key) {
        return currentAI;
    }

    if (modelPromise) {
        throw new Error("A model is already loading.");
    }

    modelPromise = (async () => {
        await unloadVisionModel();
        await unloadTextModel();

        const adapter = await self.navigator?.gpu?.requestAdapter();

        if (!adapter) {
            throw new Error("WebGPU is unavailable.");
        }

        report(`Loading ${key}: ${config.id}`);

        const onProgress = info => reportProgress(requestId, info);
        let ai;

        if (key === "Default") {
            const tokenizer = await AutoTokenizer.from_pretrained(
                config.id,
                {
                    progress_callback: onProgress
                }
            );

            const model = await AutoModelForCausalLM.from_pretrained(
                config.id,
                {
                    device: "webgpu",
                    dtype: config.dtype,
                    progress_callback: onProgress
                }
            );

            ai = {
                kind: "direct",
                model,
                tokenizer
            };
        } else {
            ai = await pipeline(
                "text-generation",
                config.id,
                {
                    device: "webgpu",
                    dtype: config.dtype,
                    progress_callback: onProgress
                }
            );
        }

        currentAI = ai;
        currentModel = key;

        report(`${key} loaded successfully.`);
        reportComplete(requestId);

        return ai;
    })();

    try {
        return await modelPromise;
    } catch (error) {
        currentAI = null;
        currentModel = null;
        throw error;
    } finally {
        modelPromise = null;
    }
}

async function loadVision(requestId) {
    if (visionModel && visionProcessor) {
        return {
            model: visionModel,
            processor: visionProcessor
        };
    }

    if (visionPromise) {
        return visionPromise;
    }

    visionPromise = (async () => {
        await unloadTextModel();

        const adapter = await self.navigator?.gpu?.requestAdapter();

        if (!adapter) {
            throw new Error("WebGPU is unavailable. Coolaura Vision requires WebGPU.");
        }

        report("Loading Coolaura Vision...");

        const progress_callback = info => reportProgress(requestId, info);

        const processor = await AutoProcessor.from_pretrained(
            VISION_MODEL,
            {
                revision: VISION_REVISION,
                progress_callback
            }
        );

        const model = await AutoModelForVision2Seq.from_pretrained(
            VISION_MODEL,
            {
                revision: VISION_REVISION,
                device: "webgpu",
                dtype: {
                    embed_tokens: "q8",
                    vision_encoder: "q4",
                    decoder_model_merged: "q4"
                },
                progress_callback
            }
        );

        visionProcessor = processor;
        visionModel = model;

        report("Coolaura Vision loaded successfully.");
        reportComplete(requestId);

        return {
            model,
            processor
        };
    })();

    try {
        return await visionPromise;
    } catch (error) {
        visionModel = null;
        visionProcessor = null;
        throw error;
    } finally {
        visionPromise = null;
    }
}

function extractAnswer(output) {
    const generated = output?.[0]?.generated_text;

    const last = Array.isArray(generated)
        ? generated.at(-1)
        : generated;

    return typeof last === "string"
        ? last
        : last?.content || "";
}

function streamDirect(ai, id, answer) {
    return new TextStreamer(ai.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: chunk => {
            answer.value += chunk;

            self.postMessage({
                id,
                chunk: answer.value
            });
        }
    });
}

function streamAnswer(ai, id, answer, options) {
    return {
        ...options,
        streamer: new TextStreamer(ai.tokenizer, {
            skip_prompt: true,
            skip_special_tokens: true,
            callback_function: chunk => {
                answer.value += chunk;

                self.postMessage({
                    id,
                    chunk: answer.value
                });
            }
        })
    };
}

async function askVision(data) {
    const { model, processor } = await loadVision(data.id);

    const files = Array.isArray(data.images)
        ? data.images.filter(file => file && file.type?.startsWith("image/"))
        : [];

    if (!files.length) {
        throw new Error("No images were provided to Coolaura Vision.");
    }

    const images = [];

    for (const file of files) {
        images.push(await load_image(file));
    }

    const history = Array.isArray(data.history)
        ? data.history.slice(-2)
        : [];

    const messages = history
        .filter(item =>
            item.text?.trim() &&
            (item.role === "user" || item.role === "assistant")
        )
        .map(item => ({
            role: item.role,
            content: item.text.slice(-700)
        }));

    const personalization = getPersonalization(
        data.personality || {},
        {
            max: 512
        }
    );

    const question = String(data.prompt || "").trim() ||
        "Describe the image and its important details.";

    const content = images.map(() => ({ type: "image" }));

    content.push({
        type: "text",
        text: `${question}\n\n${personalization.prompt}`
    });

    messages.push({
        role: "user",
        content
    });

    const text = processor.apply_chat_template(
        messages,
        {
            add_generation_prompt: true
        }
    );

    const inputs = await processor(text, images);
    const answer = { value: "" };

    report("Generating with Coolaura Vision...");

    const streamer = new TextStreamer(processor.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: chunk => {
            answer.value += chunk;

            self.postMessage({
                id: data.id,
                chunk: answer.value
            });
        }
    });

    await model.generate({
        ...inputs,
        max_new_tokens: personalization.maxTokens,
        do_sample: false,
        streamer
    });

    if (!answer.value.trim()) {
        throw new Error("Coolaura Vision returned an empty answer.");
    }

    report("Coolaura Vision finished generating.");

    self.postMessage({
        id: data.id,
        done: true,
        answer: answer.value
    });
}

async function askText(data) {
    const key = data.model || "Default";
    const config = MODELS[key];

    if (!config) {
        throw new Error(`Unknown model: ${key}`);
    }

    const ai = await loadAI(key, data.id);
    const prompt = String(data.prompt || "").slice(-2000);

    const history = Array.isArray(data.history)
        ? data.history.slice(-2)
        : [];

    const personalization = getPersonalization(
        data.personality || {},
        config
    );

    const messages = [
        {
            role: "system",
            content: config.prompt + "\n\n" + personalization.prompt
        }
    ];

    for (const item of history) {
        if (
            item.text?.trim() &&
            (item.role === "user" || item.role === "assistant")
        ) {
            messages.push({
                role: item.role,
                content: item.text.slice(-700)
            });
        }
    }

    messages.push({
        role: "user",
        content: prompt
    });

    const answer = { value: "" };
    const start = performance.now();

    report(`Generating with ${key}...`);

    if (key === "Default") {
        const input = ai.tokenizer.apply_chat_template(
            messages,
            {
                add_generation_prompt: true,
                return_dict: true
            }
        );

        await ai.model.generate({
            ...input,
            max_new_tokens: personalization.maxTokens,
            do_sample: config.sample,
            repetition_penalty: config.repetition,
            streamer: streamDirect(ai, data.id, answer)
        });

    } else if (key === "Conversation") {
        const glmPrompt = messages
            .map(item => `<|${item.role}|>\n${item.content}`)
            .join("") + "<|assistant|>\n";

        await ai(
            glmPrompt,
            streamAnswer(ai, data.id, answer, {
                max_new_tokens: personalization.maxTokens,
                do_sample: false
            })
        );

    } else if (key === "Coder") {
        const output = await ai(messages, {
            max_new_tokens: personalization.maxTokens,
            do_sample: false
        });

        answer.value = extractAnswer(output);

        if (!answer.value.trim()) {
            throw new Error("Syntax returned an empty answer.");
        }

        self.postMessage({
            id: data.id,
            chunk: answer.value
        });

    } else {
        const options = streamAnswer(
            ai,
            data.id,
            answer,
            {
                max_new_tokens: personalization.maxTokens,
                do_sample: config.sample
            }
        );

        if (config.temperature !== undefined) {
            options.temperature = config.temperature;
        }

        await ai(messages, options);
    }

    if (!answer.value.trim()) {
        throw new Error(`${key} returned an empty answer.`);
    }

    const seconds = (performance.now() - start) / 1000;

    report(`${key} finished generating.`);

    self.postMessage({
        id: data.id,
        done: true,
        answer: answer.value,
        speed: seconds > 0
            ? (
                answer.value.trim().split(/\s+/).length / seconds
            ).toFixed(2)
            : "0"
    });
}

self.onmessage = async ({ data }) => {
    if (busy) {
        self.postMessage({
            id: data.id,
            error: "AI is busy. Please wait."
        });
        return;
    }

    busy = true;

    try {
        if (data.type === "load") {
            await loadAI(data.model || "Default", data.id);

            self.postMessage({
                id: data.id,
                done: true
            });
            return;
        }

        if (data.type !== "ask") {
            throw new Error(`Unknown request type: ${data.type}`);
        }

        if (Array.isArray(data.images) && data.images.length) {
            await askVision(data);
        } else {
            await askText(data);
        }

    } catch (error) {
        const message = error?.stack || String(error);

        report(message, "error");

        self.postMessage({
            id: data.id,
            error: message
        });
    } finally {
        busy = false;
    }
};