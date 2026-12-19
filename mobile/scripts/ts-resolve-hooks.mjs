// Lets `node --test` import extensionless relative .ts files (matches the TS/Metro style used in src/).
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    // A bare './theme' can name both theme.ts and a theme/ folder; Node reports the folder as an unsupported dir import.
    const missing = err?.code === 'ERR_MODULE_NOT_FOUND' || err?.code === 'ERR_UNSUPPORTED_DIR_IMPORT';
    if (missing && /^\.{1,2}\//.test(specifier)) {
      for (const suffix of ['.ts', '/index.ts']) {
        try {
          return await nextResolve(specifier + suffix, context);
        } catch {
          // try next suffix
        }
      }
    }
    throw err;
  }
}
