// Small strict checkers for data nobody has vetted. Each takes (value, where)
// and returns findings as text, `[]` when the value is fine. An object refuses
// any field it does not know.
const show = (value) => JSON.stringify(value)?.slice(0, 60) ?? String(value);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export const number = (low, high) => (value, where) =>
  typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high
    ? []
    : [`${where} is ${show(value)}, must be a number from ${low} to ${high}`];

export const whole = (low, high) => (value, where) =>
  Number.isInteger(value) && value >= low && value <= high
    ? []
    : [`${where} is ${show(value)}, must be a whole number from ${low} to ${high}`];

export const flag = (value, where) =>
  typeof value === 'boolean' ? [] : [`${where} is ${show(value)}, must be true or false`];

export const text = (pattern, what) => (value, where) =>
  typeof value === 'string' && pattern.test(value)
    ? []
    : [`${where} is ${show(value)}, must be ${what}`];

export const oneOf = (choices) => (value, where) =>
  choices.includes(value)
    ? []
    : [`${where} is ${show(value)}, must be one of ${choices.join(', ')}`];

export const list = (each, low, high) => (value, where) => {
  if (!Array.isArray(value) || value.length < low || value.length > high)
    return [`${where} must be a list of ${low} to ${high}`];
  return value.flatMap((item, i) => each(item, `${where}[${i}]`));
};

/** A list of exactly these, in order. */
export const tuple =
  (...parts) =>
  (value, where) =>
    Array.isArray(value) && value.length === parts.length
      ? parts.flatMap((part, i) => part(value[i], `${where}[${i}]`))
      : [`${where} must be a list of ${parts.length}`];

export const object =
  (required, optional = {}) =>
  (value, where) => {
    if (!isObject(value)) return [`${where} must be an object`];
    const known = { ...required, ...optional };
    const found = Object.keys(value)
      .filter((key) => !Object.hasOwn(known, key))
      .map((key) => `${where} has an unknown field ${show(key)}`);
    for (const key of Object.keys(required))
      if (!Object.hasOwn(value, key)) found.push(`${where} has no "${key}"`);
    for (const [key, check] of Object.entries(known))
      if (Object.hasOwn(value, key)) found.push(...check(value[key], `${where}.${key}`));
    return found;
  };

/** A map whose keys match `pattern`, with `low` to `high` entries. */
export const map = (pattern, each, low, high) => (value, where) => {
  if (!isObject(value)) return [`${where} must be an object`];
  const entries = Object.entries(value);
  if (entries.length < low || entries.length > high)
    return [`${where} must have ${low} to ${high} entries`];
  return entries.flatMap(([key, item]) =>
    pattern.test(key) ? each(item, `${where}.${key}`) : [`${where} has a bad name ${show(key)}`],
  );
};

export const either = (pick) => (value, where) => pick(value)(value, where);
