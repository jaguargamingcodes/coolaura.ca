const worker = new Worker(new URL("./ai-worker.js", import.meta.url), {
    type: "module"
});

let nextId = 0;
const pending = new Map();

function log(message, level = "INFO") {
    console.log(`[COOLAURA] [${level}] ${message}`);
}

function rejectPending(error) {
    for (const [id, task] of pending) {
        clearTimeout(task.timer);
        task.reject(error);
        pending.delete(id);
    }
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

worker.onerror = event => {
    const error = new Error(event.message || "The AI worker crashed.");
    log(error.message, "ERROR");
    rejectPending(error);
};

worker.onmessageerror = () => {
    const error = new Error("The AI worker returned a message that could not be read.");
    log(error.message, "ERROR");
    rejectPending(error);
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

        try {
            worker.postMessage({ id, type, ...options });
        } catch (error) {
            clearTimeout(timer);
            pending.delete(id);
            reject(error);
        }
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
    personality = {},
    images = [],
    onProgress = () => {}
) => {
    return send(
        "ask",
        {
            prompt,
            history,
            model,
            personality,
            images
        },
        update,
        onProgress
    );
};