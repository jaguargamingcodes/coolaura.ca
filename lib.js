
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
    debugLog(`${event.message} (${event.filename}:${event.lineno}:${event.colno})`, "ERROR");
});

window.addEventListener("unhandledrejection", event => {
    debugLog(event.reason?.stack || event.reason?.message || String(event.reason), "ERROR");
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

function addToHistory(role, text) {
    savedChat.push({ role, text });
    saveChat();
}

function getHistory() {
    return savedChat;
}

function clearHistory() {
    savedChat = [];
    saveChat();
}

window.chatHistory = {
    add: addToHistory,
    get: getHistory,
    clear: clearHistory
};



function getCount() {
    let data = JSON.parse(localStorage.getItem("usage") || '{"week":0,"count":0}');

    const now = new Date();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (now.getDay() + 6) % 7);
    monday.setHours(0, 0, 0, 0);

    if (data.week !== monday.getTime()) {
        data = { week: monday.getTime(), count: 0 };
    }

    localStorage.setItem("usage", JSON.stringify(data));
    return data;
}

window.canSend = () => localStorage.getItem("coolauraPremium") === "true" || getCount().count < 100;

window.countMessage = () => {
    const data = getCount();
    data.count++;
    localStorage.setItem("usage", JSON.stringify(data));
};

async function hashPassword(password) {
    const data = new TextEncoder().encode(password);
    const hash = await crypto.subtle.digest("SHA-256", data);

    return Array.from(new Uint8Array(hash))
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");
}

window.unlockPremium = async password => {
    const cleanPassword = String(password ?? "").trim();

    if (!cleanPassword) return false;

    const id = await hashPassword(cleanPassword);

    if (id !== "3cd3ea577d506c913ed42a399144c4bbff6189edccb3cd476ca981a457660b45") {
        return false;
    }

    localStorage.setItem("coolauraPremium", "true");
    return true;
};