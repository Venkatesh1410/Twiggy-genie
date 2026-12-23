import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const extensions = [".ts", ".tsx", ".js", ".mjs", ".json"];

function withExtension(specifier, parentURL) {
  if (!parentURL) return null;
  const parentPath = fileURLToPath(parentURL);
  const resolved = path.resolve(path.dirname(parentPath), specifier);
  if (existsSync(resolved) && !resolved.endsWith("/")) {
    return pathToFileURL(resolved).href;
  }
  for (const ext of extensions) {
    if (existsSync(resolved + ext)) {
      return pathToFileURL(resolved + ext).href;
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const mapped = path.resolve(process.cwd(), "src", specifier.slice(2));
    for (const ext of ["", ...extensions]) {
      const candidate = mapped + ext;
      if (existsSync(candidate)) {
        return { shortCircuit: true, url: pathToFileURL(candidate).href };
      }
    }
  }

  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    !path.extname(specifier)
  ) {
    const url = withExtension(specifier, context.parentURL);
    if (url) return { shortCircuit: true, url };
  }

  return nextResolve(specifier, context);
}
