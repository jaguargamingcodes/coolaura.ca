import { marked } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js";
import "highlight.js/styles/github-dark.css";

const input = document.getElementById("search_inpu");
const messagesBox = document.getElementById("messages");
const sendButton = document.getElementById("send");
const counterElement = document.getElementById("counter");
const modelsButton = document.getElementById("models");
const modelDropdown = document.getElementById("model_dropdown");
const modelProgress = document.getElementById("model_progress");
const overlay = document.getElementById("overlay");
const trainButton = document.querySelector("#panel .btns");
const fileInput = document.getElementById("file_input");
const attachButton = document.getElementById("attach");

const MODEL_LABELS = {
    Default: "Coolaura AI",
    Coder: "Coolaura Syntax",
    Conversation: "Coolaura Vibe",
    knowledge: "Coolaura Sage",
    Speed: "Coolaura Flash"
};

let ai;
let history = [];
let thinking = false;
let switching = false;
let aiReady = false;
let selectedFiles = [];

const savedModel = localStorage.getItem("coolauraModel");

let selectedModel = MODEL_LABELS[savedModel]
    ? savedModel
    : "Default";

const allowedExtensions = /\.(txt|js|html|css|json|md|csv)$/i;

function isPremium() {
    return localStorage.getItem("coolauraPremium") === "true";
}

function openTraining() {
    if (!isPremium()) {
        alert("Coolaura Training is a Premium feature. Upgrade to Premium to unlock it.");
        return;
    }

    overlay.hidden = false;
}

function setModelProgress(value) {
    if (!modelProgress || !Number.isFinite(value)) return;

    const percent = Math.max(0, Math.min(100, value));

    modelProgress.value = percent;
    modelProgress.hidden = percent >= 100;
}

function updateModelProgress(percent) {
    if (!Number.isFinite(percent)) return;

    setModelProgress(percent);
}

function resetModelProgress() {
    if (!modelProgress) return;

    modelProgress.value = 0;
    modelProgress.hidden = false;
}

sendButton.disabled = true;
modelDropdown.hidden = true;
modelsButton.textContent = "Models ▴";

resetModelProgress();

function updateControls() {
    sendButton.disabled = !aiReady || thinking || switching;
    modelsButton.disabled = !ai || thinking || switching;
    attachButton.disabled = thinking || switching;
    document.body.classList.toggle("thinking", thinking);

    modelDropdown.querySelectorAll(".model").forEach(button => {
        button.disabled = !ai || thinking || switching;
    });
}

function updateModelUI() {
    modelsButton.title = `Selected: ${MODEL_LABELS[selectedModel]}`;

    modelDropdown.querySelectorAll(".model").forEach(button => {
        const active = button.id === selectedModel;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });
}

function updateCounter() {
    if (!counterElement) return;

    if (isPremium()) {
        counterElement.textContent = "Unlimited messages";
        return;
    }

    try {
        const usage = JSON.parse(localStorage.getItem("usage")) || { count: 0 };

        counterElement.textContent =
            `${Math.max(0, 100 - (usage.count || 0))} messages left this week`;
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
        "Let's do this."
    ];

    const header = document.getElementById("Header");

    header.textContent =
        greetings[Math.floor(Math.random() * greetings.length)];

    header.style.display = "block";
}

function render(element, text) {
    element.innerHTML = DOMPurify.sanitize(marked.parse(text));

    element.querySelectorAll("pre code").forEach(block => {
        hljs.highlightElement(block);
    });
}

async function typeAnswer(element, text) {
    const characters = Array.from(text);
    const chunkSize = 24;
    const delay = 8;

    for (let i = chunkSize; i < characters.length; i += chunkSize) {
        if (!element.isConnected) return;

        render(element, characters.slice(0, i).join(""));
        messagesBox.scrollTop = messagesBox.scrollHeight;

        await new Promise(resolve => setTimeout(resolve, delay));
    }

    if (element.isConnected) {
        render(element, text);
        messagesBox.scrollTop = messagesBox.scrollHeight;
    }
}

function addMessage(text, className) {
    const element = document.createElement("div");

    element.className = className;

    if (className === "aiMessage") {
        render(element, text);
    } else {
        element.textContent = text;
    }

    messagesBox.appendChild(element);
    messagesBox.scrollTop = messagesBox.scrollHeight;

    return element;
}

function moveDown() {
    document.getElementById("AI_BAR").style.top =
        "calc(100vh - 16.5vmin)";
}

attachButton.addEventListener("click", () => {
    if (thinking || switching) return;
    fileInput.click();
});

