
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

if (localStorage.getItem('Search Engine') === null) {
    localStorage.setItem('Search Engine', 'Google')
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

function Google() {
    localStorage.setItem('Search Engine', 'Google')
}

function Duck() {
    localStorage.setItem('Search Engine', 'Duckduckgo')
}

function Bing() {
    localStorage.setItem('Search Engine', 'Bing')
}

function Yahoo() {
    localStorage.setItem('Search Engine', 'Yahoo!')
}

function Yandex() {
    localStorage.setItem('Search Engine', 'Yandex')
}

function search() {
    let query = document.getElementById('search_input').value
    if (query.includes('https://') || query.includes('.')) {
        document.location = query
    }

    if (localStorage.getItem('Search Engine') == 'Google') {
        window.location = `https://google.com/search?q=${query}`
    } else if (localStorage.getItem('Search Engine') == 'Duckduckgo') {
        window.location = `https://duckduckgo.com/?q=${query}`
    } else if (localStorage.getItem('Search Engine') == 'Bing') {
        window.location = `https://bing.com/search?q=${query}`
    } else if (localStorage.getItem('Search Engine') == 'Yahoo!') {
        window.location = `https://yahoo.com/search?p=${query}`
    } else if (localStorage.getItem('Search Engine') == 'Yandex') {
        window.location = `https://yandex.com/search?text=${query}`
    }
}

document.getElementById('search_input').addEventListener('keydown', (event) => {
    if (event.key === "Enter") {
        event.preventDefault()
        search()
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
    const query = document.getElementById('search_input').value.trim();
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

