import { env } from "@xenova/transformers";
import { generateImage, Txt2ImgWorkerClient } from "web-txt2img";

env.allowLocalModels = false;
env.allowRemoteModels = true;
env.remoteHost = "https://huggingface.co/";
env.remotePathTemplate = "{model}/resolve/{revision}/";
env.useBrowserCache = true;

const ai = Txt2ImgWorkerClient.createDefault();
let ready = false;
window.generateImage = async (prompt) => {
    const results = document.getElementById("AiResults");
    results.hidden = false;
    results.textContent = "Generating image...";

    try {
        if(!ready) {
            console.log("Starting SD-Turbo load...");

            const r = await ai.load(
    "sd-turbo",
    { backendPreference: ["webgpu"] },
    p => console.log("Loading:", p)
);

console.log("SD-Turbo load finished:", r);
            if(!r.ok) {throw Error(r.message); alert(r.message);}
            ready = true;
        }

        const enhancedPrompt = `
Create a coherent, well-composed image.
Follow this description closely: ${prompt}.
Ensure objects have consistent shapes, proportions, and details.
Keep the scene visually organized and avoid random objects,
distorted elements, inconsistent lighting, and unwanted details.
`;

const { promise } = ai.generate({ prompt: enhancedPrompt });
        const r = await promise;
        if(!r.ok) {throw Error(r.message); alert(r.message)};

        results.innerHTML = "";
        const img = document.createElement('img');
        img.src = URL.createObjectURL(r.blob);
        img.style.width = "100%";
        img.style.borderRadius = '4vmin'
        results.appendChild(img)
    } catch (e) {
        results.textContent = e.message;
        console.error(e)
    }
};

window.generateImage = generateImage;