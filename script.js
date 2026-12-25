
import ExifReader from 'exifreader';
import JSZip from 'jszip';

const imageInput = document.getElementById("imageInput");
const uploadBox = document.querySelector(".upload-box");
const batchResults = document.getElementById("batchResults");
const batchSummary = document.getElementById("batchSummary");
const qualitySlider = document.getElementById("qualitySlider");
const qualityValue = document.getElementById("qualityValue");
const maxWidthInput = document.getElementById("maxWidth");
const maxHeightInput = document.getElementById("maxHeight");
const outputFormatInput = document.getElementById("outputFormat");
const downloadAllButton = document.getElementById("downloadAllButton");


qualitySlider.addEventListener("input", function () {
    qualityValue.textContent = qualitySlider.value + "%";
});

let processedImages = [];
let imageCounter = 0;

imageInput.addEventListener("change", function () {
    handleFiles(imageInput.files);
    imageInput.value = "";
});
async function handleFiles(files) {

    const imageFiles = Array.from(files).filter(file =>
        ["image/jpeg", "image/png"].includes(file.type)
    );

    if (imageFiles.length === 0) {
        alert("Please select JPEG or PNG images.");
        return;
    }

    for (const file of imageFiles) {
        await processImage(file);
    }

    updateSummary();
}

uploadBox.addEventListener("dragover", function (event) {
    event.preventDefault();
    uploadBox.classList.add("drag-over");
});

uploadBox.addEventListener("dragleave", function (event) {
    if (!uploadBox.contains(event.relatedTarget)) {
        uploadBox.classList.remove("drag-over");
    }
});

uploadBox.addEventListener("drop", function (event) {
    event.preventDefault();

    uploadBox.classList.remove("drag-over");

    handleFiles(event.dataTransfer.files);
});

async function processImage(file) {

    imageCounter++;

    const imageId = imageCounter;

    const originalURL = URL.createObjectURL(file);

    let metadataHTML = "";

    try {
        const tags = await ExifReader.load(file);

        if (Object.keys(tags).length === 0) {
            metadataHTML = "<p>No metadata found in this image.</p>";
        } else {

            for (const key in tags) {

                const description =
                    tags[key].description ?? "Not available";

                const item = document.createElement("p");

                item.textContent = key + ": " + description;

                metadataHTML += item.outerHTML;
            }
        }

    } catch (error) {
        console.error("Metadata error:", error);
        metadataHTML = "<p>Unable to read metadata.</p>";
    }

    const img = new Image();

    await new Promise((resolve, reject) => {

        img.onload = resolve;
        img.onerror = reject;

        img.src = originalURL;

    }).catch(error => {
        URL.revokeObjectURL(originalURL);
        console.error("Image loading failed:", error);
    });

    if (!img.complete || !img.naturalWidth) {
        return;
    }


    const originalWidth = img.naturalWidth;
    const originalHeight = img.naturalHeight;

    const maxWidth = Number(maxWidthInput.value) || originalWidth;
    const maxHeight = Number(maxHeightInput.value) || originalHeight;

    const resizeRatio = Math.min(
        1,
        maxWidth / originalWidth,
        maxHeight / originalHeight
    );

    const newWidth = Math.round(originalWidth * resizeRatio);
    const newHeight = Math.round(originalHeight * resizeRatio);

    const canvas = document.createElement("canvas");

    canvas.width = newWidth;
    canvas.height = newHeight;

    const context = canvas.getContext("2d");

    context.drawImage(
        img,
        0,
        0,
        newWidth,
        newHeight
    );

    const quality = Number(qualitySlider.value) / 100;

    const selectedFormat = outputFormatInput.value;

    const cleanedBlob = await new Promise(resolve => {

        canvas.toBlob(resolve, selectedFormat, quality);

    });
    if (!cleanedBlob) {
        URL.revokeObjectURL(originalURL);
        console.error("Image cleaning failed:", file.name);
        return;
    }
    const cleanedURL = URL.createObjectURL(cleanedBlob);

    const card = document.createElement("div");

    card.className = "result-card batch-image-card";

    const heading = document.createElement("h3");
    heading.textContent = file.name;

    const fileInfo = document.createElement("p");

    fileInfo.textContent =
        "Original size: " +
        (file.size / 1024).toFixed(2) +
        " KB";

    const originalHeading = document.createElement("h4");
    originalHeading.textContent = "Original Image";

    const originalPreview = document.createElement("img");
    originalPreview.src = originalURL;
    originalPreview.className = "batch-preview";


    const cleanedHeading = document.createElement("h4");
    cleanedHeading.textContent = "Cleaned Image";

    const cleanedPreview = document.createElement("img");
    cleanedPreview.src = cleanedURL;
    cleanedPreview.className = "batch-preview";


    const cleanedSize = document.createElement("p");

    cleanedSize.textContent =
        "Cleaned size: " +
        (cleanedBlob.size / 1024).toFixed(2) +
        " KB";


    const metadataHeading = document.createElement("h4");
    metadataHeading.textContent = "Extracted Metadata";
    metadataHeading.id = "metadataInfo";

    const metadataContainer = document.createElement("div");
    metadataContainer.className = "batch-metadata";

    metadataContainer.innerHTML = metadataHTML;


    const downloadButton = document.createElement("button");

    downloadButton.textContent = "Download Cleaned Image";

    downloadButton.addEventListener("click", function () {

        const link = document.createElement("a");

        link.href = cleanedURL;

        const extension = cleanedBlob.type.split("/")[1];

        const fileName = file.name.replace(/\.[^/.]+$/, "");

        link.download = "cleaned-" + fileName + "." + extension;

        link.click();

    });

    card.appendChild(heading);
    card.appendChild(fileInfo);
    card.appendChild(originalHeading);
    card.appendChild(originalPreview);
    card.appendChild(cleanedHeading);
    card.appendChild(cleanedPreview);
    card.appendChild(cleanedSize);
    card.appendChild(metadataHeading);
    card.appendChild(metadataContainer);
    card.appendChild(downloadButton);

    batchResults.appendChild(card);
    processedImages.push({
        id: imageId,
        name: file.name,
        originalURL: originalURL,
        cleanedURL: cleanedURL,
        cleanedBlob: cleanedBlob,
        originalSize: file.size,
        cleanedSize: cleanedBlob.size
    });

}

function updateSummary() {

    batchSummary.textContent =
        processedImages.length +
        " image(s) successfully processed.";
}
downloadAllButton.addEventListener("click", async function () {
    if (processedImages.length === 0) {
        alert("Please process at least one image first.");
        return;
    }

    const zip = new JSZip();

    processedImages.forEach((image, index) => {

        const extension = image.cleanedBlob.type.split("/")[1];

        const baseName = image.name.replace(/\.[^/.]+$/, "");

        zip.file(
            `${index + 1}-cleaned-${baseName}.${extension}`,
            image.cleanedBlob
        );

    });
    const zipBlob = await zip.generateAsync({ type: "blob" });

    const zipURL = URL.createObjectURL(zipBlob);

    const link = document.createElement("a");

    link.href = zipURL;
    link.download = "MetaClean-Processed-Images.zip";

    link.click();

    URL.revokeObjectURL(zipURL);
});
