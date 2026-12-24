
console.log("COOLAURA LIVE LIBRARY LOADED");

function debugLog(message, type = "INFO") {
    const box = document.getElementById("debugContainer");
    if (!box) return;

    const line = document.createElement("code");
    line.textContent = `[${new Date().toLocaleTimeString()}] [${type}] ${message}`;

    box.appendChild(line);
    box.scrollTop = box.scrollHeight;
}

window.debugLog = debugLog;

window.addEventListener("error", event => {
    debugLog(
        `${event.message} (${event.filename}:${event.lineno}:${event.colno})`,
        "ERROR"
    );
});

window.addEventListener("unhandledrejection", event => {
    debugLog(
        event.reason?.stack || event.reason?.message || String(event.reason),
        "ERROR"
    );
});

let savedChat = [];

try {
    savedChat = JSON.parse(localStorage.getItem("coolauraChat") || "[]");
    if (!Array.isArray(savedChat)) savedChat = [];
} catch {
    savedChat = [];
}

function saveChat() {
    localStorage.setItem("coolauraChat", JSON.stringify(savedChat));
}

window.savedChat = savedChat;
window.saveChat = saveChat;
