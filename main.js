
function message() {
    document.getElementById('Header').textContent = [
        'Where should we start?',
        'What can I help with?',
        'What shall we do?',
        'How can I help you?',
        "What's on your mind today?"
    ][Math.floor(Math.random() * 5)];
}

message();

const input = document.getElementById('search_inpu');
const messagesBox = document.getElementById('messages');

let history;
let ai;

async function initialize() {
    await import('./lib.js');
    ai = await import('./ai.js');
    await import('./images.js');

    history = window.chatHistory.get();
    updateCounter();
}

function updateCounter() {
    const counter = document.getElementById('counter');

    counter.textContent =
        localStorage.getItem("coolauraPremium") === "true"
            ? "Unlimited messages"
            : `${100 - (JSON.parse(localStorage.getItem("usage"))?.count || 0)} messages left.`;
}

function moveDown() {
    document.getElementById('AI_BAR').style.top = 'calc(100vh - 16.5vmin)';
}

function addMessage(text, className) {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    messagesBox.appendChild(element);
    messagesBox.scrollTop = messagesBox.scrollHeight;
    return element;
}

async function sendMessage() {
    const query = input.value.trim();
    if (!query || !ai || !history) return;

    if (!window.canSend()) {
        alert("You've used all 100 messages this week. Upgrade to Premium for unlimited messages!");
        return;
    }

    window.countMessage();
    updateCounter();

    if (localStorage.getItem("coolauraPremium") !== "true") {
        const left = 100 - JSON.parse(localStorage.getItem("usage")).count;

        if (left === 10) alert("You have 10 messages left this week!");
        if (left === 0) alert("You've reached your weekly limit!");
    }

    document.getElementById('Header').style.display = 'none';
    document.getElementById('subHeader').style.display = 'none';

    addMessage(query, 'userMessage');
    input.value = '';
    moveDown();

    if (query.toLowerCase().startsWith('/image')) {
        const prompt = query.slice(6).trim();

        if (!prompt) {
            addMessage("Please describe the image you want to generate.", "aiMessage");
            return;
        }

        await window.generateImage(prompt);
        return;
    }

    const previousHistory = history.slice();
    window.chatHistory.add('user', query);
    history = window.chatHistory.get();

    const aiMessage = addMessage('Thinking...', 'aiMessage');

    try {
        let answer = '';

        await ai.ask(query, text => {
            answer = text;
            aiMessage.textContent = text;
            messagesBox.scrollTop = messagesBox.scrollHeight;
        }, previousHistory);

        window.chatHistory.add('assistant', answer);
        history = window.chatHistory.get();

    } catch (error) {
        aiMessage.textContent = 'Something went wrong: ' + error.message;
        window.debugLog?.(error.stack || error.message, 'ERROR');
    }
}

async function unlock() {
    const password = window.prompt("Enter your Coolaura Premium password:");

    if (!password) return;

    if (await window.unlockPremium(password)) {
        alert("Coolaura Premium unlocked!");
        updateCounter();
    } else {
        alert("Incorrect password.");
    }
}

input.addEventListener('keydown', event => {
    if (event.key === 'Enter') sendMessage();
});

window.sendMessage = sendMessage;
window.unlock = unlock;

initialize().catch(error => {
    window.debugLog?.(error.stack || error.message, 'ERROR');
    console.error(error);
});

function togglePanel() {
    const panel = document.getElementById('panel');
    panel.hidden = false;
    panel.style.opacity = 1;
}

window.togglePanel = togglePanel;

function closepanel() {
    document.getElementById('panel').hidden = true;
}

window.togglePanel = function() {
    const panel = document.getElementById('panel');
    panel.hidden = !panel.hidden;
};

window.closepanel = function() {
    document.getElementById('panel').hidden = true;
};