/**
 * Payload Mapping Engine
 * Helper functions for extracting values from JSON payloads, compiling string templates,
 * and evaluating conditional expressions without unsafe dynamic execution (eval).
 */

/**
 * Extracts a value from a nested JSON payload using dot-notation or JSONPath-like syntax.
 * Examples: "action", "repository.name", "$.issue.user.login", "items[0].id"
 */
export function getValueByPath(payload: unknown, path: string): unknown {
  if (payload === null || payload === undefined) {
    return undefined;
  }

  let cleanPath = path.trim();
  if (cleanPath.startsWith("$.")) {
    cleanPath = cleanPath.slice(2);
  } else if (cleanPath.startsWith("payload.")) {
    cleanPath = cleanPath.slice(8);
  } else if (cleanPath === "$" || cleanPath === "payload") {
    return payload;
  }

  if (!cleanPath) {
    return payload;
  }

  // Convert array indexing like "items[0].name" into "items.0.name"
  cleanPath = cleanPath.replace(/\[(\d+)\]/g, ".$1");
  const keys = cleanPath.split(".").filter((k) => k.length > 0);

  let current: unknown = payload;
  for (const key of keys) {
    if (current === null || current === undefined) {
      return undefined;
    }

    if (typeof current === "object") {
      current = (current as Record<string, unknown>)[key];
    } else {
      return undefined;
    }
  }

  return current;
}

/**
 * Compiles a template string by replacing {{path}} placeholders with values extracted from payload.
 * Example: "Issue {{issue.title}} created by {{issue.user.login}}"
 */
export function compileTemplate(templateStr: string, payload: unknown): string {
  if (!templateStr) {
    return "";
  }

  return templateStr.replace(/\{\{\s*([^}]+)\s*\}\}/g, (_match, rawPath) => {
    const value = getValueByPath(payload, rawPath.trim());
    if (value === null || value === undefined) {
      return "";
    }
    if (typeof value === "object") {
      return JSON.stringify(value);
    }
    return String(value);
  });
}

/**
 * Parses and evaluates simple conditional expressions against a payload.
 * Supported operators: ==, !=, >=, <=, >, <
 * Supported values: strings ("val" or 'val'), numbers (100), booleans (true/false), null
 * Examples:
 *   - 'action == "published"'
 *   - 'repository.stargazers_count >= 100'
 *   - 'issue.draft == false'
 */
export function evaluateCondition(
  conditionStr: string | null | undefined,
  payload: unknown,
): boolean {
  if (!conditionStr || conditionStr.trim() === "") {
    return true;
  }

  const trimmed = conditionStr.trim();

  // Regex to match left-hand-side, operator, right-hand-side
  // Negative lookbehind (?<!\.) prevents method names like .includes from matching word operators
  const operatorMatch = trimmed.match(
    /^(.+?)\s*(==|!=|>=|<=|>|<|=|(?<!\.)\bincludes\b|(?<!\.)\bcontains\b|(?<!\.)\bhas\b|(?<!\.)\bin\b)\s*(.+)$/i,
  );

  if (!operatorMatch) {
    // Single expression truthy check: e.g. "active" or "$.enabled"
    const val = getValueByPath(payload, trimmed);
    return Boolean(val);
  }

  const [, lhsPath, operator, rhsRaw] = operatorMatch;
  let opLower = operator.toLowerCase();
  let cleanLhs = lhsPath.trim();

  // Normalize method-style syntax like data.segment_ids.includes = "val"
  const methodMatch = cleanLhs.match(/^(.+?)\.(includes|contains|has)$/i);
  if (methodMatch) {
    cleanLhs = methodMatch[1].trim();
    if (
      opLower === "==" ||
      opLower === "=" ||
      opLower === "includes" ||
      opLower === "contains" ||
      opLower === "has"
    ) {
      opLower = "includes";
    }
  }

  if (opLower === "in") {
    // Syntax: "val" in data.segment_ids
    let targetValue = parseLiteralValue(cleanLhs);
    if (typeof targetValue === "string" && targetValue === cleanLhs) {
      const resolvedLhs = getValueByPath(payload, cleanLhs);
      if (resolvedLhs !== undefined) {
        targetValue = resolvedLhs;
      }
    }

    const rhsTrimmed = rhsRaw.trim();
    const container =
      getValueByPath(payload, rhsTrimmed) ?? parseLiteralValue(rhsTrimmed);
    return compareInclusion(container, targetValue);
  }

  const leftValue = getValueByPath(payload, cleanLhs);
  const rightValue = parseLiteralValue(rhsRaw.trim());

  switch (opLower) {
    case "==":
    case "=":
      if (Array.isArray(leftValue)) {
        return compareInclusion(leftValue, rightValue);
      }
      return compareEquality(leftValue, rightValue);
    case "!=":
      if (Array.isArray(leftValue)) {
        return !compareInclusion(leftValue, rightValue);
      }
      return !compareEquality(leftValue, rightValue);
    case "includes":
    case "contains":
    case "has":
      return compareInclusion(leftValue, rightValue);
    case ">":
      return compareNumeric(leftValue, rightValue, (a, b) => a > b);
    case ">=":
      return compareNumeric(leftValue, rightValue, (a, b) => a >= b);
    case "<":
      return compareNumeric(leftValue, rightValue, (a, b) => a < b);
    case "<=":
      return compareNumeric(leftValue, rightValue, (a, b) => a <= b);
    default:
      return false;
  }
}

function parseLiteralValue(raw: string): unknown {
  const trimmed = raw.trim();

  // String literals enclosed in single or double quotes
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }

  // Boolean literals
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;

  // Null literal
  if (trimmed === "null") return null;

  // Numeric literals
  const num = Number(trimmed);
  if (!isNaN(num)) {
    return num;
  }

  return trimmed;
}

function compareEquality(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }
  // Coerce string comparison if one is string and numeric/boolean
  return String(left) === String(right);
}

function compareNumeric(
  left: unknown,
  right: unknown,
  comparator: (a: number, b: number) => boolean,
): boolean {
  const numLeft = Number(left);
  const numRight = Number(right);

  if (isNaN(numLeft) || isNaN(numRight)) {
    return false;
  }

  return comparator(numLeft, numRight);
}

function compareInclusion(container: unknown, target: unknown): boolean {
  if (container === null || container === undefined) {
    return false;
  }

  if (Array.isArray(container)) {
    return container.some((item) => compareEquality(item, target));
  }

  if (typeof container === "string") {
    return container.includes(String(target));
  }

  if (typeof container === "object") {
    return Object.values(container as Record<string, unknown>).some((item) =>
      compareEquality(item, target),
    );
  }

  return false;
}
