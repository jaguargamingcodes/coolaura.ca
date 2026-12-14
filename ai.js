const worker = new Worker(
    new URL("./ai-worker.js", import.meta.url),
    { type: "module" }
);

let nextId = 0;
const pending = new Map();

function log(message, type = "INFO") {
    if (window.debugLog) {
        window.debugLog(message, type);
    } else {
        console.log(message);
    }
}

log("AI worker created.");

worker.onmessage = ({ data }) => {
    if (data.type === "log") {
        log(`[AI WORKER] ${data.message}`, data.level.toUpperCase());
        return;
    }

    if (data.type === "progress") {
        log(`[AI MODEL] ${data.message}`, "PROGRESS");
        return;
    }

    const task = pending.get(data.id);

    if (!task) {
        log(`Received message for unknown task ${data.id}.`, "WARN");
        return;
    }

    if (data.chunk !== undefined) {
        task.update(data.chunk);
    }

    if (data.done || data.error) {
        pending.delete(data.id);

        if (data.error) {
            log(data.error, "ERROR");
            task.reject(new Error(data.error));
        } else {
            if (data.speed) {
                log(`Generation speed: ${data.speed} tokens/sec.`);
            }

            task.resolve(data.answer);
        }
    }
};

worker.onerror = event => {
    log(
        `Worker error: ${event.message} (${event.filename}:${event.lineno})`,
        "ERROR"
    );

    pending.forEach(task => {
        task.reject(new Error("AI worker failed. Check debugContainer."));
    });

    pending.clear();
};

worker.onmessageerror = event => {
    log(`Worker message could not be read: ${event.data}`, "ERROR");
};

function send(type, options = {}, update = () => {}) {
    return new Promise((resolve, reject) => {
        const id = ++nextId;

        pending.set(id, { resolve, reject, update });

        log(`Sending ${type} request. ID: ${id}`);

        try {
            worker.postMessage({ id, type, ...options });
        } catch (error) {
            pending.delete(id);
            log(`Could not send worker request: ${error.message}`, "ERROR");
            reject(error);
        }
    });
}

export const preload = () => {
    log("Starting AI model preload.");
    return send("load").then(result => {
        log("AI model preload completed.");
        return result;
    });
};

export const ask = (prompt, update = () => {}, history = []) => {
    log(`Starting AI response. History: ${history.length} messages.`);
    return send("ask", { prompt, history }, update);
};