
import { env } from "@huggingface/transformers";
import { Txt2ImgWorkerClient } from "web-txt2img";

env.allowLocalModels = false;
env.allowRemoteModels = true;
env.remoteHost = "https://huggingface.co/";
env.remotePathTemplate = "{model}/resolve/{revision}/";
env.useBrowserCache = true;

const ai = Txt2ImgWorkerClient.createDefault();

let ready = false;
let generating = false;

function log(message, type = "INFO") {
    if (window.debugLog) {
        window.debugLog(message, type);
    } else {
        console.log(message);
    }
}

log("Image generation module initialized.");

window.generateImage = async prompt => {
    const results = document.getElementById("messages");

    if (!prompt) {
        log("Empty image prompt.", "WARN");
        return;
    }

    if (generating) {
        log("Image generation already in progress.", "WARN");
        return;
    }

    generating = true;

    const status = document.createElement("div");
    status.className = "aiMessage";
    status.textContent = "Generating image...";
    results.appendChild(status);

    results.scrollTop = results.scrollHeight;

    log(`Image generation requested: ${prompt}`);

    try {
        if (!ready) {
            log("Starting SD-Turbo model loading.");

            const result = await ai.load(
                "sd-turbo",
                { backendPreference: ["webgpu"] },
                progress => {
                    log(`SD-Turbo loading: ${JSON.stringify(progress)}`, "PROGRESS");
                }
            );

            log(`SD-Turbo loading finished: ${JSON.stringify(result)}`);

            if (!result.ok) {
                throw new Error(result.message);
            }

            ready = true;
            log("SD-Turbo is ready.");
        }

        const enhancedPrompt = `
Create a coherent, well-composed image.
Follow this description closely: ${prompt}.
Ensure objects have consistent shapes, proportions, and details.
Keep the scene visually organized and avoid random objects,
distorted elements, inconsistent lighting, and unwanted details.
`;

        log("Starting image generation.");

        const { promise } = ai.generate({
            prompt: enhancedPrompt,
            width: 512,
            height: 512,
            num_inference_steps: 1
        });

        const result = await promise;

        if (!result.ok) {
            throw new Error(result.message);
        }

        status.remove();

        const img = document.createElement("img");
        img.src = URL.createObjectURL(result.blob);
        img.style.width = "100%";
        img.style.borderRadius = "4vmin";

        const imageMessage = document.createElement("div");
        imageMessage.className = "aiMessage";
        imageMessage.appendChild(img);

        results.appendChild(imageMessage);
        results.scrollTop = results.scrollHeight;

        log("Image generation completed successfully.");

    } catch (error) {
        status.textContent = "Image generation failed: " + error.message;
        log(`Image generation failed: ${error.stack || error}`, "ERROR");

    } finally {
        generating = false;
    }
};
