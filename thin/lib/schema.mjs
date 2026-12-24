// Minimal JSON Schema validation for role outputs (the subset the schemas in thin/schemas use):
// type, properties, required, items, enum, minItems. Returns a list of error strings.
export function validate(schema, value, path = "$") {
  const errors = [];
  const types = [].concat(schema.type ?? []);
  if (types.length && !types.some((t) => isType(value, t))) {
    errors.push(`${path}: expected ${types.join("|")}, got ${describe(value)}`);
    return errors;
  }
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: must be one of ${schema.enum.join(", ")}`);
  if (isType(value, "object")) {
    for (const key of schema.required ?? []) if (!(key in value)) errors.push(`${path}: missing required "${key}"`);
    for (const [key, sub] of Object.entries(schema.properties ?? {})) {
      if (key in value && value[key] !== undefined) errors.push(...validate(sub, value[key], `${path}.${key}`));
    }
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: needs at least ${schema.minItems} items`);
    if (schema.items) value.forEach((v, i) => errors.push(...validate(schema.items, v, `${path}[${i}]`)));
  }
  return errors;
}

function isType(v, t) {
  switch (t) {
    case "object": return typeof v === "object" && v !== null && !Array.isArray(v);
    case "array": return Array.isArray(v);
    case "string": return typeof v === "string";
    case "integer": return Number.isInteger(v);
    case "number": return typeof v === "number";
    case "boolean": return typeof v === "boolean";
    case "null": return v === null;
    default: return true;
  }
}

const describe = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
