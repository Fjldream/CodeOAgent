// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
"use strict";

// Recording is opt-in for an App. The service operator owns the directory.
// Do not use a script's own log text, error string or return value as proof of a write.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const AsyncLocalStorage = require("async_hooks").AsyncLocalStorage;
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const key = /^[A-Za-z0-9_-]{1,128}$/;
const maxFile = 524288;
const guardLoadedAt = Date.now();

function writer(directory) {
    const file = path.join(directory, "executions.jsonl");
    const pending = [];
    let flushing = false;
    async function flush() {
        if (flushing) return;
        flushing = true;
        try {
            while (pending.length) {
                const chunk = pending.splice(0, 8).join("");
                const stat = await fs.promises.lstat(file).catch(err => {
                    if (err.code !== "ENOENT") throw err;
                });
                if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error("invalid receipt file");
                if (stat && stat.size + Buffer.byteLength(chunk) > maxFile)
                    await fs.promises.rename(file, file + ".1");
                const flags = fs.constants.O_APPEND | fs.constants.O_WRONLY | fs.constants.O_CREAT |
                    (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0);
                await fs.promises.appendFile(file, chunk, { flag: flags, mode: 0o640 });
            }
        } catch (_) {
            pending.length = 0;
        } finally {
            flushing = false;
        }
    }
    return record => {
        if (pending.length >= 128) return;
        pending.push(JSON.stringify(record) + "\n");
        flush();
    };
}

function attach() {
    if (!AsyncLocalStorage || !global.execProjectPath) return;
    const projectPath = fs.realpathSync(global.execProjectPath);
    const appRoot = path.dirname(projectPath);
    const app = path.basename(appRoot);
    const project = path.basename(path.dirname(appRoot));
    const sdb = path.resolve(appRoot, "../../..");
    if (!key.test(app) || !key.test(project) ||
        path.join(sdb, "kingcalculation", project, app, "project") !== projectPath) return;
    const directory = path.join(sdb, "assistant-calculation", project, app);
    if (!fs.existsSync(directory) || fs.realpathSync(directory) !== directory || !fs.statSync(directory).isDirectory()) return;
    const write = writer(directory);
    const active = new AsyncLocalStorage();
    const files = new WeakMap();
    const session = crypto.randomBytes(8).toString("hex");
    let sequence = 0;
    function digest(file) {
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > 240000 || Math.floor(stat.mtimeMs) > guardLoadedAt) return;
        return hash(fs.readFileSync(file));
    }
    const access = digest(path.join(projectPath, "Common", "dataAccess.json"));
    if (!access) return;
    function identify(fn) {
        if (files.has(fn)) return files.get(fn);
        const matches = Object.keys(require.cache).filter(file =>
            path.dirname(file) === projectPath && file.endsWith(".js") && require.cache[file].exports === fn);
        if (matches.length === 1) {
            const name = path.basename(matches[0]);
            const source = digest(matches[0]);
            if (source) files.set(fn, { file: hash(name), digest: source });
        }
        if (!files.has(fn)) files.set(fn, null);
        return files.get(fn);
    }

    // Never read V or evaluate getters. Keep only digests of the alias/point pairs and the call-level code.
    function noteCall(run, method, args) {
        if (run.calls.length >= 16 || !Array.isArray(args[1]) || typeof args[0] !== "string") {
            run.partial = true;
            return;
        }
        const call = { method, points: [], state: "pending" };
        run.calls.push(call);
        const input = args[1];
        for (let i = 0; i < input.length; i++) {
            if (run.remaining <= 0) { run.partial = true; break; }
            run.remaining--;
            const item = Object.getOwnPropertyDescriptor(input, i);
            const point = method.includes("Query") ? item : item && item.value &&
                Object.getOwnPropertyDescriptor(item.value, "N");
            if (!point || typeof point.value !== "string") { run.partial = true; continue; }
            call.points.push(hash(JSON.stringify([args[0], point.value])));
        }
        return call;
    }
    function observe(method) {
        const original = global[method];
        if (typeof original !== "function") return;
        global[method] = function (alias, points, output) {
            const run = active.getStore();
            if (!run || run.closed) return original.apply(this, arguments);
            let call;
            try { call = noteCall(run, method, arguments); } catch (_) { run.partial = true; }
            if (!call) return original.apply(this, arguments);
            function settle(code) {
                if (run.closed) return;
                call.state = Number.isSafeInteger(code) ? "returned" : "unknown";
                if (call.state === "returned") call.code = code;
            }
            const callback = method.startsWith("Asyn");
            const args = Array.prototype.slice.call(arguments);
            if (callback && typeof output === "function") {
                args[2] = function (code) {
                    settle(code);
                    return output.apply(this, arguments);
                };
            }
            try {
                const result = original.apply(this, args);
                if (result instanceof Promise) {
                    return result.then(value => {
                        if (!callback) settle(value);
                        return value;
                    }, error => {
                        if (!run.closed) call.state = "threw";
                        throw error;
                    });
                }
                if (!callback) settle(result);
                return result;
            } catch (error) {
                call.state = "threw";
                throw error;
            }
        };
    }
    for (const prefix of ["KIO", "KS", "AsynKIO", "AsynKS"]) {
        observe(prefix + "QueryDatas");
        observe(prefix + "UpdateDatas");
    }
    return function execute(fn, invoke) {
        let identity;
        try { identity = identify(fn); } catch (_) { /* No trustworthy file match. */ }
        if (!identity) return active.run(null, invoke);
        const run = { id: session + "-" + (++sequence), start: Date.now(), calls: [], remaining: 96, partial: false };
        function finish(state) {
            run.closed = true;
            try {
                write({ schema: 1, app, project, access, file: identity.file, digest: identity.digest,
                    id: run.id, start: run.start, end: Date.now(), state, calls: run.calls, partial: run.partial });
            } catch (_) { /* Storage errors cannot change the script result. */ }
        }
        return active.run(run, function () {
            let result;
            try { result = invoke(); }
            catch (error) { finish("threw"); throw error; }
            return Promise.resolve(result).then(value => {
                finish("returned");
                return value;
            }, error => {
                finish("threw");
                throw error;
            });
        });
    };
}

let execute;
module.exports = function (fn, invoke) {
    if (!execute) {
        execute = function (_fn, call) { return call(); };
        try { execute = attach() || execute; } catch (_) { /* Keep the native guard. */ }
    }
    return execute(fn, invoke);
};
// end
