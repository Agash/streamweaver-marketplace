import { setTimeout as wait } from "node:timers/promises";

/** The largest package that is read. */
const maxBytes = 1024 * 1024 * 1024;

/** Downloads a file into memory. A server that does not answer is asked again, so a short outage is no failure. */
export async function download(url, { attempts = 3, pauseMs = 5000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await downloadOnce(url);
    } catch (error) {
      if (error.isFinal === true || attempt === attempts) throw error;
      await wait(pauseMs * attempt);
    }
  }
}

async function downloadOnce(url) {
  const response = await fetch(url);
  if (!response.ok) {
    // A client error stays the same on the next attempt; a server's own trouble may pass.
    throw Object.assign(new Error(`${url} answered ${response.status}.`), { isFinal: response.status < 500 && response.status !== 429 });
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error(`${url} is larger than ${maxBytes} bytes.`), { isFinal: true });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

/** Asks whether a page exists, such as the one where a package is sold. */
export async function reach(url) {
  const response = await fetch(url);
  await response.body?.cancel();
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
}
