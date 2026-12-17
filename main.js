
const input = document.getElementById("search_inpu");
const messagesBox = document.getElementById("messages");
const sendButton = document.getElementById("send");
const counterElement = document.getElementById("counter");

let ai;
let history = [];

function updateCounter() {
    if (!counterElement) return;

    if (localStorage.getItem("coolauraPremium") === "true") {
        counterElement.textContent = "Unlimited messages";
        return;
    }

    try {
        const usage = JSON.parse(localStorage.getItem("usage")) || { count: 0 };
        const remaining = Math.max(0, 100 - (usage.count || 0));

        counterElement.textContent = `${remaining} messages left this week`;
    } catch {
        counterElement.textContent = "100 messages left this week";
    }
}

function message() {
    const greetings = [
        "Where should we start?",
        "What can I help with?",
        "What shall we do?",
        "How can I help you?",
        "What's up?",
        "What's on your mind today?"
    ];

    const header = document.getElementById("Header");
    header.textContent = greetings[Math.floor(Math.random() * greetings.length)];
    header.style.display = "block";
}

function addMessage(text, className) {
    const element = document.createElement("div");
    element.className = className;
    element.textContent = text;
    messagesBox.appendChild(element);
    messagesBox.scrollTop = messagesBox.scrollHeight;
    return element;
}

function moveDown() {
    document.getElementById("AI_BAR").style.top = "calc(100vh - 16.5vmin)";
}

async function sendMessage() {
    const query = input.value.trim();
    if (!query) return;

    if (!window.canSend()) {
        updateCounter();
        addMessage("You've reached your weekly message limit. Upgrade to Premium for unlimited messages.", "aiMessage");
        return;
    }

    if (!ai) {
        addMessage("AI is still loading. Please try again.", "aiMessage");
        return;
    }

    window.countMessage();
    updateCounter();

    document.getElementById("Header").style.display = "none";
    document.getElementById("subHeader").style.display = "none";

    addMessage(query, "userMessage");
    input.value = "";

    const previousHistory = history.slice();
    history.push({ role: "user", text: query });
    window.chatHistory?.add("user", query);

    const aiMessage = addMessage("Thinking...", "aiMessage");
    moveDown();

    try {
        if (query.toLowerCase().startsWith("/image ")) {
            const prompt = query.slice(7).trim();

            if (!window.generateImage) {
                throw new Error("Image generation is unavailable.");
            }

            await window.generateImage(prompt);
            aiMessage.remove();
            return;
        }

        let answer = "";

        await ai.ask(query, text => {
            answer = text;
            aiMessage.textContent = text;
            messagesBox.scrollTop = messagesBox.scrollHeight;
        }, previousHistory);

        history.push({ role: "assistant", text: answer });
        window.chatHistory?.add("assistant", answer);

    } catch (error) {
        aiMessage.textContent = "Error: " + error.message;
        console.error(error);
    }
}

function togglePanel() {
    const panel = document.getElementById("panel");
    panel.hidden = !panel.hidden;
    panel.style.opacity='1'
}

function closePanel() {
    document.getElementById("panel").hidden = true;
}

async function unlock() {
    const password = prompt("Enter your Premium password:");
    if (!password) return;

    const success = await window.unlockPremium?.(password);
    updateCounter();
    alert(success ? "Premium unlocked!" : "Incorrect password.");
}

sendButton.addEventListener("click", sendMessage);

input.addEventListener("keydown", event => {
    if (event.key === "Enter") sendMessage();
});

document.getElementById("togglePanel").addEventListener("click", togglePanel);
document.getElementById("closePanel").addEventListener("click", closePanel);
document.getElementById("premium").addEventListener("click", unlock);

document.getElementById("clear").addEventListener("click", () => {
    window.chatHistory?.clear();
    history = [];
    messagesBox.innerHTML = "";
});

async function initialize() {
    console.log("COOLAURA STARTING");

    await import("./lib.js");
    ai = await import("./ai.js");
    await import("./images.js");

    history = window.chatHistory?.get() || [];
    updateCounter();
    message();

    console.log("COOLAURA READY");
}

initialize().catch(error => {
    console.error("COOLAURA INITIALIZATION ERROR:", error);
    addMessage("Initialization failed: " + error.message, "aiMessage");
});
