
const input = document.getElementById("search_inpu");
const messagesBox = document.getElementById("messages");
const sendButton = document.getElementById("send");
const counterElement = document.getElementById("counter");
const overlay = document.getElementById("overlay");

let ai, history = [], voice = false, listening = false;
let thinking = false, speaking = false, recognition, silenceTimer;
let currentAudio, audioQueue = [], speechBuffer = "", lastSpeechLength = 0;
let ttsDone = true, audioURL;

const ttsWorker = new Worker(new URL("./tts-worker.js", import.meta.url), { type: "module" });
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;

if (Speech) {
    recognition = new Speech();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";
    recognition.onstart = () => listening = true;
    recognition.onend = () => {
        listening = false;
        if (voice && !thinking && !speaking)
            setTimeout(startListening, 500);
    };
    recognition.onresult = e => {
        let text = "";
        for (let i = e.resultIndex; i < e.results.length; i++)
            if (e.results[i].isFinal) text += e.results[i][0].transcript + " ";
        if (text.trim()) {
            input.value = (input.value + " " + text).trim();
            clearTimeout(silenceTimer);
            silenceTimer = setTimeout(() => {
                if (voice && !thinking && !speaking) sendMessage();
            }, 1100);
        }
    };
    recognition.onerror = e => {
        if (e.error === "not-allowed") stopVoice();
    };
}

function startListening() {
    if (voice && recognition && !listening && !thinking && !speaking)
        try { recognition.start(); } catch {}
}

function stopVoice() {
    voice = false;
    clearTimeout(silenceTimer);
    recognition?.stop();
    currentAudio?.pause();
    currentAudio = null;
    if (audioURL) URL.revokeObjectURL(audioURL);
    audioURL = null;
    audioQueue = [];
    speaking = false;
    overlay.style.display = "none";
}

function finishSpeaking() {
    if (ttsDone && !currentAudio && !audioQueue.length) {
        speaking = false;
        setTimeout(startListening, 500);
    }
}

function playNext() {
    if (!voice || currentAudio || !audioQueue.length) {
        finishSpeaking();
        return;
    }

    audioURL = URL.createObjectURL(audioQueue.shift());
    currentAudio = new Audio(audioURL);
    currentAudio.preload = "auto";
    currentAudio.playbackRate = 1.08;

    currentAudio.onended = currentAudio.onerror = () => {
        currentAudio = null;
        URL.revokeObjectURL(audioURL);
        audioURL = null;
        playNext();
    };

    currentAudio.play().catch(() => {
        currentAudio = null;
        playNext();
    });
}


function feedSpeech(text) {
    speechBuffer += text;

    const parts = speechBuffer.split(/(?<=[.!?])\s+/);

    while (parts.length > 1) {
        let chunk = parts.shift();

        while (chunk.length < 180 && parts.length)
            chunk += " " + parts.shift();

        ttsWorker.postMessage({
            type: "speak",
            text: chunk.trim()
        });
    }

    speechBuffer = parts.join(" ");
}


ttsWorker.onmessage = ({ data }) => {
    if (data.type === "audio" && voice) {
        audioQueue.push(data.blob);
        playNext();
    }

    if (data.type === "finished") {
        ttsDone = true;
        finishSpeaking();
    }

    if (data.type === "error") console.error("VOICE ERROR:", data.message);
};

document.getElementById("voice").addEventListener("click", () => {
    if (!recognition) return alert("Voice recognition requires Chrome or Edge.");
    voice = true;
    overlay.style.display = "flex";
    ttsWorker.postMessage({ type: "load" });
    startListening();
});

document.getElementById("toggleVoice").addEventListener("click", stopVoice);

function updateCounter() {
    if (!counterElement) return;
    if (localStorage.getItem("coolauraPremium") === "true") {
        counterElement.textContent = "Unlimited messages";
        return;
    }
    try {
        const usage = JSON.parse(localStorage.getItem("usage")) || { count: 0 };
        counterElement.textContent = `${Math.max(0, 100 - (usage.count || 0))} messages left this week`;
    } catch {
        counterElement.textContent = "100 messages left this week";
    }
}

function message() {
    const greetings = ["Where should we start?", "What can I help with?", "What shall we do?", "How can I help you?", "What's up?", "What's on your mind today?"];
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
    if (!query || thinking || speaking) return;
    clearTimeout(silenceTimer);

    if (!window.canSend()) {
        updateCounter();
        addMessage("You've reached your weekly message limit. Upgrade to Premium for unlimited messages.", "aiMessage");
        return;
    }

    if (!ai) return addMessage("AI is still loading. Please try again.", "aiMessage");

    thinking = true;
    recognition?.stop();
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
            await window.generateImage(query.slice(7).trim());
            aiMessage.remove();
            thinking = false;
            startListening();
            return;
        }

        let answer = "";
        speechBuffer = "";
        lastSpeechLength = 0;
        ttsDone = !voice;

        if (voice) {
            speaking = true;
            recognition?.stop();
        }

        await ai.ask(query, text => {
            answer = text;
            aiMessage.textContent = text;
            messagesBox.scrollTop = messagesBox.scrollHeight;

            if (voice) {
                feedSpeech(text.slice(lastSpeechLength));
                lastSpeechLength = text.length;
            }
        }, previousHistory);

        if (voice) {
            if (speechBuffer.trim())
                ttsWorker.postMessage({ type: "speak", text: speechBuffer.trim() });
            speechBuffer = "";
            ttsWorker.postMessage({ type: "finish" });
        }

        history.push({ role: "assistant", text: answer });
        window.chatHistory?.add("assistant", answer);
        thinking = false;

        if (!voice) startListening();
        else finishSpeaking();

    } catch (error) {
        aiMessage.textContent = "Error: " + error.message;
        console.error(error);
        thinking = false;
        speaking = false;
        startListening();
    }
}

function togglePanel() {
    const panel = document.getElementById("panel");
    panel.hidden = !panel.hidden;
    panel.style.opacity = "1";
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
input.addEventListener("keydown", e => {
    if (e.key === "Enter") sendMessage();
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
    overlay.style.display = "none";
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
