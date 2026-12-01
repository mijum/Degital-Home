import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT } from './env.mjs';

const BROWSER_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

export function findHeadlessBrowserPath() {
  for (const candidate of BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Lightweight zero-dependency Chrome DevTools Protocol (CDP) automation helper
 * built on Node 22 native WebSocket.
 */
export class CdpBrowser {
  constructor() {
    this.proc = null;
    this.ws = null;
    this.userDataDir = null;
    this.sessionId = null;
    this.targetId = null;
    this.msgId = 0;
    this.pending = new Map();
    this.eventListeners = new Map();
    this.errors = {
      consoleErrors: [],
      hydrationErrors: [],
      exceptions: [],
      logErrors: [],
      serverErrors: [],
    };
  }

  static async launch() {
    const exePath = findHeadlessBrowserPath();
    if (!exePath) {
      throw new Error('No Chromium-based browser (Chrome or Edge) found for CDP testing.');
    }

    const browser = new CdpBrowser();
    const tmpBase = path.join(PROJECT_ROOT, 'tests', 'e2e');
    fs.mkdirSync(tmpBase, { recursive: true });
    browser.userDataDir = path.join(
      tmpBase,
      `.tmp-cdp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
    );
    fs.mkdirSync(browser.userDataDir, { recursive: true });

    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-sync',
      '--window-size=1440,900',
      '--remote-debugging-port=0',
      `--user-data-dir=${browser.userDataDir}`,
      'about:blank',
    ];

    browser.proc = spawn(exePath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    const wsUrl = await new Promise((resolve, reject) => {
      let stderrBuf = '';
      const timer = setTimeout(() => {
        reject(new Error(`Timed out waiting for CDP DevTools URL. Output: ${stderrBuf}`));
      }, 15000);

      const onData = (chunk) => {
        stderrBuf += chunk.toString('utf8');
        const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/i);
        if (match) {
          clearTimeout(timer);
          browser.proc.stderr.off('data', onData);
          resolve(match[1]);
        }
      };

      browser.proc.stderr.on('data', onData);
      browser.proc.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Browser exited early with code ${code}. Output: ${stderrBuf}`));
      });
    });

    await browser._connect(wsUrl);
    return browser;
  }

  async _connect(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WebSocket connect timeout')), 10000);
      this.ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
      this.ws.addEventListener('error', (err) => {
        clearTimeout(timer);
        reject(new Error(`WebSocket error: ${err?.message || 'unknown'}`));
      }, { once: true });
    });

    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id !== undefined) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) {
            entry.reject(new Error(`CDP ${entry.method} failed: ${msg.error.message}`));
          } else {
            entry.resolve(msg.result);
          }
        }
        return;
      }

      if (msg.method) {
        this._handleEvent(msg.method, msg.params || {});
        const listeners = this.eventListeners.get(msg.method);
        if (listeners) {
          for (const cb of [...listeners]) {
            cb(msg.params || {});
          }
        }
      }
    });

    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    this.targetId = targetId;
    const { sessionId } = await this.send('Target.attachToTarget', {
      targetId,
      flatten: true,
    });
    this.sessionId = sessionId;

    await this.send('Page.enable', {}, sessionId);
    await this.send('Runtime.enable', {}, sessionId);
    await this.send('Log.enable', {}, sessionId);
    await this.send('Network.enable', {}, sessionId);
  }

  _handleEvent(method, params) {
    const hydrationRe = /hydration|did not match|Minified React error #418|#423|#425/i;

    if (method === 'Runtime.consoleAPICalled') {
      const text = (params.args || [])
        .map((a) => a.value ?? a.description ?? '')
        .join(' ')
        .trim();
      if (params.type === 'error') {
        this.errors.consoleErrors.push(text || 'console.error');
        if (hydrationRe.test(text)) {
          this.errors.hydrationErrors.push(text);
        }
      } else if (params.type === 'warning' && hydrationRe.test(text)) {
        this.errors.hydrationErrors.push(text);
      }
    } else if (method === 'Runtime.exceptionThrown') {
      const d = params.exceptionDetails || {};
      const msg = d.exception?.description || d.text || 'Uncaught exception';
      this.errors.exceptions.push(msg);
      if (hydrationRe.test(msg)) {
        this.errors.hydrationErrors.push(msg);
      }
    } else if (method === 'Log.entryAdded') {
      const entry = params.entry || {};
      if (entry.level === 'error') {
        const text = `${entry.source || 'log'}: ${entry.text || ''}`;
        this.errors.logErrors.push(text);
        if (hydrationRe.test(text)) {
          this.errors.hydrationErrors.push(text);
        }
      }
    } else if (method === 'Network.responseReceived') {
      const resp = params.response || {};
      if (resp.status >= 500) {
        this.errors.serverErrors.push(`${resp.status} ${resp.url}`);
      }
    }
  }

  send(method, params = {}, sessionId = undefined) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error(`CDP socket not open for ${method}`));
        return;
      }
      const id = ++this.msgId;
      this.pending.set(id, { resolve, reject, method });
      const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
      this.ws.send(JSON.stringify(payload));
    });
  }

  onceEvent(method, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);

      const handler = (params) => {
        clearTimeout(timer);
        off();
        resolve(params);
      };

      const off = () => {
        const set = this.eventListeners.get(method);
        if (set) set.delete(handler);
      };

      if (!this.eventListeners.has(method)) {
        this.eventListeners.set(method, new Set());
      }
      this.eventListeners.get(method).add(handler);
    });
  }

  async goto(url, timeoutMs = 15000) {
    const loadPromise = this.onceEvent('Page.loadEventFired', timeoutMs);
    await this.send('Page.navigate', { url }, this.sessionId);
    await loadPromise;
    await this.waitForFunction(() => document.readyState === 'complete', timeoutMs);
    await sleep(250);
  }

  async reload(timeoutMs = 15000) {
    const loadPromise = this.onceEvent('Page.loadEventFired', timeoutMs);
    await this.send('Page.reload', {}, this.sessionId);
    await loadPromise;
    await this.waitForFunction(() => document.readyState === 'complete', timeoutMs);
    await sleep(250);
  }

  async evaluate(fnOrExpr, arg = undefined) {
    const expression =
      typeof fnOrExpr === 'function'
        ? `(${fnOrExpr.toString()})(${arg !== undefined ? JSON.stringify(arg) : ''})`
        : String(fnOrExpr);

    const res = await this.send(
      'Runtime.evaluate',
      {
        expression,
        awaitPromise: true,
        returnByValue: true,
      },
      this.sessionId
    );

    if (res.exceptionDetails) {
      throw new Error(
        `Browser evaluate error: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`
      );
    }
    return res.result?.value;
  }

  async waitForSelector(selector, timeoutMs = 8000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const found = await this.evaluate((sel) => Boolean(document.querySelector(sel)), selector);
      if (found) return true;
      await sleep(100);
    }
    throw new Error(`Timed out waiting for selector: ${selector}`);
  }

  async waitForFunction(fn, timeoutMs = 8000, arg = undefined) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await this.evaluate(fn, arg);
      if (ok) return true;
      await sleep(100);
    }
    throw new Error(`Timed out waiting for condition after ${timeoutMs}ms`);
  }

  async click(selector) {
    await this.waitForSelector(selector);
    const clicked = await this.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      el.click();
      return true;
    }, selector);
    if (!clicked) {
      throw new Error(`Could not click selector: ${selector}`);
    }
    await sleep(150);
  }

  async clickByText(selector, textMatch) {
    await this.waitForSelector(selector);
    const clicked = await this.evaluate(
      ({ sel, text }) => {
        const els = Array.from(document.querySelectorAll(sel));
        const target = els.find((el) => (el.textContent || '').includes(text));
        if (!target) return false;
        target.scrollIntoView({ block: 'center' });
        target.click();
        return true;
      },
      { sel: selector, text: textMatch }
    );
    if (!clicked) {
      throw new Error(`Could not find ${selector} containing "${textMatch}"`);
    }
    await sleep(150);
  }

  async fill(selector, value) {
    await this.waitForSelector(selector);
    await this.evaluate(
      ({ sel, val }) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error(`Missing element ${sel}`);
        el.focus();
        const proto =
          el instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) {
          setter.call(el, val);
        } else {
          el.value = val;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      },
      { sel: selector, val: value }
    );
    await sleep(80);
  }

  async select(selector, value) {
    await this.waitForSelector(selector);
    await this.evaluate(
      ({ sel, val }) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error(`Missing select ${sel}`);
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
        if (setter) {
          setter.call(el, val);
        } else {
          el.value = val;
        }
        el.dispatchEvent(new Event('change', { bubbles: true }));
      },
      { sel: selector, val: value }
    );
    await sleep(120);
  }

  async textContent(selector) {
    await this.waitForSelector(selector);
    return this.evaluate((sel) => (document.querySelector(sel)?.textContent || '').trim(), selector);
  }

  async currentUrl() {
    return this.evaluate(() => window.location.href);
  }

  clearErrors() {
    this.errors = {
      consoleErrors: [],
      hydrationErrors: [],
      exceptions: [],
      logErrors: [],
      serverErrors: [],
    };
  }

  getErrors() {
    return {
      consoleErrors: [...this.errors.consoleErrors],
      hydrationErrors: [...this.errors.hydrationErrors],
      exceptions: [...this.errors.exceptions],
      logErrors: [...this.errors.logErrors],
      serverErrors: [...this.errors.serverErrors],
    };
  }

  async close() {
    try {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.close();
      }
    } catch {
      // ignore
    }
    if (this.proc && !this.proc.killed) {
      try {
        if (process.platform === 'win32' && this.proc.pid) {
          execFileSync('taskkill', ['/PID', String(this.proc.pid), '/T', '/F'], {
            stdio: 'ignore',
          });
        } else {
          this.proc.kill('SIGKILL');
        }
      } catch {
        // ignore if already exited
      }
    }
    if (this.userDataDir) {
      for (let i = 0; i < 5; i++) {
        try {
          fs.rmSync(this.userDataDir, { recursive: true, force: true });
          break;
        } catch {
          await sleep(150);
        }
      }
    }
  }
}
