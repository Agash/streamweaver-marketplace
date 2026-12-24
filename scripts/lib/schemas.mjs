import { readFileSync } from "node:fs";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const read = (name) => JSON.parse(readFileSync(new URL(`../../schema/${name}.schema.json`, import.meta.url), "utf8"));

const ajv = new Ajv({ allErrors: true, allowUnionTypes: true });
addFormats(ajv);
const validators = {
  manifest: ajv.compile(read("manifest")),
  listing: ajv.compile(read("listing")),
  catalog: ajv.compile(read("catalog")),
};

/** Checks a document against one of the schemas. Throws with everything that is wrong in it. */
export function check(schema, value, file) {
  const validate = validators[schema];
  if (validate(value)) return;
  const problems = validate.errors.map(({ instancePath, message, params }) => {
    const extra = params.additionalProperty ?? params.unevaluatedProperty;
    return `${instancePath || "the document"} ${message}${extra === undefined ? "" : ` ("${extra}")`}`;
  });
  throw new Error(`${file}: ${[...new Set(problems)].join("; ")}`);
}
