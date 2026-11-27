const DEFAULT_APP_ORIGIN = process.env.NEXT_PUBLIC_APP_ORIGIN?.trim();

export function normalizeAppBasePath(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || trimmed === "/") return "";
  if (
    !trimmed.startsWith("/")
    || trimmed.startsWith("//")
    || trimmed.includes("?")
    || trimmed.includes("#")
    || trimmed.includes("\\")
  ) {
    throw new Error("App base path must be an absolute pathname such as /v2");
  }

  return trimmed.replace(/\/+$/, "");
}

export const APP_BASE_PATH = normalizeAppBasePath(
  process.env.NEXT_PUBLIC_APP_BASE_PATH,
);

function assertInternalPath(path: string): void {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) {
    throw new Error(`Expected an internal absolute path, received: ${path}`);
  }
}

export function appPath(path: string, basePath = APP_BASE_PATH): string {
  assertInternalPath(path);
  const normalizedBasePath = normalizeAppBasePath(basePath);
  if (!normalizedBasePath) return path;

  if (
    path === normalizedBasePath
    || path.startsWith(`${normalizedBasePath}/`)
    || path.startsWith(`${normalizedBasePath}?`)
    || path.startsWith(`${normalizedBasePath}#`)
  ) {
    return path;
  }

  return path === "/" ? normalizedBasePath : `${normalizedBasePath}${path}`;
}

export function appResourceUrl(url: string, basePath = APP_BASE_PATH): string {
  return url.startsWith("/") && !url.startsWith("//")
    ? appPath(url, basePath)
    : url;
}

export function stripAppBasePath(
  path: string,
  basePath = APP_BASE_PATH,
): string {
  assertInternalPath(path);
  const normalizedBasePath = normalizeAppBasePath(basePath);
  if (!normalizedBasePath) return path;
  if (path === normalizedBasePath) return "/";
  if (path.startsWith(`${normalizedBasePath}/`)) {
    return path.slice(normalizedBasePath.length);
  }
  if (
    path.startsWith(`${normalizedBasePath}?`)
    || path.startsWith(`${normalizedBasePath}#`)
  ) {
    return `/${path.slice(normalizedBasePath.length)}`;
  }
  return path;
}

export function apiPath(path: string, basePath = APP_BASE_PATH): string {
  const canonicalPath = stripAppBasePath(path, basePath);
  if (
    canonicalPath !== "/api"
    && !canonicalPath.startsWith("/api/")
    && !canonicalPath.startsWith("/api?")
    && !canonicalPath.startsWith("/api#")
  ) {
    throw new Error(`Expected an API path, received: ${path}`);
  }
  return appPath(canonicalPath, basePath);
}

function resolveOrigin(explicitOrigin?: string): string {
  const value = explicitOrigin?.trim()
    || DEFAULT_APP_ORIGIN
    || (typeof window !== "undefined" ? window.location.origin : "");
  if (!value) {
    throw new Error(
      "An app origin is required outside the browser; pass it explicitly or set NEXT_PUBLIC_APP_ORIGIN",
    );
  }

  const url = new URL(value);
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) {
    throw new Error("App origin must be an HTTP(S) origin without credentials");
  }
  return url.origin;
}

export function absoluteAppUrl(
  path: string,
  origin?: string,
  basePath = APP_BASE_PATH,
): string {
  return new URL(appPath(path, basePath), `${resolveOrigin(origin)}/`).toString();
}
