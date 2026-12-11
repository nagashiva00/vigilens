const appPaths = ["/communities", "/explore", "/notifications", "/profile", "/settings"];
const origin = "https://vigilens.invalid";

export function returnPath(value: unknown) {
  if (typeof value !== "string" || value.length > 2048 || !value.startsWith("/") || /[\\\s]/.test(value) || value.includes("\0")) return "/";
  try {
    const path = new URL(value, origin);
    if (path.origin !== origin || value.startsWith("//")) return "/";
    if (path.pathname === "/" || appPaths.some((entry) => path.pathname === entry || path.pathname.startsWith(`${entry}/`))) {
      return path.pathname + path.search;
    }
  } catch { /* Use Home when the destination is malformed. */ }
  return "/";
}
