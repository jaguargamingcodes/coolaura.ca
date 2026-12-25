
const worker = new Worker(new URL("./ai-worker.js", import.meta.url), {
    type: "module"
});

let nextId = 0;
const pending = new Map();

function log(message, level = "INFO") {
    console.log(`[COOLAURA] [${level}] ${message}`);
}

worker.onmessage = ({ data }) => {
    if (data.type === "log") {
        log(data.message, data.level?.toUpperCase());
        return;
    }

    const task = pending.get(data.id);
    if (!task) return;

    if (data.type === "progress") {
        task.progress(data.progress);
        return;
    }

    if (data.chunk !== undefined) {
        task.update(data.chunk);
    }

    if (data.done || data.error) {
        clearTimeout(task.timer);
        pending.delete(data.id);

        if (data.error) {
            task.reject(new Error(data.error));
        } else {
            task.resolve(data.answer);
        }
    }
};

function send(type, options = {}, update = () => {}, progress = () => {}) {
    return new Promise((resolve, reject) => {
        const id = ++nextId;

        const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error("AI request timed out."));
        }, 300000);

        pending.set(id, {
            resolve,
            reject,
            update,
            progress,
            timer
        });

        worker.postMessage({ id, type, ...options });
    });
}

export const preload = (model = "Default", onProgress = () => {}) => {
    log(`Loading ${model}`);
    return send("load", { model }, () => {}, onProgress);
};

export const ask = (
    prompt,
    update = () => {},
    history = [],
    model = "Default",
    personality = {}
) => {
    return send(
        "ask",
        {
            prompt,
            history,
            model,
            personality
        },
        update
    );
};
