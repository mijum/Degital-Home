import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT_DIR = process.cwd();
const EXTENSIONS = ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json'];

function tryResolveFile(candidatePath) {
  if (existsSync(candidatePath) && statSync(candidatePath).isFile()) {
    return pathToFileURL(candidatePath).href;
  }
  for (const ext of EXTENSIONS) {
    const withExt = `${candidatePath}${ext}`;
    if (existsSync(withExt) && statSync(withExt).isFile()) {
      return pathToFileURL(withExt).href;
    }
  }
  if (existsSync(candidatePath) && statSync(candidatePath).isDirectory()) {
    for (const ext of EXTENSIONS) {
      const indexFile = path.join(candidatePath, `index${ext}`);
      if (existsSync(indexFile) && statSync(indexFile).isFile()) {
        return pathToFileURL(indexFile).href;
      }
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') {
    const emptyPath = path.join(
      ROOT_DIR,
      'node_modules',
      'server-only',
      'empty.js'
    );
    // The package is a guard with an empty module for server code. When it is not installed
    // (it is declared in package.json; Next.js bundles its own copy), use an empty module.
    return {
      url: existsSync(emptyPath)
        ? pathToFileURL(emptyPath).href
        : 'data:text/javascript,export%20%7B%7D%3B',
      shortCircuit: true,
    };
  }

  if (specifier.startsWith('next/')) {
    const subPath = specifier.slice('next/'.length);
    const nextCandidate = path.join(ROOT_DIR, 'node_modules', 'next', subPath);
    const resolvedNext = tryResolveFile(nextCandidate);
    if (resolvedNext) {
      return {
        url: resolvedNext,
        shortCircuit: true,
      };
    }
  }

  if (specifier.startsWith('@backend/')) {
    const rel = specifier.slice('@backend/'.length);
    const resolved = tryResolveFile(path.join(ROOT_DIR, 'backend', rel));
    if (resolved) {
      return {
        url: resolved,
        shortCircuit: true,
      };
    }
  }

  if (specifier.startsWith('@/')) {
    const rel = specifier.slice(2);
    const target = path.join(ROOT_DIR, 'src', rel);
    const resolved = tryResolveFile(target);
    if (resolved) {
      return {
        url: resolved,
        shortCircuit: true,
      };
    }
  }

  if (
    (specifier.startsWith('./') || specifier.startsWith('../')) &&
    context.parentURL &&
    context.parentURL.startsWith('file:')
  ) {
    const parentDir = path.dirname(fileURLToPath(context.parentURL));
    const candidate = path.resolve(parentDir, specifier);
    const resolved = tryResolveFile(candidate);
    if (resolved) {
      return {
        url: resolved,
        shortCircuit: true,
      };
    }
  }

  return nextResolve(specifier, context);
}
