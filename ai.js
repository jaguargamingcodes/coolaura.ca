
const worker = new Worker(
    new URL("./ai-worker.js", import.meta.url),
    { type: "module" }
);

let nextId = 0;
const pending = new Map();

function log(message, type = "INFO") {
    const text = `[AI] [${type}] ${message}`;

    if (window.debugLog) {
        window.debugLog(text, type);
    }

    console.log(text);

    let box = document.getElementById("debugContainer");

    if (!box) {
        box = document.createElement("pre");
        box.id = "aiDebugFallback";
        box.style.cssText = "position:fixed;bottom:10px;left:10px;z-index:999999;background:#111;color:white;padding:12px;max-width:90vw;max-height:40vh;overflow:auto;font-size:12px";
        document.body.appendChild(box);
    }

    const line = document.createElement("div");
    line.textContent = text;
    box.appendChild(line);
    box.scrollTop = box.scrollHeight;
}

log("AI worker created.");

worker.onmessage = ({ data }) => {
    log(`Worker message received: ${JSON.stringify(data).slice(0, 1000)}`);

    if (data.type === "log") {
        log(data.message, data.level?.toUpperCase() || "INFO");
        return;
    }

    if (data.type === "progress") {
        log(data.message, "PROGRESS");
        return;
    }

    const task = pending.get(data.id);
    if (!task) return;

    if (data.chunk !== undefined) {
        task.update(data.chunk);
    }

    if (data.done || data.error) {
        pending.delete(data.id);

        if (data.error) {
            log(data.error, "ERROR");
            task.reject(new Error(data.error));
        } else {
            if (data.speed) log(`Speed: ${data.speed} tokens/sec`);
            task.resolve(data.answer);
        }
    }
};

worker.onerror = event => {
    const error = `WORKER CRASH: ${event.message || "Unknown error"} | ${event.filename}:${event.lineno}`;

    log(error, "ERROR");

    pending.forEach(task => task.reject(new Error(error)));
    pending.clear();
};

worker.onmessageerror = () => {
    log("Worker message could not be read.", "ERROR");
};

function send(type, options = {}, update = () => {}) {
    return new Promise((resolve, reject) => {
        const id = ++nextId;

        pending.set(id, { resolve, reject, update });

        log(`Sending ${type}. ID: ${id}`);

        try {
            worker.postMessage({ id, type, ...options });
        } catch (error) {
            pending.delete(id);
            log(`POST MESSAGE FAILED: ${error.stack || error}`, "ERROR");
            reject(error);
        }
    });
}

export const preload = () => {
    log("Starting model preload.");

    return send("load").then(result => {
        log("Model preload completed.");
        return result;
    });
};

export const ask = (prompt, update = () => {}, history = []) => {
    log(`Starting response. History: ${history.length}`);

    return send("ask", { prompt, history }, update);
};
