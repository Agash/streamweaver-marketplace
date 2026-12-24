/** What the scripts tell GitHub Actions. Texts from packages are untrusted and must not read as commands. */
import { appendFileSync } from "node:fs";

const escape = (text) => String(text).replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");

export function reportError(file, message) {
  console.log(`::error file=${escape(file).replaceAll(":", "%3A").replaceAll(",", "%2C")}::${escape(message)}`);
}

/** Adds to the page of the run, as a block of text that is shown as it is. */
export function summarize(title, value) {
  const text = JSON.stringify(value, null, 2).replaceAll("`", "\\u0060");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${title}\n\n\`\`\`json\n${text}\n\`\`\`\n\n`);
}

/** Hands a value of one line to the next steps. */
export function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}
