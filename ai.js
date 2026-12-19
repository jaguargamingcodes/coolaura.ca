
const worker = new Worker(
    new URL("./ai-worker.js", import.meta.url),
    { type: "module" }
);

let nextId = 0;
const pending = new Map();

function log(message, type = "INFO") {
    console.log(`[COOLAURA AI] [${type}] ${message}`);
}

log("AI worker created.");

worker.onmessage = ({ data }) => {
    if (data.type === "log" || data.type === "progress") {
        log(data.message, data.level?.toUpperCase() || "PROGRESS");
        return;
    }

    const task = pending.get(data.id);
    if (!task) {
        log(`Unknown response ID: ${data.id}`, "WARNING");
        return;
    }

    if (data.chunk !== undefined) {
        task.update(data.chunk);
    }

    if (data.done || data.error) {
        clearTimeout(task.timer);
        pending.delete(data.id);

        if (data.error) {
            log(data.error, "ERROR");
            task.reject(new Error(data.error));
        } else {
            log(`Request ${data.id} completed.`);
            task.resolve(data.answer);
        }
    }
};

worker.onerror = event => {
    log(`Worker crashed: ${event.message}`, "ERROR");

    pending.forEach(task => {
        clearTimeout(task.timer);
        task.reject(new Error(event.message || "Worker crashed."));
    });

    pending.clear();
};

worker.onmessageerror = () => {
    log("Worker message could not be read.", "ERROR");
};

function send(type, options = {}, update = () => {}) {
    return new Promise((resolve, reject) => {
        const id = ++nextId;

        const timer = setTimeout(() => {
            pending.delete(id);
            log(`${type} timed out after 180 seconds.`, "ERROR");
            reject(new Error("AI request timed out."));
        }, 180000);

        pending.set(id, { resolve, reject, update, timer });

        log(`Sending ${type}. ID: ${id}`);

        try {
            worker.postMessage({ id, type, ...options });
        } catch (error) {
            clearTimeout(timer);
            pending.delete(id);
            log(error.message, "ERROR");
            reject(error);
        }
    });
}

export const preload = () => {
    log("Starting model preload.");
    return send("load");
};

export const ask = (prompt, update = () => {}, history = []) => {
    log(`Starting AI response. Prompt: ${prompt}`);
    return send("ask", { prompt, history }, update);
};