fileInput.addEventListener("change", () => {
    for (const file of fileInput.files) {
        const isImage = file.type.startsWith("image/");
        const isDocument = allowedExtensions.test(file.name);

        if (!isImage && !isDocument) {
            alert(`${file.name} is not supported.`);
            continue;
        }

        if (file.size > 10 * 1024 * 1024) {
            alert(`${file.name} is larger than 10 MB.`);
            continue;
        }

        if (!selectedFiles.some(existing =>
            existing.name === file.name &&
            existing.size === file.size &&
            existing.lastModified === file.lastModified
        )) {
            selectedFiles.push(file);
        }
    }

    fileInput.value = "";
});

async function getAttachmentContext(files) {
    const contents = [];

    for (const file of files) {
        if (file.type.startsWith("image/")) {
            continue;
        }

        const text = await file.text();

        contents.push(
            `File: ${file.name}\n${text.slice(0, 30000)}`
        );
    }

    return contents.join("\n\n");
}

async function switchModel(key) {
    if (!MODEL_LABELS[key] || !ai || thinking || switching) return;

    modelDropdown.hidden = true;
    modelsButton.textContent = "Models ▾";

    if (key === selectedModel && aiReady) return;

    const previousModel = selectedModel;
    const hadReadyModel = aiReady;

    switching = true;
    aiReady = false;

    resetModelProgress();
    updateControls();

    console.log(`Switching to ${MODEL_LABELS[key]}...`);

    try {
        await ai.preload(key, updateModelProgress);

        selectedModel = key;
        localStorage.setItem("coolauraModel", key);

        aiReady = true;
        setModelProgress(100);

        console.log(`${MODEL_LABELS[key]} ready.`);

    } catch (error) {
        console.error("MODEL SWITCH ERROR:", error);

        let errorMessage =
            `Couldn't load ${MODEL_LABELS[key]}: ${error.message}`;

        if (hadReadyModel) {
            try {
                await ai.preload(previousModel, updateModelProgress);

                aiReady = true;
                setModelProgress(100);

                errorMessage +=
                    ` Restored ${MODEL_LABELS[previousModel]}.`;

            } catch (restoreError) {
                aiReady = false;
                resetModelProgress();

                errorMessage +=
                    ` Previous model could not be restored: ${restoreError.message}`;
            }
        } else {
            resetModelProgress();
        }

        addMessage(errorMessage, "aiMessage");

    } finally {
        switching = false;
        modelsButton.textContent = "Models ▾";
        updateControls();
        updateModelUI();
    }
}

modelsButton.addEventListener("click", () => {
    if (!ai || thinking || switching) return;

    modelDropdown.hidden = !modelDropdown.hidden;

    modelsButton.textContent =
        modelDropdown.hidden ? "Models ▾" : "Models ▴";
});

modelDropdown.querySelectorAll(".model").forEach(button => {
    button.addEventListener("click", () => {
        switchModel(button.id);
    });
});

