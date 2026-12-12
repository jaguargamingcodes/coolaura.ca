console.log("COOLAURA LIVE LIBRARY LOADED");
function debugLog(message, type = "info") {
    const box = document.getElementById("debugContainer");
    if (!box) return;

    const line = document.createElement("code");
    line.textContent = `[${new Date().toLocaleTimeString()}] [${type}] ${message}`;

    box.appendChild(line);
    box.scrollTop = box.scrollHeight;
}

window.debugLog = debugLog;

window.addEventListener("error", (event) => {
    debugLog(
        `${event.message} (${event.filename}:${event.lineno}:${event.colno})`,
        "ERROR"
    );
});

window.addEventListener("unhandledrejection", (event) => {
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



if (localStorage.getItem('aura') === null) {
    localStorage.setItem('aura', 0)
}

function aura() {
    document.getElementById('counter').innerHTML = localStorage.getItem('aura');
}

function plusAura() {
    document.getElementById('ap').style.opacity = '1'
    let aura = Number(localStorage.getItem('aura')) + 1;
    document.getElementById('counter').innerHTML = Number(localStorage.getItem('aura'));
    localStorage.setItem('aura', aura)
    console.log(aura)
}


const sl = document.querySelectorAll('.Selectors');

function checkTheme() {
    if (localStorage.getItem('theme') === null) {
        localStorage.setItem('theme', 'dark')
    }

    else if (localStorage.getItem('theme') === 'light') {
        document.getElementById('theme').setAttribute('src', 'themeL.png');
        document.body.style.backgroundImage = 'linear-gradient(45deg, rgb(211, 255, 211), rgb(211, 211, 255))'
    }

    else if (localStorage.getItem('theme') === 'dark') {
        document.getElementById('theme').setAttribute('src', 'themeD.png')
        document.body.style.backgroundImage = 'linear-gradient(45deg, rgb(26, 41, 26), rgb(22, 22, 42))'
    }
}

function checkL() {
    if (localStorage.getItem('G') === null) {
        localStorage.setItem('G', 'off')
    }

    else if (localStorage.getItem('G') === 'off') {
         console.log('hey')
        document.getElementById('logo').style.filter = 'grayscale(0)'
        document.getElementById('logo').style.opacity = '1'
        document.getElementById('slogan').style.color = 'rgba(0, 136, 125, 0.46)'
        sl.forEach(s => {
        s.style.color = 'rgba(0, 134, 123, 0.47)'
    });
    }

    else if (localStorage.getItem('G') === 'on') {
        bwT()
    }
}




function toggleTheme() {

    if (localStorage.getItem('theme') === 'light') {
        localStorage.setItem('theme', 'dark')
    } else if (localStorage.getItem('theme') === 'dark') {
        localStorage.setItem('theme', 'light')
    }
    checkTheme();
}


function toggleG() {

    if (localStorage.getItem('G') === 'off') {
        localStorage.setItem('G', 'on')
    } else if (localStorage.getItem('G') === 'on') {
        localStorage.setItem('G', 'off')
    }
    checkL();
}



function checkWallpaper() {
    if (localStorage.getItem('wallpaper') !== null) {
        document.body.style.backgroundImage = `url(${localStorage.getItem('wallpaper')}`
    }

}

function setWP() {
    let wallpaper = window.prompt('Please enter Wallpaper link (Image Adress).')
    if (wallpaper !== null) {
        localStorage.setItem('wallpaper', wallpaper)
    }
    checkWallpaper();
}

checkWallpaper()
checkTheme()
checkPalette()

function checkPalette() {
    if (localStorage.getItem('hue') !== null) {
        document.documentElement.style.filter = `hue-rotate(${localStorage.getItem('hue')}deg)`
    }
    console.log('hello')
}

function setPalette() {
    let hue = window.prompt('Set Color Degree Number (custom theme)')
    if (hue !== null) {
        localStorage.setItem('hue', hue)
    }
    checkPalette();
}



document.getElementById('search_input').addEventListener('keydown', (event) => {
    if (event.key === "Enter") {
        askCoolaura()
    }
}
    
)

function bwT() {
    console.log('hi')
    document.getElementById('logo').style.filter = 'grayscale(100)'
    document.getElementById('logo').style.opacity = '0.7'
    document.getElementById('slogan').style.color = 'rgba(138, 138, 138, 0.47)'
    sl.forEach(s => {
        s.style.color = 'rgba(138, 138, 138, 0.47)'
    });
}



checkL()

aura()

async function WebSearch(query) {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1`
    const data = await fetch(url).then(r => r.json());

    return [
        data.AbstractText,
        ...data.RelatedTopics.map(t => t.Text || "")
    ].filter(Boolean)/join("\n")
}

async function askCoolaura() {
    console.log('Clicked')
    const query = document.getElementById("search_input").value.trim();

if (query.toLowerCase().startsWith("/image ")) {
    window.generateImage(query.slice(7).trim());
    return;
}
    const results = document.getElementById('AiResults');

    if (!query) {

    } else {document.getElementById('ai_gap').hidden = false;}

    const history = savedChat.slice(-10);

    savedChat.push({ role: "user", text: query });
    saveChat();

    results.hidden = false;
    results.textContent = "Thinking...";

    try {
        const [{ ask }, { marked }, purifier] = await Promise.all([
            import('./ai.js'),
            import('https://esm.sh/marked'),
            import('https://esm.sh/dompurify')
        ]);

       const DOMPurify = purifier.default || purifier;

const render = text => {
    results.innerHTML = DOMPurify.sanitize(marked.parse(text));
};

const answer = await ask(query, render, history);

        savedChat.push({ role: "assistant", text: answer });
        saveChat();

        results.innerHTML = DOMPurify.sanitize(marked.parse(answer));

    } catch (error) {
        console.error(error);
        results.textContent = "Something went wrong.";
        alert(error)
    }
}


import('./ai.js')
    .then(ai => ai.preload())
    .then(() => {
        document.getElementById('search').disabled = false;
    })
    .catch(error => {
        alert('Coolaura AI error:\n' + error.message);
        console.error(error);
    });

function restoreChat() {
    const results = document.getElementById('AiResults');

    if (!savedChat.length || !results) return;

    results.hidden = false;
    results.textContent = savedChat.map(message =>
        (message.role === "user" ? "You: " : "Coolaura AI: ") + message.text
    ).join("\n\n");
}

function debug() {
    document.getElementById('debugContainer').style.display = 'block';
}
window.askCoolaura = askCoolaura;
window.saveChat = saveChat;
window.aura = aura;
window.plusAura = plusAura;

window.checkTheme = checkTheme;
window.checkL = checkL;
window.toggleTheme = toggleTheme;
window.toggleG = toggleG;

window.checkWallpaper = checkWallpaper;
window.setWP = setWP;

window.checkPalette = checkPalette;
window.setPalette = setPalette;

window.bwT = bwT;
window.WebSearch = WebSearch;
window.askCoolaura = askCoolaura;
window.restoreChat = restoreChat;
window.debug = debug;