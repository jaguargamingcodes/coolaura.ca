
function message() {
    const greetings = [
        "Where should we start?",
        "What can I help with?",
        "What shall we do?",
        "How can I help you?",
        "What's Up?",
        "What's on your mind today?"
    ];

    document.getElementById("Header").textContent =
        greetings[Math.floor(Math.random() * greetings.length)];
}

message();

const input = document.getElementById("search_inpu");
const messagesBox = document.getElementById("messages");
const sendButton = document.getElementById("send");

let history = [];
let ai;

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
    if (!query || !ai) return;

    document.getElementById("Header").style.display = "none";
    document.getElementById("subHeader").style.display = "none";

    addMessage(query, "userMessage");
    input.value = "";

    const previousHistory = history.slice();
    history.push({ role: "user", text: query });

    const aiMessage = addMessage("Thinking...", "aiMessage");
    moveDown();

    try {
        let answer = "";

        await ai.ask(query, text => {
            answer = text;
            aiMessage.textContent = text;
            messagesBox.scrollTop = messagesBox.scrollHeight;
        }, previousHistory);

        history.push({ role: "assistant", text: answer });
        window.chatHistory?.add("assistant", answer);

    } catch (error) {
        aiMessage.textContent = "Something went wrong: " + error.message;
        console.error(error);
    }
}

sendButton.addEventListener("click", sendMessage);

input.addEventListener("keydown", event => {
    if (event.key === "Enter") sendMessage();
});

async function initialize() {
    await import("./lib.js");
    ai = await import("./ai.js");
    history = window.chatHistory.get();
}

initialize().catch(console.error);