async function sendMessage() {
    document.getElementById("footer").hidden = true;

    const typedQuery = input.value.trim();
    const filesToSend = selectedFiles.slice();

    if ((!typedQuery && !filesToSend.length) || thinking || switching || !aiReady) return;

    if (!window.canSend()) {
        updateCounter();

        addMessage(
            "You've reached your weekly message limit. Upgrade to Premium for unlimited messages.",
            "aiMessage"
        );

        return;
    }

    thinking = true;

    modelDropdown.hidden = true;
    modelsButton.textContent = "Models ▾";

    updateControls();

    window.countMessage();
    updateCounter();

    document.getElementById("Header").style.display = "none";
    document.getElementById("subHeader").style.display = "none";

    const displayText = [
        typedQuery || "Attached files",
        ...filesToSend.map(file => `📎 ${file.name}`)
    ].join("\n");

    addMessage(displayText, "userMessage");
    input.value = "";

    const previousHistory = history.slice();
    const aiMessage = addMessage("Thinking...", "aiMessage");

    moveDown();

    try {
        const imageFiles = filesToSend.filter(file =>
            file.type.startsWith("image/")
        );

        const attachmentContext = await getAttachmentContext(filesToSend);

        const prompt = [
            typedQuery || (imageFiles.length
                ? "Describe this image and its important details."
                : ""),
            attachmentContext
        ].filter(Boolean).join("\n\n");

        selectedFiles = selectedFiles.filter(
            file => !filesToSend.includes(file)
        );

        if (typedQuery.toLowerCase().startsWith("/image ")) {
            await window.generateImage(typedQuery.slice(7).trim());
            aiMessage.remove();
            return;
        }

        history.push({ role: "user", text: prompt });
        window.chatHistory?.add("user", prompt);

        let answer = "";
        let generating = false;

        const personalitySettings =
            window.getCoolauraPersonality?.() || {};

        const result = await ai.ask(
            prompt,
            text => {
                if (typeof text !== "string" || !text.length) return;

                answer = text;

                if (!generating) {
                    generating = true;
                    aiMessage.textContent = "Generating answer...";
                }

                messagesBox.scrollTop = messagesBox.scrollHeight;
            },
            previousHistory,
            selectedModel,
            personalitySettings,
            imageFiles,
            updateModelProgress
        );

        if (typeof result === "string" && result.length) {
            answer = result;
        }

        if (!answer.trim()) {
            throw new Error("The AI returned an empty answer.");
        }

        history.push({ role: "assistant", text: answer });
        window.chatHistory?.add("assistant", answer);

        await typeAnswer(aiMessage, answer);

    } catch (error) {
        aiMessage.textContent = "Error: " + error.message;
        console.error(error);

    } finally {
        thinking = false;
        updateControls();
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

    if (password === null || !password.trim()) return;

    if (typeof window.unlockPremium !== "function") {
        console.error("Premium password checker is not loaded.");
        alert("Premium is not ready. Please refresh and try again.");
        return;
    }

    try {
        const success = await window.unlockPremium(password.trim());

        updateCounter();

        alert(success ? "Premium unlocked!" : "Incorrect password.");
    } catch (error) {
        console.error("PREMIUM ERROR:", error);
        alert("Could not verify Premium. Please try again.");
    }
}

sendButton.addEventListener("click", sendMessage);

input.addEventListener("keydown", event => {
    if (event.key === "Enter") sendMessage();
});

document.getElementById("togglePanel").addEventListener("click", togglePanel);
document.getElementById("closePanel").addEventListener("click", closePanel);
document.getElementById("premium").addEventListener("click", unlock);
trainButton.addEventListener("click", openTraining);

document.getElementById("clear").addEventListener("click", () => {
    window.chatHistory?.clear();

    history = [];
    messagesBox.innerHTML = "";
});

const personalityButtons = document.querySelectorAll("#overlay .btns");
const responseLength = document.getElementById("responseLength");
const instructions = document.getElementById("Instructions");

let personality = JSON.parse(
    localStorage.getItem("coolauraPersonality") || "{}"
);

personality.mood ||= "Friendly";
personality.length ??= 50;
personality.instructions ||= "";

function savePersonality() {
    localStorage.setItem(
        "coolauraPersonality",
        JSON.stringify(personality)
    );
}

function updatePersonalityUI() {
    personalityButtons.forEach(button => {
        button.classList.toggle(
            "active",
            button.id === personality.mood
        );
    });

    responseLength.value = personality.length;
    instructions.value = personality.instructions;
}

personalityButtons.forEach(button => {
    button.type = "button";

    button.addEventListener("click", () => {
        personality.mood = button.id;
        savePersonality();
        updatePersonalityUI();
    });
});

responseLength.addEventListener("input", () => {
    personality.length = Number(responseLength.value);
    savePersonality();
});

instructions.addEventListener("input", () => {
    personality.instructions = instructions.value;
    savePersonality();
});

updatePersonalityUI();

window.getCoolauraPersonality = () => ({ ...personality });

async function initialize() {
    console.log("COOLAURA STARTING");

    updateControls();
    updateModelUI();

    await import("./lib.js");

    ai = await import("./ai.js");

    await import("./images.js");

    history = window.chatHistory?.get() || [];

    updateCounter();
    message();

    switching = true;
    resetModelProgress();
    updateControls();

    console.log(`Loading ${MODEL_LABELS[selectedModel]}...`);

    try {
        await ai.preload(selectedModel, updateModelProgress);

        aiReady = true;
        setModelProgress(100);

        console.log(`${MODEL_LABELS[selectedModel]} ready.`);

    } catch (error) {
        aiReady = false;
        resetModelProgress();

        console.error("INITIAL MODEL ERROR:", error);

        addMessage(
            `Couldn't load ${MODEL_LABELS[selectedModel]}: ${error.message}. Choose another model from Models.`,
            "aiMessage"
        );

    } finally {
        switching = false;
        updateControls();
        updateModelUI();
    }

    console.log("COOLAURA READY");
}

initialize().catch(error => {
    console.error("COOLAURA INITIALIZATION ERROR:", error);

    aiReady = false;
    switching = false;
    resetModelProgress();

    addMessage(
        "Initialization failed: " + error.message,
        "aiMessage"
    );

    updateControls();
});