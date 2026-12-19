// Draws a picture of a trip (for WhatsApp, Facebook, Instagram) on a canvas.
// The photo is optional: if it cannot be loaded (or the browser would not let
// the picture be saved with it), the card is drawn with a colour background.

export const CARD_SIZE = 1080;

const loadImage = (src) =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

/** Splits text into lines that fit `maxWidth`, at most `maxLines` (the last ends with "..."). */
export function wrapText(context, text, maxWidth, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";

  for (const word of words) {
    const attempt = line ? `${line} ${word}` : word;
    if (line && context.measureText(attempt).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = attempt;
    }
  }
  if (line) lines.push(line);

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[\s.,]+$/, "")}...`;
    return kept;
  }
  return lines;
}

function paintBackground(context, image) {
  const size = CARD_SIZE;
  const base = context.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, "#0b2540");
  base.addColorStop(1, "#0f766e");
  context.fillStyle = base;
  context.fillRect(0, 0, size, size);

  if (image) {
    // "cover": fill the square, cropping the longer side.
    const scale = Math.max(size / image.width, size / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
  }

  const shade = context.createLinearGradient(0, size * 0.25, 0, size);
  shade.addColorStop(0, "rgba(6, 24, 38, 0)");
  shade.addColorStop(1, "rgba(6, 24, 38, 0.92)");
  context.fillStyle = shade;
  context.fillRect(0, 0, size, size);
}

/**
 * card: { title, places, dates, days, travellers, cost, imageUrl }
 * Returns a PNG Blob.
 */
export async function makeTripCard(card) {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_SIZE;
  canvas.height = CARD_SIZE;
  const context = canvas.getContext("2d");

  const image = await loadImage(card.imageUrl);
  paintBackground(context, image);

  const left = 72;
  const width = CARD_SIZE - left * 2;
  const font = '"Inter", "Segoe UI", Arial, sans-serif';

  context.textBaseline = "alphabetic";
  context.fillStyle = "#5eead4";
  context.font = `700 34px ${font}`;
  context.fillText("TripSathi", left, 100);

  context.fillStyle = "#ffffff";
  context.font = `800 84px ${font}`;
  const titleLines = wrapText(context, card.title, width, 3);
  let y = 560 - (titleLines.length - 1) * 92;
  for (const line of titleLines) {
    context.fillText(line, left, y);
    y += 92;
  }

  context.fillStyle = "#cbd5e1";
  context.font = `500 40px ${font}`;
  y += 4;
  for (const line of wrapText(context, card.places, width, 2)) {
    context.fillText(line, left, y);
    y += 52;
  }

  context.fillStyle = "#ffffff";
  context.font = `700 46px ${font}`;
  context.fillText(`${card.days} ${card.days === 1 ? "day" : "days"} · ${card.dates}`, left, 880);

  context.fillStyle = "#99f6e4";
  context.font = `600 40px ${font}`;
  context.fillText(`${card.travellers} · estimated ${card.cost}`, left, 946);

  context.fillStyle = "rgba(255, 255, 255, 0.7)";
  context.font = `500 30px ${font}`;
  context.fillText("Plan your own trip in Nepal at TripSathi", left, 1020);

  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not make the picture."))), "image/png");
    } catch (error) {
      reject(error);
    }
  });
}
