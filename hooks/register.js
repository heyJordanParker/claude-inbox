// node_modules/@cmodjs/core/runtime/claude.js
var heldLock = "Lock file is already being held";

// node_modules/@cmodjs/core/ids.js
var idText = /^\S{1,128}$/;
function idOf(name) {
  const is = (value) => typeof value === "string" && idText.test(value);
  return {
    is,
    parse: (value) => {
      if (!is(value))
        throw new Error(`${String(JSON.stringify(value))} is no ${name}: an id is 1 to 128 characters with no spaces.`);
      return value;
    }
  };
}
function serialOf(name) {
  const is = (value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  return {
    is,
    parse: (value) => {
      const number = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
      if (!is(number))
        throw new Error(`${String(JSON.stringify(value))} is no ${name}: it is a whole number from 0.`);
      return number;
    }
  };
}
var SessionId = idOf("SessionId");
var AgentId = idOf("AgentId");
var MessageId = idOf("MessageId");
var DeviceId = idOf("DeviceId");
var HarnessId = idOf("HarnessId");
var NativeId = idOf("NativeId");
function nativeOf(harness, session) {
  return { harness, id: NativeId.parse(session) };
}
var ProcessId = {
  is: (value) => typeof value === "string" && /^\d+@\S+$/.test(value) && value.length <= 128,
  parse(value) {
    if (!ProcessId.is(value))
      throw new Error(`${String(JSON.stringify(value))} is no ProcessId: it is <pid>@<startedAt>, such as 4242@2026-12-07T10:00:00.000Z.`);
    return value;
  },
  of: (pid, startedAt) => ProcessId.parse(`${pid}@${startedAt}`)
};
var Sequence = {
  is: (value) => typeof value === "string" && /^[^\s:]+:\d+$/.test(value) && value.length <= 128,
  parse(value) {
    if (!Sequence.is(value))
      throw new Error(`${String(JSON.stringify(value))} is no Sequence: it is <epoch>:<n>, such as k3x9:42.`);
    return value;
  },
  of: (epoch, count) => Sequence.parse(`${epoch}:${count}`),
  epochOf: (sequence) => sequence.slice(0, sequence.lastIndexOf(":")),
  countOf: (sequence) => Number(sequence.slice(sequence.lastIndexOf(":") + 1))
};
var MailId = serialOf("MailId");
var noSession = "";
var unsavedTask = "";

// node_modules/@cmodjs/core/hotkeys.js
var hotkeyName = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
var comboShape = /^(?:(?:ctrl|alt|shift|meta)\+){1,2}(?:[a-z0-9]|f(?:[1-9]|1[0-2])|tab|enter|escape|space|backspace|delete|up|down|left|right|home|end|pageup|pagedown|[`\-=[\]\\;',./])$/;
var order = ["ctrl", "alt", "shift", "meta"];
function isCombo(value) {
  if (typeof value !== "string" || !comboShape.test(value))
    return false;
  const modifiers = value.split("+").slice(0, -1);
  return modifiers.every((each, index) => index === 0 || order.indexOf(each) > order.indexOf(modifiers[index - 1]));
}
function checkHotkeys(name, hotkeys) {
  const combos = new Map;
  for (const [key, declared] of Object.entries(hotkeys)) {
    const at = `${name}: hotkeys.${key}`;
    if (!hotkeyName.test(key))
      throw new Error(`${at} is not a hotkey name. Use letters, digits, and _, starting with a letter.`);
    if (declared.title.trim() === "")
      throw new Error(`${at} needs a title, the label Settings shows beside its combo.`);
    if (declared.default === undefined)
      continue;
    if (!isCombo(declared.default))
      throw new Error(`${at} defaults to "${String(declared.default)}", which is not a combo. Give one or two of ctrl, alt, shift, meta in that order, then a key, such as "ctrl+q" or "ctrl+shift+k".`);
    const taken = combos.get(declared.default);
    if (taken !== undefined)
      throw new Error(`${at} defaults to ${declared.default}, which hotkeys.${taken} has too. Give each hotkey its own combo.`);
    combos.set(declared.default, key);
  }
  return hotkeys;
}

// node_modules/@cmodjs/core/utils/text.js
function listed(items) {
  if (items.length <= 1)
    return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
function firstLine(text) {
  return text.split(`
`).find((line) => line.trim() !== "")?.trim() ?? "";
}
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}
function formatExit(code, reason) {
  const exit = code === null ? "was stopped by a signal" : `exited ${code}`;
  const clause = reason.trim().replace(/[.!?]+$/, "");
  return clause ? `${exit}: ${clause}` : exit;
}

// node_modules/@cmodjs/core/records.js
var listPermissions = ["network", "run", "files", "config"];
var flagPermissions = ["conversation", "prompt", "model", "tasks", "tools", "approve"];
var permissionNames = [...listPermissions, ...flagPermissions];
var hostName = /^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*$/;
var programName = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;
var releaseVersion = /^\d+\.\d+\.\d+$/;
var settingPath = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z0-9_@-]+)*$/;
var listItemHint = {
  network: 'a host alone, such as "api.github.com", or a socket path, such as "/var/run/docker.sock"',
  run: `a program's command, such as "gh"`,
  files: 'a path that starts with ~/ or /, such as "~/.zshrc"',
  config: `a Claude Code setting's name, or a key path inside one, such as "cleanupPeriodDays" or "env.ANTHROPIC_BASE_URL"`
};
var pluginName = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
function xdgFolder(env, variable, underHome) {
  const base = env[variable];
  const home = env["HOME"];
  if (base)
    return `${base}/cmod`;
  if (!home)
    throw new Error(`Neither ${variable} nor HOME is set, so cmod has no folder there. Set HOME.`);
  return `${home}/${underHome}/cmod`;
}
function storeFolder(env) {
  return xdgFolder(env, "XDG_DATA_HOME", ".local/share");
}
function recordPath(store, name) {
  return `${store}/records/${checkedName(name)}.json`;
}
function programPath(store, program, version) {
  return `${store}/bin/${checkedName(program)}/${version}/${program}`;
}
function linkedProgramPath(store, program, version) {
  return `${programPath(store, program, version)}.linked`;
}
async function programModifiedMs(modifiedMs, store, record) {
  if (record.program === null)
    return;
  const times = await Promise.all([programPath(store, record.program, record.version), linkedProgramPath(store, record.program, record.version)].map(modifiedMs));
  const found = times.filter((time) => time !== undefined);
  return found.length === 0 ? undefined : Math.max(...found);
}
function isProgramNewer(record, programModifiedMs) {
  return record.program !== null && (programModifiedMs === undefined || programModifiedMs > Date.parse(record.installedAt));
}
async function readCmodVersion(files, store) {
  if (!await files.exists(`${store}/programs/cmod`))
    return;
  const newestFirst = (await files.list(`${store}/bin/cmod`)).filter((name) => releaseVersion.test(name)).toSorted((one, other) => isAtLeast(one, other) ? -1 : 1);
  for (const version of newestFirst)
    if (await files.exists(programPath(store, "cmod", version)) || await files.exists(linkedProgramPath(store, "cmod", version)))
      return version;
  return;
}
function dataFolder(store, name) {
  return `${store}/data/${checkedName(name)}`;
}
function cacheFolder(env, name) {
  return `${xdgFolder(env, "XDG_CACHE_HOME", ".cache")}/${checkedName(name)}`;
}
function configFolder(env, name) {
  const configRoot = env["CLAUDE_CONFIG_DIR"];
  const home = env["HOME"];
  if (configRoot)
    return `${configRoot}/cmods/${checkedName(name)}`;
  if (!home)
    throw new Error(`Neither CLAUDE_CONFIG_DIR nor HOME is set, so ${name} has no config folder. Set HOME.`);
  return `${home}/.claude/cmods/${checkedName(name)}`;
}
function configFolders(env, name, root) {
  return [
    { tier: "system", folder: configFolder(env, name) },
    { tier: "project", folder: projectConfigFolder(root, name) }
  ];
}
function projectConfigFolder(root, name) {
  return `${root}/.claude/cmods/${checkedName(name)}`;
}
function checkedName(name) {
  if (!pluginName.test(name) || name.includes("..")) {
    throw new Error(`"${name}" is not a plugin name: use letters, digits, ".", "_", and "-", starting with a letter or digit.`);
  }
  return name;
}
async function readRecord(read, store, name) {
  const path = recordPath(store, name);
  const text = await read(path);
  if (text === undefined)
    return;
  return parseRecord(text, path);
}
function parseRecord(text, path) {
  const fix = `Delete ${path} and run cmod setup on the plugin again.`;
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`${path} is not JSON (${messageOf(error)}). ${fix}`);
  }
  if (!isObject(value))
    throw new Error(`${path} is not a cmod install record. ${fix}`);
  for (const key of ["name", "version", "root", "installedAt", "scriptsSha256"]) {
    if (typeof value[key] !== "string")
      throw new Error(`${path} has no "${key}" text. ${fix}`);
  }
  const uninstall = value["uninstall"];
  if (uninstall !== null && typeof uninstall !== "string")
    throw new Error(`${path} has an "uninstall" that is neither a path nor null. ${fix}`);
  const program = value["program"];
  if (program !== null && typeof program !== "string")
    throw new Error(`${path} has a "program" that is neither a command name nor null. ${fix}`);
  const keys = value["keys"] ?? {};
  if (!isObject(keys) || Object.values(keys).some((command) => typeof command !== "string"))
    throw new Error(`${path} has "keys" that are not key bindings. ${fix}`);
  const permissions = value["permissions"] ?? null;
  if (permissions !== null && !isTextList(permissions))
    throw new Error(`${path} has "permissions" that are not a list of permissions. ${fix}`);
  const grantedOnUpdate = value["grantedOnUpdate"] ?? [];
  if (!isTextList(grantedOnUpdate))
    throw new Error(`${path} has a "grantedOnUpdate" that is not a list of permissions. ${fix}`);
  const installedBy = value["installedBy"] ?? null;
  if (installedBy !== null && !(isObject(installedBy) && (installedBy["session"] === null || typeof installedBy["session"] === "string") && typeof installedBy["pid"] === "number"))
    throw new Error(`${path} has an "installedBy" that names no session and process. ${fix}`);
  return {
    name: value["name"],
    version: value["version"],
    root: value["root"],
    installedAt: value["installedAt"],
    scriptsSha256: value["scriptsSha256"],
    uninstall,
    program,
    keys,
    permissions,
    grantedOnUpdate,
    installedBy
  };
}
function readSteps(pkg) {
  if (pkg === undefined)
    return;
  if (!isObject(pkg))
    throw new Error("package.json is not a JSON object.");
  const steps = pkg["cmod"];
  if (steps === undefined)
    return;
  if (!isObject(steps))
    throw new Error('package.json has a "cmod" key that is not an object. Write "cmod": { "install": "./setup/install.sh", "uninstall": "./setup/uninstall.sh" }.');
  const program = steps["program"];
  if (program !== undefined && (typeof program !== "string" || !pluginName.test(program)))
    throw new Error(`package.json "cmod.program" must be the program's command, such as "hello".`);
  const approve = steps["approve"];
  if (approve !== undefined && approve !== true)
    throw new Error(`package.json "cmod.approve" is ${JSON.stringify(approve)}. Write "approve": true, or leave it out.`);
  const permissions = readPermissions(steps);
  return {
    ...readCommand(steps, "install"),
    ...readCommand(steps, "uninstall"),
    ...program === undefined ? {} : { program },
    ...readHotkeys(steps["hotkeys"]),
    ...approve === true || permissions.includes("approve") ? { approve: true } : {},
    ...permissions.length === 0 ? {} : { permissions }
  };
}
function readPermissions(steps) {
  const declared = steps["permissions"];
  if (declared === undefined)
    return [];
  const at = 'package.json "cmod.permissions"';
  if (!isObject(declared))
    throw new Error(`${at} must be an object, such as { "network": ["api.github.com"], "prompt": true }.`);
  const items = [];
  for (const [name, value] of Object.entries(declared)) {
    if (!permissionNames.includes(name))
      throw new Error(`${at} names "${name}", which is not a permission. Use ${listed(permissionNames.map((each) => `"${each}"`))}.`);
    if (flagPermissions.includes(name)) {
      if (value !== true)
        throw new Error(`${at} sets "${name}" to ${JSON.stringify(value)}. Write "${name}": true, or leave it out.`);
      items.push(name);
      continue;
    }
    if (name === "run" && value === "*") {
      items.push("run:*");
      continue;
    }
    const example = { network: '["api.github.com"]', run: '["gh"], or "*" for any program', files: '["~/.zshrc"]', config: '["cleanupPeriodDays"]' }[name];
    if (!Array.isArray(value) || value.length === 0 || !value.every((each) => typeof each === "string"))
      throw new Error(`${at} sets "${name}" to ${JSON.stringify(value)}. Write a list, such as "${name}": ${example}.`);
    for (const each of value) {
      const isPath = /^(~\/|\/)/.test(each) && !each.split("/").includes("..");
      const isValid = { network: hostName.test(each) || isPath, run: programName.test(each), files: isPath, config: settingPath.test(each) }[name];
      if (isValid !== true)
        throw new Error(`${at} lists "${each}" under "${name}". Write ${listItemHint[name]}.`);
      items.push(`${name}:${each}`);
    }
  }
  return items;
}
var installFix = "Install it in Plugins.";
var secretFix = "Set it in /config, where Claude Code keeps it in your keychain.";
var pendingStepsMethod = "cmod:pendingSteps";
var finishStepsMethod = "cmod:finishSteps";
function instanceFolder(store, mod) {
  return `${store}/instances/${checkedName(mod)}`;
}
function instancePath(store, mod, executable, session) {
  return `${instanceFolder(store, mod)}/${executable}${session === undefined ? "" : `@${checkedName(session)}`}.json`;
}
function developmentPath(store, session) {
  return `${store}/development/${checkedName(session)}.json`;
}
function developmentProgramPath(store, session, program) {
  return `${store}/development/${checkedName(session)}/programs/${checkedName(program)}`;
}
var processTypes = ["Interactive", "Background"];
var interfaceName = /^[a-z0-9][\w.-]*\/[A-Z]\w*$/;
function serviceFolder(store, mod) {
  return `${store}/services/${checkedName(mod)}`;
}
function preferencesPath(store) {
  return `${store}/preferences.json`;
}
function devicePath(store) {
  return `${store}/device.json`;
}
var preferenceKeys = ["showsInstalledModErrors", "servesWebUi", "servesTailnet", "servesApi", "runsAgentsAsSessions", "roundsBarEnds"];
function parsePreferences(value, path) {
  if (value !== undefined && (!isObject(value) || preferenceKeys.some((key) => value[key] !== undefined && typeof value[key] !== "boolean")))
    throw new Error(`${path} is not a map of cmod's preferences to true or false. Delete it, and cmod uses its defaults.`);
  const saved = isObject(value) ? value : {};
  const until = saved["profileServeUntil"];
  return { showsInstalledModErrors: saved["showsInstalledModErrors"] === true, servesWebUi: saved["servesWebUi"] === true, servesTailnet: saved["servesTailnet"] !== false, servesApi: saved["servesApi"] === true, runsAgentsAsSessions: saved["runsAgentsAsSessions"] === true, roundsBarEnds: saved["roundsBarEnds"] === true, ...typeof until === "string" && !Number.isNaN(Date.parse(until)) ? { profileServeUntil: until } : {} };
}
var nerdFontTerminals = ["herdr", "ghostty", "WezTerm"];
function isNerdFontTerminal({ program, ...set }) {
  return nerdFontTerminals.includes(program ?? "") || Object.values(set).some((value) => (value ?? "") !== "");
}
function browserCommand(env, href) {
  if (env.browser === "true")
    return;
  if (env.browser)
    return ["sh", "-c", '"$0" "$1" >/dev/null 2>&1 &', env.browser, href];
  if (env.sshConnection)
    return;
  if (env.os === "darwin")
    return ["open", href];
  return env.display || env.waylandDisplay ? ["xdg-open", href] : undefined;
}
function readHotkeys(hotkeys) {
  if (hotkeys === undefined)
    return {};
  const fix = "cmod check writes it from the hotkeys defineMod declares, so run cmod check.";
  if (!isObject(hotkeys) || !Object.values(hotkeys).every((each) => isObject(each) && typeof each["title"] === "string" && (each["default"] === undefined || typeof each["default"] === "string")))
    throw new Error(`package.json "cmod.hotkeys" is not a map of hotkeys to their title and optional default combo. ${fix}`);
  return { hotkeys: checkHotkeys('package.json "cmod"', hotkeys) };
}
var coreVersion = "21.1.3";
var oldestCmodVersion = "20.13.0";
function hotkeyCommand(mod, hotkey) {
  return `${mod}--${hotkey}`;
}
function boundCombos(keybindings) {
  const blocks = isObject(keybindings) && Array.isArray(keybindings["bindings"]) ? keybindings["bindings"] : [];
  const combos = new Map;
  for (const block of blocks) {
    if (!isObject(block) || block["context"] !== "Chat" || !isObject(block["bindings"]))
      continue;
    for (const [combo, action] of Object.entries(block["bindings"]))
      if (typeof action === "string" && action.startsWith("command:"))
        combos.set(action.slice("command:".length), combo);
  }
  return combos;
}
function readCommand(steps, key) {
  const command = steps[key];
  if (command === undefined)
    return {};
  if (typeof command !== "string" || command.trim() === "")
    throw new Error(`package.json "cmod.${key}" must be a command, such as "./setup/${key}.sh".`);
  if (/[\n\t]/.test(command))
    throw new Error(`package.json "cmod.${key}" holds a line break or a tab. Write one command, such as "./setup/${key}.sh".`);
  const atRoot = scriptPaths(command).find((path) => folderOf(path) === ".");
  if (atRoot !== undefined)
    throw new Error(`package.json "cmod.${key}" names ${atRoot}, a script at the plugin root. Move it into a folder, such as ./setup/${key}.sh: cmod runs the steps again whenever anything in a script's folder changes.`);
  return { [key]: command };
}
function scriptPaths(command) {
  const words = command.split(/[\s;&|()<>]+/).map((word) => word.replace(/^['"]|['"]$/g, "")).filter((word) => word.includes("/") && !word.startsWith("-") && !word.startsWith("/") && !word.startsWith("~") && !word.startsWith("$") && !word.includes("=") && !word.split("/").includes(".."));
  return [...new Set(words)];
}
function folderOf(path) {
  return path.slice(0, path.lastIndexOf("/"));
}
async function scriptsSha256(steps, files) {
  const folders = new Set;
  for (const key of ["install", "uninstall"]) {
    const command = steps[key];
    if (command === undefined)
      continue;
    const scriptFolders = [];
    for (const path of scriptPaths(command)) {
      if (await files.read(path) !== undefined)
        scriptFolders.push(folderOf(path));
    }
    if (scriptFolders.length === 0)
      throw new Error(`package.json "cmod.${key}" runs "${command}", which names no script file in the mod, so cmod cannot tell when what it runs changes. Put the commands in a script, such as ./setup/${key}.sh.`);
    for (const folder of scriptFolders)
      folders.add(folder);
  }
  let text = [
    steps.install ?? "",
    steps.uninstall ?? "",
    steps.program ?? "",
    ...steps.hotkeys === undefined ? [] : [JSON.stringify(Object.entries(steps.hotkeys).sort())],
    ...steps.permissions === undefined ? [] : [JSON.stringify([...steps.permissions].sort())]
  ].join("\x00");
  for (const folder of [...folders].sort()) {
    for (const name of (await files.list(folder)).sort()) {
      const path = `${folder}/${name}`;
      const content = await files.read(path);
      if (content === undefined)
        throw new Error(`${path} links to a folder or to nothing, so cmod cannot tell when it changes. Point the link at a file, or delete it.`);
      text += `\x00${path}\x00${content}`;
    }
  }
  const digest = await crypto.subtle.digest("SHA-256", Uint8Array.from(new TextEncoder().encode(text)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function parseEvent(line) {
  const progress = /^progress (\d+) (\d+)(?: (.*))?$/.exec(line);
  if (progress !== null)
    return { type: "progress", done: Number(progress[1]), total: Number(progress[2]), label: progress[3] ?? "" };
  const consent = /^needs-consent (\S+)\t([^\t]*)\t([^\t]*)(?:\t(.*))?$/.exec(line);
  if (consent !== null) {
    const [hotkeys = "", ...permissions] = (consent[4] ?? "").split("\t");
    return { type: "needs-consent", sha256: consent[1], install: consent[2], uninstall: consent[3], hotkeys, permissions: permissions.filter((item) => item !== "") };
  }
  const done = /^done (\S+)(?: (\S+))?$/.exec(line);
  if (done !== null)
    return { type: "done", name: done[1], ...done[2] === undefined ? {} : { version: done[2] } };
  const missing = /^missing (\S+)$/.exec(line);
  if (missing !== null)
    return { type: "missing", name: missing[1] };
  const failed = /^failed (-?\d+)(?:\t(.*))?$/.exec(line);
  if (failed !== null)
    return { type: "failed", code: Number(failed[1]), message: failed[2] ?? "" };
  const retries = /^retries (changed|later)$/.exec(line);
  if (retries !== null)
    return { type: "retries", when: retries[1] };
  return { type: "log", text: line.replace(/^log /, "") };
}
function isAtLeast(version, minimum) {
  const parts = version.split(".").map(Number);
  const least = minimum.split(".").map(Number);
  for (let index = 0;index < Math.max(parts.length, least.length); index += 1) {
    const difference = (parts[index] ?? 0) - (least[index] ?? 0);
    if (difference !== 0)
      return difference > 0;
  }
  return true;
}
function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
var claudeCodeHarness = HarnessId.parse("claude-code");
function releaseOf(value) {
  if (!isObject(value))
    throw new Error("release takes { idleAfterMs, holdWhileShownMs, maxBackgroundHoldMs }.");
  const unknown = Object.keys(value).filter((key) => !["idleAfterMs", "holdWhileShownMs", "maxBackgroundHoldMs"].includes(key));
  if (unknown.length > 0)
    throw new Error(`release takes idleAfterMs, holdWhileShownMs, and maxBackgroundHoldMs, not ${unknown.join(", ")}.`);
  const { idleAfterMs, holdWhileShownMs, maxBackgroundHoldMs } = value;
  const isMs = (given) => typeof given === "number" && Number.isFinite(given) && given >= 0;
  if (idleAfterMs !== undefined && idleAfterMs !== "never" && !isMs(idleAfterMs))
    throw new Error("release.idleAfterMs takes milliseconds, or 'never'.");
  if (holdWhileShownMs !== undefined && holdWhileShownMs !== false && !isMs(holdWhileShownMs))
    throw new Error("release.holdWhileShownMs takes milliseconds, or false.");
  if (maxBackgroundHoldMs !== undefined && !isMs(maxBackgroundHoldMs))
    throw new Error("release.maxBackgroundHoldMs takes milliseconds.");
  return value;
}
var modNamePattern = /^[a-z][a-z0-9-]*$/;
var metadataLimit = 262144;
var settingCommands = { color: "color" };
var chosenSettings = ["title", "model", "effort"];
var textSettings = [...chosenSettings, ...Object.keys(settingCommands)];
function updateOf(input) {
  if (!isObject(input))
    throw new Error("update takes { title, color, model, effort, metadata, release, repositoryUrl }.");
  const named = [...textSettings, "metadata", "release", "repositoryUrl"];
  const unknown = Object.keys(input).filter((key) => !named.includes(key));
  if (unknown.length > 0)
    throw new Error(`update takes title, color, model, effort, metadata, release, and repositoryUrl, not ${unknown.join(", ")}.`);
  if (input["release"] !== undefined && input["release"] !== null)
    releaseOf(input["release"]);
  if (input["repositoryUrl"] !== undefined && input["repositoryUrl"] !== null && (typeof input["repositoryUrl"] !== "string" || input["repositoryUrl"].trim() === ""))
    throw new Error("update takes repositoryUrl as text, or null to clear a key the folder no longer names.");
  for (const key of textSettings) {
    const value = input[key];
    if (value !== undefined && (typeof value !== "string" || value.trim() === ""))
      throw new Error(`update takes ${key} as text.`);
  }
  if (Object.values(input).every((value) => value === undefined))
    throw new Error("update needs a change: title, color, model, effort, metadata, release, or repositoryUrl.");
  return input;
}
var cmodPluginName = "cmod";
function withMetadataEntry(metadata, name, value) {
  if (!modNamePattern.test(name))
    throw new Error(`"${name}" is not a mod name: use lowercase letters, digits, and "-", starting with a letter.`);
  if (value === undefined)
    throw new Error(`the metadata of ${name} takes a JSON value, or null to remove it.`);
  const others = Object.fromEntries(Object.entries(metadata).filter(([key]) => key !== name));
  const changed = value === null ? others : { ...others, [name]: JSON.parse(JSON.stringify(value)) };
  const bytes = new TextEncoder().encode(JSON.stringify(changed)).length;
  if (bytes > metadataLimit)
    throw new Error(`a session's metadata holds at most ${metadataLimit} bytes of JSON, and this change makes it ${bytes} bytes.`);
  return changed;
}
function isTextList(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

// node_modules/@cmodjs/core/session/subagent.js
var Subagent = "task";
var SubagentStart = "taskStart";
var SubagentEnd = "taskEnd";

// node_modules/@cmodjs/core/session/context/turn/message/note.js
var Note = "note";
var modNoteBlock = new RegExp(`<(${pluginName.source.slice(1, -1)})_mod>\\n([\\s\\S]*?)\\n</\\1_mod>`, "g");
function modNote(mod, text) {
  return `<${mod}_mod>
${text}
</${mod}_mod>`;
}

// node_modules/@cmodjs/core/session/context/turn/message/prompt.js
var Prompt = "prompt";

// node_modules/@cmodjs/core/session/context/turn/message/sender.js
var Person = "person";
var Mod = "mod";
var Schedule = "schedule";
var Channel = "channel";
var Sdk = "sdk";
var Engine = "engine";
var personOrigins = ["human", "composer", "bridge", "slack-ping"];
var sessionOrigins = ["peer", "peer-send-message", "coordinator", "projects-relay", "observer", "observer-activity"];
function senderOf(origin, isInTask) {
  const fields = isObject(origin) ? origin : {};
  const kind = typeof fields["kind"] === "string" ? fields["kind"] : undefined;
  if (kind === undefined)
    return { type: isInTask ? Subagent : Person };
  if (personOrigins.includes(kind))
    return { type: Person };
  if (sessionOrigins.includes(kind))
    return { type: "session" };
  if (kind === "auto-continuation")
    return { type: Engine };
  if (kind === "plugin" && typeof fields["name"] === "string")
    return { type: Mod, name: fields["name"], ...fields["asUser"] === true ? { as: Person } : {} };
  if (kind === "scheduled-trigger")
    return { type: Schedule };
  if (kind === "channel" && typeof fields["server"] === "string")
    return { type: Channel, name: fields["server"] };
  if (kind === "sdk")
    return { type: Sdk };
  if (kind === "task-notification")
    return { type: Subagent };
  return { type: isInTask ? Subagent : Person };
}

// node_modules/@cmodjs/core/session/context/turn/message/tool-call.js
var ToolCall = "toolCall";

// node_modules/@cmodjs/core/session/context/turn/message/tool-result.js
var ToolResult = "toolResult";

// node_modules/@cmodjs/core/session/context/turn/message/message.js
var Message = "message";

// node_modules/@cmodjs/core/session/context/context.js
var ContextStart = "contextStart";
var ContextEnd = "contextEnd";

// node_modules/@cmodjs/core/session/context/turn/turn.js
var TurnStart = "turnStart";
var TurnEnd = "turnEnd";

// node_modules/@cmodjs/core/session/conversation.js
var GoalChange = "goalChange";
var searchLimit = 50;

// node_modules/@cmodjs/core/session/session.js
var Session = "session";
var Mail = "mail";
var Send = "send";
var Offer = "offer";
var sessionEvents = {
  Message: "message",
  Prompt: "prompt",
  Note: "note",
  Reply: "reply",
  ToolCall: "toolCall",
  ToolResult: "toolResult",
  Skill: "skill",
  InstructionFile: "instructionFile",
  AttachedFile: "attachedFile",
  Notice: "notice",
  ContextStart: "contextStart",
  ContextEnd: "contextEnd",
  TurnStart: "turnStart",
  TurnEnd: "turnEnd",
  SubagentStart: "taskStart",
  SubagentEnd: "taskEnd",
  UsageChange: "usageChange",
  Mail: "mail",
  Send: "send",
  Offer: "offer"
};
var beforeEvents = ["Prompt", "Note", "Skill", "InstructionFile", "AttachedFile", "Reply", "ToolCall", "ToolResult", "Notice", "SubagentStart", "TurnEnd", "ContextEnd", "Mail", "Send", "Offer"];
var processEvents = {
  ProjectSetup: { on: "Setup", before: "Setup" },
  SessionStart: { on: "SessionStart", before: "SessionStart" },
  SessionEnd: { on: "SessionEnd" },
  ModelChange: { on: "PostModelSwitch", before: "PreModelSwitch" },
  CwdChange: { on: "CwdChanged" },
  DirectoryAdd: { on: "DirectoryAdded" },
  WorktreeCreate: { on: "WorktreeCreate", before: "WorktreeCreate" },
  WorktreeRemove: { on: "WorktreeRemove" },
  Notification: { on: "Notification" },
  Elicitation: { on: "Elicitation", before: "Elicitation" },
  ElicitationResponse: { on: "ElicitationResult", before: "ElicitationResult" },
  PermissionCheck: { on: "tool.check", before: "tool.check" },
  PermissionRequest: { on: "PermissionRequest", before: "PermissionRequest" },
  PermissionDenial: { on: "PermissionDenied", before: "PermissionDenied" },
  ToolBatch: { on: "PostToolBatch", before: "PostToolBatch" },
  TodoCreate: { on: "TaskCreated", before: "TaskCreated" },
  TodoComplete: { on: "TaskCompleted", before: "TaskCompleted" },
  ReplyDisplay: { on: "MessageDisplay", before: "MessageDisplay" }
};

// node_modules/@cmodjs/core/utils/matcher.js
function matches(value, matcher) {
  if (matcher instanceof RegExp)
    return value !== undefined && value !== null && matcher.test(String(value));
  if (Array.isArray(matcher))
    return matcher.some((each) => matches(value, each));
  if (typeof matcher !== "object" || matcher === null)
    return value === matcher;
  if (Array.isArray(value))
    return value.some((each) => matches(each, matcher));
  if (typeof value !== "object" || value === null)
    return false;
  return Object.entries(matcher).every(([key, wanted]) => wanted === undefined || matches(value[key], wanted));
}
function sentMatcher(matcher) {
  if (matcher instanceof RegExp)
    return { regexp: matcher.source, flags: matcher.flags };
  if (Array.isArray(matcher))
    return matcher.map(sentMatcher);
  if (typeof matcher !== "object" || matcher === null)
    return matcher;
  return Object.fromEntries(Object.entries(matcher).filter(([, value]) => value !== undefined).map(([key, value]) => [key, sentMatcher(value)]));
}

// node_modules/@cmodjs/core/runtime/conversations.js
import { resolve as resolve4 } from "./cmod-vendor.js";

// node_modules/@cmodjs/core/utils/paths.js
import { basename, dirname, resolve } from "./cmod-vendor.js";
var missingPath = /(?:^|: )(?:ENOENT|ENOTDIR)\b/;
function isMissing(error) {
  return missingPath.test(messageOf(error));
}
function ifMissing(value) {
  return (error) => {
    if (isMissing(error))
      return value;
    throw error;
  };
}
var homePrefix = /^(~|\$HOME|\$CLAUDE_CONFIG_DIR)(?=\/|$)/;
function expandHome(path, home, configRoot = `${home}/.claude`) {
  const prefix = homePrefix.exec(path)?.[0];
  if (prefix === undefined)
    return path;
  return `${prefix === "$CLAUDE_CONFIG_DIR" ? configRoot : home}${path.slice(prefix.length)}`;
}
function relativePath(base, path) {
  if (path === base)
    return "";
  const prefix = base === "/" ? "/" : `${base}/`;
  return path.startsWith(prefix) ? path.slice(prefix.length) : undefined;
}

// node_modules/@cmodjs/core/runtime/deadline.js
var longestMs = 600000;
var toolDeadline = { ms: 30000, job: "tool" };
var callDeadline = { ms: 30000 };
var listenerMs = 1e4;
var hookMs = 1e4;

class PassedTimeout extends Error {
}
var timers = globalThis;
function listenerOf(name, method, args) {
  const hasMatcher = typeof args[1] === "function";
  const listener = hasMatcher ? args[1] : args[0];
  const options = (hasMatcher ? args[2] : args[1]) ?? {};
  if (typeof listener !== "function")
    throw new Error(`${name}: ${method} takes a listener, or a matcher and then a listener.`);
  const { timeoutMs, onFailure } = options;
  if (timeoutMs !== undefined && (typeof timeoutMs !== "number" || !Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > longestMs))
    throw new Error(`${name}: ${method}'s timeoutMs is ${String(timeoutMs)}. Give a whole number of milliseconds above 0 and at most ${longestMs}.`);
  if (onFailure !== undefined && onFailure !== "pass" && onFailure !== "refuse")
    throw new Error(`${name}: ${method}'s onFailure is ${String(onFailure)}. Give 'pass' or 'refuse'.`);
  return { matcher: hasMatcher ? args[0] : undefined, listener, options };
}
async function withinTime(clock, method, { timeoutMs = listenerMs }, cancel, run) {
  const controller = new AbortController;
  const deadline = await clock.now() + timeoutMs;
  cancel.throwIfAborted();
  let timer;
  let cancelled = () => {
    return;
  };
  const passed = new Promise((_resolve, reject) => {
    timer = timers.setTimeout(() => {
      controller.abort();
      reject(new PassedTimeout(`${method} passed its ${timeoutMs / 1000} s timeout`));
    }, timeoutMs);
    cancelled = () => reject(cancel.reason);
    cancel.addEventListener("abort", cancelled, { once: true });
  });
  try {
    return await Promise.race([Promise.resolve().then(() => run({ deadline, signal: AbortSignal.any([controller.signal, cancel]) })), passed]);
  } finally {
    timers.clearTimeout(timer);
    cancel.removeEventListener("abort", cancelled);
  }
}
var abortGraceMs = 1000;
function settledAfterAbort(work, signal) {
  if (signal === undefined)
    return work;
  return new Promise((resolve, reject) => {
    let timer;
    const giveUp = () => void (timer = timers.setTimeout(() => reject(signal.reason), abortGraceMs));
    if (signal.aborted)
      giveUp();
    else
      signal.addEventListener("abort", giveUp, { once: true });
    work.then(resolve, reject).finally(() => {
      timers.clearTimeout(timer);
      signal.removeEventListener("abort", giveUp);
    });
  });
}
function beforeDeadline(clock, { ms, job }, call, run) {
  const passed = new AbortController;
  return new Promise((resolve, reject) => {
    const deadline = job === undefined ? `its ${ms / 1000} s deadline` : `the ${ms / 1000} s deadline of ${job}`;
    const timer = clock.after(ms, () => {
      const error = new Error(`${call} passed ${deadline}`);
      reject(error);
      passed.abort(error);
    });
    run(passed.signal).then((value) => {
      timer.cancel();
      resolve(value);
    }, (error) => {
      timer.cancel();
      reject(error);
    });
  });
}

// node_modules/@cmodjs/core/runtime/dependencies.js
var loadedMethod = "cmod:isLoaded";
async function answerCall(name, api, e) {
  const method = Object.hasOwn(api, e.method) ? api[e.method] : undefined;
  if (method === undefined)
    return { deny: noMethod(name, e.method) };
  try {
    return { value: await method(e.input) };
  } catch (error) {
    return { deny: `${name}: ${messageOf(error)}` };
  }
}
function dependencyCalls(claude, within) {
  const methodsOf = (to) => new Proxy({}, { get: (_methods, method) => typeof method === "string" && method !== "then" ? (input) => within(`mod.dependencies.${to}.${method}`, whileInstalling(to, () => claude.cmod.call({ to, method, input }), claude.clock.after, callDeadline.ms)) : undefined });
  return new Proxy({}, { get: (_dependencies, to) => typeof to === "string" && to !== "then" ? methodsOf(to) : undefined });
}
function withBareRefusals(claude) {
  const prefix = `${claude.plugin.name}: $.cmod.call: `;
  const call = (input) => claude.cmod.call(input).catch((error) => {
    const message = messageOf(error);
    throw message.startsWith(prefix) ? new Error(message.slice(prefix.length), { cause: error }) : error;
  });
  return { ...claude, cmod: { call } };
}
function answeringOwnCalls(claude, router) {
  const name = claude.plugin.name;
  const call = async (input) => {
    if (input.to !== name)
      return claude.cmod.call(input);
    const answer = await router.dispatch("cmod.call", { ...input, caller: name }, async () => ({ deny: noMethod(name, input.method) }));
    if (answer.deny !== undefined)
      throw new Error(answer.deny);
    return answer.value;
  };
  return { ...claude, cmod: { call } };
}
function noMethod(name, method) {
  return `${name} has no method ${method}.`;
}
function isNoMethod(name, method, error) {
  return messageOf(error).endsWith(noMethod(name, method));
}
var installingText = " is installing. Try again when it's ready.";
function stillInstalling(name) {
  return `${name}${installingText}`;
}
function isStillInstalling(name, error) {
  return messageOf(error).endsWith(stillInstalling(name));
}
function whileCmodInstalls(call, after, givesUpMs) {
  return whileInstalling(cmodPluginName, call, after, givesUpMs);
}
async function whileInstalling(to, call, after, givesUpMs) {
  for (let waited = 0;; waited += installRetryMs) {
    try {
      return await call();
    } catch (error) {
      if (!isStillInstalling(to, error) || waited >= givesUpMs)
        throw error;
      await new Promise((resolve) => after(installRetryMs, resolve));
    }
  }
}
var installRetryMs = 1000;
function didNotAnswer(name) {
  return `${name} did not answer in time, so Claude Code went on without it.`;
}
var overranHook = `it ran past the ${hookMs / 1000} s Claude Code gives a hook`;
function isUnanswered(error) {
  const refusals = [stillInstalling(""), didNotAnswer(""), `: ${overranHook}`];
  for (let cause = error;cause !== undefined; cause = cause instanceof Error ? cause.cause : undefined) {
    const message = messageOf(cause);
    if (refusals.some((refusal) => message.endsWith(refusal)))
      return true;
  }
  return false;
}

// node_modules/@cmodjs/core/runtime/tool-calls.js
var reservedKeys = ["tool", "tool_use_id", "consent", "agentId"];
function toolInputOf(envelope) {
  return Object.fromEntries(Object.entries(envelope).filter(([key]) => !reservedKeys.includes(key)));
}
function toolCalls(claude, router) {
  let mainAgentType;
  const agentIds = new Map;
  const noteAgent = (e) => {
    if (e.agent_id === undefined)
      mainAgentType = e.agent_type;
  };
  router.add("classic.SessionStart", (e, next) => {
    noteAgent(e);
    return next(e);
  });
  router.add("classic.UserPromptSubmit", (e, next) => {
    noteAgent(e);
    return next(e);
  });
  router.add("tool.call", async (e, next) => {
    if (e.agentId === undefined)
      return next(e);
    agentIds.set(e.tool_use_id, e.agentId);
    try {
      return await next(e);
    } finally {
      agentIds.delete(e.tool_use_id);
    }
  });
  return {
    async agentOf(toolUseId) {
      const agentId = toolUseId === undefined ? undefined : agentIds.get(toolUseId);
      const agentType = agentId === undefined ? mainAgentType : (await claude.agent.list()).find((agent) => agent.id === agentId)?.type;
      return { ...agentId === undefined ? {} : { agentId }, ...agentType === undefined ? {} : { agentType } };
    }
  };
}

// node_modules/@cmodjs/core/runtime/before.js
import { resolve as resolve2 } from "./cmod-vendor.js";
function withAnswer(change, answer) {
  if (change.type === Message && answer.output !== undefined && change.message.type === ToolResult)
    return { ...change, message: { ...change.message, output: answer.output } };
  if (change.type === Message && answer.text !== undefined)
    return { ...change, message: { ...change.message, text: answer.text } };
  if (change.type === Message && answer.input !== undefined && change.message.type === ToolCall)
    return { ...change, message: { ...change.message, input: answer.input } };
  if (change.type === Mail || change.type === Send)
    return { ...change, mail: { ...change.mail, ...answer.text === undefined ? {} : { text: answer.text }, ...answer.type === undefined ? {} : { type: answer.type }, ...answer.from === undefined ? {} : { from: answer.from } } };
  if (change.type === SubagentStart) {
    const { agentType, model } = answer.owner ?? {};
    return { ...change, task: { ...change.task, ...answer.title === undefined ? {} : { title: answer.title }, ...agentType === undefined ? {} : { agentType }, ...model === undefined ? {} : { model } } };
  }
  return change;
}
var methodOf = (prefix, event) => `${prefix}${Object.entries(sessionEvents).find(([, each]) => each === event)?.[0] ?? event}`;
var beforeAnswerKeys = {
  prompt: ["text", "note", "title", "refuse"],
  note: ["text"],
  skill: ["text"],
  instructionFile: ["text", "refuse"],
  attachedFile: ["text", "refuse"],
  reply: ["text"],
  toolCall: ["input", "result", "refuse", "note"],
  toolResult: ["output", "isError", "note"],
  notice: ["text"],
  taskStart: ["prompt", "title", "owner", "isAsync", "refuse"],
  turnEnd: ["refuse", "note"],
  contextEnd: ["refuse", "summary"],
  mail: ["text", "type", "session", "refuse", "discard"],
  send: ["text", "type", "from", "refuse"],
  offer: ["refuse"]
};
function foldBefore(event, change, askers, report) {
  return foldAnswers(methodOf("before", event), beforeAnswerKeys[event], ["refuse", "discard", "result", "session"], change, askers, report, withAnswer);
}
function takenAnswer(method, takes, answer) {
  if (answer === undefined || answer === null || answer === false)
    return;
  if (typeof answer !== "object" || Array.isArray(answer))
    throw new Error(`it answered ${JSON.stringify(answer)}, but ${method} takes an object or nothing: ${takes.map((key) => `{ ${key} }`).join(", ") || "no answer"}.`);
  const unread = Object.keys(answer).filter((key) => !takes.includes(key));
  if (unread.length > 0)
    throw new Error(`it answered ${unread.join(" and ")}, which ${method} does not take. It takes ${takes.map((key) => `{ ${key} }`).join(", ") || "no answer"}.`);
  return answer;
}
async function foldAnswers(method, takes, ends, change, askers, report, applied = (same) => same) {
  let latest = change;
  let result;
  for (const ask of askers) {
    try {
      const answer = takenAnswer(method, takes, await ask(latest));
      if (typeof answer !== "object" || answer === null)
        continue;
      const given = answer;
      const notes = [result?.["note"], given["note"]].filter((note) => typeof note === "string");
      result = { ...result, ...given, ...notes.length === 0 ? {} : { note: notes.join(`

`) } };
      if (ends.some((key) => given[key] !== undefined))
        return result;
      latest = applied(latest, answer);
    } catch (error) {
      report(error);
    }
  }
  return result;
}

// node_modules/@cmodjs/core/runtime/device.js
var cmodAppId = "1fd8a8ee972047c4a89640fd51048522";
var sha256Block = 64;
var systems = { Darwin: "darwin", Linux: "linux" };
var machines = { arm64: "arm64", aarch64: "arm64", x86_64: "x64", amd64: "x64" };
var platformUuid = /"IOPlatformUUID" = "([0-9A-Fa-f-]{36})"/;
var machineId = /^[0-9a-f]{32}$/;
var machineIdFiles = ["/etc/machine-id", "/var/lib/dbus/machine-id"];

class MissingMachineId extends Error {
}
async function readDevice(claude, store) {
  const text = await claude.fs.read(devicePath(store)).catch(ifMissing(undefined));
  return (text === undefined ? undefined : storedDevice(text)) ?? measureDevice(claude);
}
function storedDevice(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError)
      return;
    throw error;
  }
  if (!isObject(value))
    return;
  const { id, name, os, arch } = value;
  const isDevice = typeof id === "string" && machineId.test(id) && typeof name === "string" && Object.values(systems).includes(os) && Object.values(machines).includes(arch);
  return isDevice ? { id: DeviceId.parse(id), name, os, arch } : undefined;
}
async function measureDevice(claude) {
  const output = async (argv) => {
    const { exitCode, stdout, stderr } = await claude.process.run(argv);
    if (exitCode !== 0)
      throw new Error(`cmod could not read this computer: ${argv.join(" ")} ${formatExit(exitCode, stderr)}`);
    return stdout.trim();
  };
  const [system = "", node = "", machine = ""] = (await output(["uname", "-snm"])).split(/\s+/);
  const os = systems[system];
  const arch = machines[machine];
  if (os === undefined)
    throw new Error(`cmod reads the device of macOS and Linux, and this computer runs ${system}.`);
  if (arch === undefined)
    throw new Error(`cmod reads the device of arm64 and x64 computers, and this one is ${machine}.`);
  if (os === "linux")
    return { id: DeviceId.parse(await appSpecific(await linuxMachineId(claude.fs))), name: node, os, arch };
  const [platform, name] = await Promise.all([output(["ioreg", "-rd1", "-c", "IOPlatformExpertDevice"]), output(["scutil", "--get", "LocalHostName"])]);
  const uuid = platformUuid.exec(platform)?.[1];
  if (uuid === undefined)
    throw new Error("cmod could not read this computer: ioreg -rd1 -c IOPlatformExpertDevice names no IOPlatformUUID.");
  return { id: DeviceId.parse(await appSpecific(uuid.replaceAll("-", "").toLowerCase())), name, os, arch };
}
async function linuxMachineId(fs) {
  for (const path of machineIdFiles) {
    const id = (await fs.read(path).catch(ifMissing(""))).trim();
    if (machineId.test(id))
      return id;
  }
  throw new MissingMachineId(`cmod could not read this computer: neither ${machineIdFiles.join(" nor ")} holds a machine id.`);
}
async function appSpecific(machine) {
  if (!machineId.test(machine))
    throw new Error("cmod could not read this computer: its machine id is not 32 hex digits.");
  const id = (await hmacSha256(bytesOf(machine), bytesOf(cmodAppId))).slice(0, 16);
  id[6] = (id[6] ?? 0) & 15 | 64;
  id[8] = (id[8] ?? 0) & 63 | 128;
  return [...id].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function hmacSha256(key, message) {
  const sha256 = async (...parts) => new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(parts.flatMap((part) => [...part]))));
  const padded = new Uint8Array(sha256Block);
  padded.set(key);
  return sha256(padded.map((byte) => byte ^ 92), await sha256(padded.map((byte) => byte ^ 54), message));
}
function bytesOf(hex) {
  return Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
}

// node_modules/@cmodjs/core/runtime/claude-code-process.js
function processOf(data) {
  if (data.process === undefined)
    return;
  const { pid, startedAt } = data.process;
  const jobs = data.process.jobs ?? [];
  return {
    id: data.process.id ?? ProcessId.of(pid, startedAt),
    pid,
    startedAt,
    status: data.process.status ?? "starting",
    ...data.process.statusSince === undefined ? {} : { statusSince: data.process.statusSince },
    jobs,
    hasBackgroundWork: jobs.length > 0 || data.process.hasBackgroundWork === true,
    runner: data.process.runner ?? { kind: "detached" },
    isOwned: data.process.isOwned === true
  };
}

// node_modules/@cmodjs/core/runtime/release-policy.js
var defaultReleasePolicy = { idleAfterMs: 120000, holdWhileShownMs: 90000, maxBackgroundHoldMs: 14400000 };
function withRelease(global, override) {
  return { ...global, ...override };
}

// node_modules/@cmodjs/core/utils/parse-shell.js
import { basename as basename2, parse } from "./cmod-vendor.js";
var markerPattern = /\u0001(\d+)\u0001/g;
var descriptorPattern = /[0-9]+(?=[<>])/y;
var assignmentPattern = /^[A-Za-z_][A-Za-z0-9_]*(\[[^\]]*\])?\+?=/;
var dynamicPattern = /[$`]/;
var homePrefix2 = /^\$HOME(?=\/|$)/;
var clusterPattern = /^-[A-Za-z0-9]{2,}$/;
var separators = ";&|()<>";
var redirectOperators = new Set([">", ">>", ">|", "&>", "&>>", ">&", "<", "<>", "<&", "<<<"]);
var writeRedirects = new Set([">", ">>", ">|", "&>", "&>>", "<>"]);
var sequenceOperators = new Set([";", "&", "&&", "||", "|", "|&"]);
var casePatternStarts = new Set([";;", ";&", ";;&"]);
var reservedWords = new Set(["if", "then", "else", "elif", "fi", "do", "done", "while", "until", "esac", "{", "}", "!"]);
var shells = new Set(["sh", "bash", "zsh"]);
var findActions = new Set(["-exec", "-execdir", "-ok", "-okdir"]);
var gitValuedOptions = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--super-prefix", "--attr-source"]);
var nonGetoptPrograms = new Set([
  "find",
  "java",
  "javac",
  "go",
  "gcc",
  "g++",
  "clang",
  "clang++",
  "swift",
  "swiftc",
  "xcodebuild",
  "xcrun",
  "ffmpeg",
  "ffprobe",
  "openssl",
  "plutil",
  "defaults",
  "security",
  "codesign"
]);
var grep = {
  valued: "efmABCdD",
  longValued: ["--regexp", "--file", "--max-count", "--after-context", "--before-context", "--context", "--directories", "--devices", "--binary-files", "--label", "--include", "--exclude", "--exclude-dir", "--exclude-from"],
  scriptOptions: ["-e", "-f", "--regexp", "--file"]
};
var awk = {
  valued: "fFvi",
  longValued: ["--file", "--field-separator", "--assign", "--include", "--source"],
  scriptOptions: ["-f", "--file", "--source"],
  takesAssignments: true,
  inPlaceOptions: ["-i", "--include"]
};
var sed = {
  valued: "efl",
  optional: "iI",
  longValued: ["--expression", "--file", "--line-length"],
  scriptOptions: ["-e", "-f", "--expression", "--file"],
  inPlaceOptions: ["-i", "-I", "--in-place"]
};
var perl = {
  valued: "eEIMmF",
  optional: "ixdDC",
  scriptOptions: ["-e", "-E"],
  inPlaceOptions: ["-i"]
};
var fileWriters = new Map([
  ["tee", {}],
  ["rm", {}],
  ["touch", { valued: "drt", longValued: ["--date", "--reference", "--time"] }],
  ["truncate", { valued: "sr", longValued: ["--size", "--reference"] }]
]);
var copyTarget = { valued: "tS", longValued: ["--target-directory", "--suffix"], targetOptions: ["-t", "--target-directory"] };
var copyPrograms = new Map([
  ["cp", { ...copyTarget, sources: "reads" }],
  ["mv", { ...copyTarget, sources: "writes" }],
  ["ln", { ...copyTarget, sources: undefined, linksHere: true }],
  ["rsync", {
    valued: "efBTM",
    longValued: [
      "--rsh",
      "--rsync-path",
      "--filter",
      "--exclude",
      "--include",
      "--exclude-from",
      "--include-from",
      "--files-from",
      "--temp-dir",
      "--compare-dest",
      "--copy-dest",
      "--link-dest",
      "--backup-dir",
      "--suffix",
      "--chmod",
      "--chown",
      "--usermap",
      "--groupmap",
      "--timeout",
      "--contimeout",
      "--bwlimit",
      "--log-file",
      "--log-file-format",
      "--out-format",
      "--password-file",
      "--port",
      "--sockopts",
      "--max-size",
      "--min-size",
      "--max-delete",
      "--partial-dir",
      "--block-size",
      "--modify-window",
      "--iconv",
      "--checksum-choice",
      "--compress-choice",
      "--compress-level",
      "--remote-option",
      "--info",
      "--debug",
      "--address",
      "--write-batch",
      "--only-write-batch",
      "--read-batch",
      "--protocol",
      "--skip-compress"
    ],
    sources: "reads",
    skipsRemote: true
  }]
]);
var fetchers = new Map([
  ["curl", {
    valued: "AbcCdDeEFHKmoPQrTtuUwxXyYz",
    longValued: [
      "--url",
      "--data",
      "--data-raw",
      "--data-binary",
      "--data-urlencode",
      "--data-ascii",
      "--json",
      "--form",
      "--form-string",
      "--header",
      "--proxy-header",
      "--user",
      "--user-agent",
      "--referer",
      "--output",
      "--output-dir",
      "--cookie",
      "--cookie-jar",
      "--request",
      "--proxy",
      "--proxy-user",
      "--preproxy",
      "--noproxy",
      "--max-time",
      "--connect-timeout",
      "--retry",
      "--retry-delay",
      "--retry-max-time",
      "--range",
      "--continue-at",
      "--upload-file",
      "--write-out",
      "--cert",
      "--cert-type",
      "--key",
      "--key-type",
      "--cacert",
      "--capath",
      "--ciphers",
      "--config",
      "--dump-header",
      "--interface",
      "--limit-rate",
      "--max-filesize",
      "--max-redirs",
      "--resolve",
      "--connect-to",
      "--oauth2-bearer",
      "--aws-sigv4",
      "--unix-socket",
      "--abstract-unix-socket",
      "--variable",
      "--url-query",
      "--trace",
      "--trace-ascii",
      "--stderr",
      "--keepalive-time",
      "--local-port",
      "--dns-servers",
      "--doh-url",
      "--quote",
      "--telnet-option",
      "--time-cond",
      "--speed-limit",
      "--speed-time",
      "--etag-save",
      "--etag-compare",
      "--hsts",
      "--alt-svc",
      "--mail-from",
      "--mail-rcpt",
      "--mail-auth",
      "--pass",
      "--proto",
      "--proto-redir",
      "--pubkey",
      "--socks4",
      "--socks4a",
      "--socks5",
      "--socks5-hostname"
    ]
  }],
  ["wget", {
    valued: "aoeiBtOTwQPlARDIXU",
    longValued: [
      "--output-file",
      "--append-output",
      "--execute",
      "--input-file",
      "--base",
      "--tries",
      "--output-document",
      "--timeout",
      "--dns-timeout",
      "--connect-timeout",
      "--read-timeout",
      "--wait",
      "--waitretry",
      "--quota",
      "--limit-rate",
      "--directory-prefix",
      "--level",
      "--accept",
      "--reject",
      "--domains",
      "--exclude-domains",
      "--include-directories",
      "--exclude-directories",
      "--user-agent",
      "--header",
      "--user",
      "--password",
      "--http-user",
      "--http-password",
      "--post-data",
      "--post-file",
      "--body-data",
      "--body-file",
      "--method",
      "--referer",
      "--load-cookies",
      "--save-cookies",
      "--certificate",
      "--private-key",
      "--ca-certificate",
      "--ca-directory",
      "--bind-address",
      "--cut-dirs",
      "--default-page",
      "--restrict-file-names",
      "--local-encoding",
      "--remote-encoding"
    ]
  }]
]);
var su = { valued: "cgGsw", longValued: ["--command", "--session-command", "--group", "--supp-group", "--shell", "--whitelist-environment"] };
var suCodeOptions = ["-c", "--command", "--session-command"];
var fileReaders = new Map([
  ["cat", {}],
  ["head", { valued: "nc", longValued: ["--lines", "--bytes"] }],
  ["tail", { valued: "ncbs", longValued: ["--lines", "--bytes", "--pid", "--sleep-interval", "--max-unchanged-stats"] }],
  ["less", { valued: "bhjkoOpPtTxyz" }],
  ["grep", grep],
  ["egrep", grep],
  ["fgrep", grep],
  ["rg", {
    valued: "efgtTmABCjMrEd",
    longValued: ["--regexp", "--file", "--glob", "--iglob", "--type", "--type-not", "--type-add", "--max-count", "--after-context", "--before-context", "--context", "--threads", "--max-columns", "--replace", "--encoding", "--max-depth", "--max-filesize", "--sort", "--sortr", "--pre", "--pre-glob", "--engine", "--ignore-file", "--path-separator", "--context-separator", "--field-match-separator", "--field-context-separator"],
    scriptOptions: ["-e", "-f", "--regexp", "--file"]
  }],
  ["awk", awk],
  ["gawk", awk],
  ["sed", sed],
  ["gsed", sed]
]);
var wrappers = new Map([
  ["sudo", {
    valued: "CDghpRrTtUu",
    longValued: ["--close-from", "--chdir", "--group", "--host", "--prompt", "--chroot", "--role", "--type", "--command-timeout", "--other-user", "--user"],
    stops: ["-e", "--edit", "-l", "--list", "-v", "--validate", "-V", "--version", "-K", "--remove-timestamp"],
    folderOptions: ["-D", "--chdir"],
    takesAssignments: true
  }],
  ["env", {
    valued: "aCPSu",
    longValued: ["--argv0", "--chdir", "--split-string", "--unset"],
    folderOptions: ["-C", "--chdir"],
    codeOptions: ["-S", "--split-string"],
    takesAssignments: true
  }],
  ["doas", { valued: "aCu", stops: ["-C", "-L"] }],
  ["timeout", { valued: "ks", longValued: ["--kill-after", "--signal"], leadingOperands: 1 }],
  ["flock", { valued: "wEc", longValued: ["--timeout", "--wait", "--conflict-exit-code", "--command"], codeOptions: ["-c", "--command"], leadingOperands: 1 }],
  ["stdbuf", { valued: "ioe", longValued: ["--input", "--output", "--error"] }],
  ["watch", { valued: "nq", optional: "d", longValued: ["--interval", "--equexit"], shellUnless: ["-x", "--exec"] }],
  ["nohup", {}],
  ["nice", { valued: "n", longValued: ["--adjustment"] }],
  ["time", { valued: "fo", longValued: ["--format", "--output"] }],
  ["exec", { valued: "a" }],
  ["command", { stops: ["-v", "-V"] }],
  ["xargs", {
    valued: "aEdILnPs",
    optional: "eil",
    longValued: ["--arg-file", "--delimiter", "--max-args", "--max-chars", "--max-procs", "--process-slot-var"]
  }]
]);
var inlineCodeFlags = new Map([
  ["python", ["-c"]],
  ["python2", ["-c"]],
  ["python3", ["-c"]],
  ["node", ["-e", "--eval", "-p", "--print"]],
  ["bun", ["-e", "--eval", "-p", "--print"]],
  ["deno", ["eval"]],
  ["ruby", ["-e"]],
  ["perl", ["-e", "-E"]],
  ["php", ["-r"]],
  ["lua", ["-e"]],
  ["osascript", ["-e"]]
]);
function parseShell(line) {
  const result = { commands: [], writes: [], reads: [], fetches: [], isFullyParsed: true };
  parseLine(line, "", result);
  return result;
}
function parseLine(line, folder, result) {
  if (line.includes("\x01")) {
    result.isFullyParsed = false;
    return;
  }
  try {
    const { text, markers } = scan(line, 0, false);
    walk(parse(text, (name) => name === "" ? undefined : `$${name}`), markers, folder, result);
  } catch (error) {
    if (!(error instanceof SyntaxError) && !(error instanceof Error && error.message.startsWith("Bad substitution: ")))
      throw error;
    result.isFullyParsed = false;
  }
}
function scan(source, start, isNested) {
  const markers = [];
  const heredocs = [];
  const mark = (marker) => `\x01${markers.push(marker) - 1}\x01`;
  let text = "";
  let depth = 0;
  let cases = 0;
  let index = start;
  let isWordStart = true;
  while (index < source.length) {
    const char = source.charAt(index);
    const next = source.charAt(index + 1);
    if (char === `
`) {
      text += " ; ";
      index = readHeredocBodies(source, index + 1, heredocs.splice(0));
      isWordStart = true;
      continue;
    }
    if (char === " " || char === "\t") {
      text += char;
      index += 1;
      isWordStart = true;
      continue;
    }
    if (char === "#") {
      if (isWordStart)
        index = lineEnd(source, index);
      else {
        text += "\\#";
        index += 1;
      }
      continue;
    }
    if (char === "\\") {
      if (next === "")
        throw new SyntaxError("The line ends with a backslash.");
      if (next !== `
`) {
        text += char + next;
        isWordStart = false;
      }
      index += 2;
      continue;
    }
    if (char === "'" || char === "$" && next === "'") {
      const close = closingQuote(source, index + (char === "$" ? 2 : 1), "'", char === "$");
      text += source.slice(index, close + 1);
      index = close + 1;
      isWordStart = false;
      continue;
    }
    if (char === '"') {
      const quoted = readDoubleQuoted(source, index, mark);
      text += quoted.text;
      index = quoted.end;
      isWordStart = false;
      continue;
    }
    const expansion = expansionAt(source, index);
    if (expansion !== undefined) {
      text += mark(expansion);
      index = expansion.end;
      isWordStart = false;
      continue;
    }
    if ((char === "<" || char === ">") && next === "(") {
      const close = scan(source, index + 2, true).end;
      text += mark({ raw: source.slice(index, close + 1), code: [source.slice(index + 2, close)] });
      index = close + 1;
      isWordStart = false;
      continue;
    }
    if (char === "(" && next === "(" && isWordStart) {
      const end = arithmeticEnd(source, index + 2);
      if (end !== undefined) {
        if (substitutionsIn(source.slice(index + 2, end - 2)).length > 0)
          throw new SyntaxError("An arithmetic command runs a substitution.");
        index = end;
        continue;
      }
    }
    if (source.startsWith("<<<", index)) {
      text += "<<<";
      index += 3;
      isWordStart = true;
      continue;
    }
    if (char === "<" && next === "<") {
      const heredoc = readHeredocOperator(source, index);
      heredocs.push(heredoc);
      text += ` <<< ${mark(heredoc.marker)} `;
      index = heredoc.end;
      isWordStart = true;
      continue;
    }
    if (isWordStart) {
      descriptorPattern.lastIndex = index;
      const descriptor = descriptorPattern.exec(source);
      if (descriptor !== null) {
        index += descriptor[0].length;
        continue;
      }
      if (startsWord(source, index, "case"))
        cases += 1;
      if (startsWord(source, index, "esac") && cases > 0)
        cases -= 1;
    }
    if (char === "(")
      depth += 1;
    if (char === ")") {
      if (depth > 0)
        depth -= 1;
      else if (cases === 0) {
        if (!isNested)
          throw new SyntaxError("The line closes a parenthesis it never opened.");
        if (heredocs.length > 0)
          throw new SyntaxError("A heredoc inside a substitution has no body.");
        return { text, markers, end: index };
      }
    }
    text += char;
    index += 1;
    isWordStart = separators.includes(char);
  }
  if (isNested)
    throw new SyntaxError("A substitution is never closed.");
  if (depth > 0)
    throw new SyntaxError("A parenthesis is never closed.");
  if (heredocs.length > 0)
    throw new SyntaxError("A heredoc has no body.");
  return { text, markers, end: index };
}
function readDoubleQuoted(source, start, mark) {
  let text = '"';
  let index = start + 1;
  while (index < source.length) {
    const char = source.charAt(index);
    if (char === '"')
      return { text: `${text}"`, end: index + 1 };
    if (char === "\\") {
      if (source.charAt(index + 1) !== `
`)
        text += source.slice(index, index + 2);
      index += 2;
      continue;
    }
    const expansion = expansionAt(source, index);
    if (expansion !== undefined) {
      text += mark(expansion);
      index = expansion.end;
      continue;
    }
    text += char;
    index += 1;
  }
  throw new SyntaxError("A double quote is never closed.");
}
function expansionAt(source, index) {
  if (source.startsWith("$((", index)) {
    const end = arithmeticEnd(source, index + 3);
    if (end !== undefined)
      return { raw: source.slice(index, end), code: substitutionsIn(source.slice(index + 3, end - 2)), end };
  }
  if (source.startsWith("$(", index)) {
    const close = scan(source, index + 2, true).end;
    return { raw: source.slice(index, close + 1), code: [source.slice(index + 2, close)], end: close + 1 };
  }
  if (source.charAt(index) === "`") {
    const close = closingQuote(source, index + 1, "`", true);
    return { raw: source.slice(index, close + 1), code: [source.slice(index + 1, close).replace(/\\([\\`$])/g, "$1")], end: close + 1 };
  }
  return;
}
function substitutionsIn(text) {
  const code = [];
  let index = 0;
  while (index < text.length) {
    if (text.charAt(index) === "\\") {
      index += 2;
      continue;
    }
    const expansion = expansionAt(text, index);
    if (expansion === undefined)
      index += 1;
    else {
      code.push(...expansion.code);
      index = expansion.end;
    }
  }
  return code;
}
function arithmeticEnd(source, from) {
  let depth = 0;
  for (let index = from;index < source.length; index += 1) {
    const char = source.charAt(index);
    if (char === "(")
      depth += 1;
    if (char !== ")")
      continue;
    if (depth > 0)
      depth -= 1;
    else
      return source.charAt(index + 1) === ")" ? index + 2 : undefined;
  }
  throw new SyntaxError("An arithmetic expansion is never closed.");
}
function closingQuote(source, from, quote, isEscapable) {
  for (let index = from;index < source.length; index += 1) {
    const char = source.charAt(index);
    if (isEscapable && char === "\\")
      index += 1;
    else if (char === quote)
      return index;
  }
  throw new SyntaxError(`A ${quote} quote is never closed.`);
}
function lineEnd(source, index) {
  const end = source.indexOf(`
`, index);
  return end < 0 ? source.length : end;
}
function startsWord(source, index, word) {
  return source.startsWith(word, index) && /^$|[\s;&|()<>]/.test(source.charAt(index + word.length));
}
function readHeredocOperator(source, index) {
  let end = index + 2;
  const stripsTabs = source.charAt(end) === "-";
  if (stripsTabs)
    end += 1;
  while (source.charAt(end) === " " || source.charAt(end) === "\t")
    end += 1;
  let delimiter = "";
  let isQuoted = false;
  while (end < source.length && !/[\s;&|()<>]/.test(source.charAt(end))) {
    const char = source.charAt(end);
    if (char === "'" || char === '"') {
      const close = closingQuote(source, end + 1, char, char === '"');
      delimiter += source.slice(end + 1, close);
      isQuoted = true;
      end = close + 1;
    } else if (char === "\\") {
      delimiter += source.charAt(end + 1);
      isQuoted = true;
      end += 2;
    } else {
      delimiter += char;
      end += 1;
    }
  }
  if (delimiter === "")
    throw new SyntaxError("A heredoc has no delimiter.");
  return { delimiter, stripsTabs, isQuoted, marker: { raw: "", code: [] }, end };
}
function readHeredocBodies(source, from, heredocs) {
  let index = from;
  for (const heredoc of heredocs) {
    const lines = [];
    for (;; ) {
      if (index >= source.length)
        throw new SyntaxError(`The heredoc ${heredoc.delimiter} never ends.`);
      const end = lineEnd(source, index);
      const line = heredoc.stripsTabs ? source.slice(index, end).replace(/^\t+/, "") : source.slice(index, end);
      index = end + 1;
      if (line === heredoc.delimiter)
        break;
      lines.push(line);
    }
    heredoc.marker.raw = lines.join(`
`);
    heredoc.marker.code = heredoc.isQuoted ? [] : substitutionsIn(heredoc.marker.raw);
  }
  return index;
}
function walk(tokens, markers, start, result) {
  let folder = start;
  const subshells = [];
  let command = newCommand(undefined);
  let caseState;
  for (let index = 0;index < tokens.length; index += 1) {
    const token = tokens[index];
    if (typeof token !== "string" && "comment" in token)
      throw new SyntaxError("The line holds a comment the scanner left.");
    if (isWordToken(token)) {
      const word = wordOf(token, markers, folder, result);
      if (caseState === "header") {
        if (word.text === "in")
          caseState = "pattern";
      } else if (caseState === "pattern") {
        if (word.text === "esac")
          caseState = undefined;
      } else if (word.text === "case" && command.words.every((earlier) => reservedWords.has(earlier.text))) {
        caseState = "header";
      } else
        command.words.push(word);
      continue;
    }
    const operator = token.op;
    if (redirectOperators.has(operator)) {
      const target = tokens[index + 1];
      if (target === undefined || !isWordToken(target))
        throw new SyntaxError(`The redirection ${operator} has no target.`);
      index += 1;
      command.redirects.push({ operator, target: wordOf(target, markers, folder, result) });
      continue;
    }
    if (caseState !== undefined) {
      if (caseState === "pattern" && operator === ")")
        caseState = undefined;
      continue;
    }
    const following = tokens[index + 1];
    if (operator === "(" && command.words.length === 1 && following !== undefined && !isWordToken(following) && "op" in following && following.op === ")") {
      command = newCommand(undefined);
      index += 1;
      continue;
    }
    const before = result.commands.length;
    folder = finish(command, operator, folder, result);
    const writer = result.commands.length > before ? result.commands.length - 1 : undefined;
    command = newCommand(operator === "|" || operator === "|&" ? { writer } : undefined);
    if (operator === "(")
      subshells.push(folder);
    else if (operator === ")") {
      const outer = subshells.pop();
      if (outer === undefined)
        throw new SyntaxError("The line closes a subshell it never opened.");
      folder = outer;
    } else if (casePatternStarts.has(operator))
      caseState = "pattern";
    else if (!sequenceOperators.has(operator))
      throw new SyntaxError(`The parser does not know the operator ${operator}.`);
  }
  finish(command, ";", folder, result);
}
function newCommand(pipe) {
  return { words: [], redirects: [], pipe };
}
function isWordToken(token) {
  return typeof token === "string" || "op" in token && token.op === "glob";
}
function wordOf(token, markers, folder, result) {
  const raw = typeof token === "string" ? token : token.pattern;
  for (const match of raw.matchAll(markerPattern)) {
    for (const code of markers[Number(match[1])].code)
      parseLine(code, folder, result);
  }
  return {
    text: raw.replace(markerPattern, (_, index) => markers[Number(index)].raw),
    isGlob: typeof token !== "string",
    isDynamic: /[$\u0001]/.test(basename2(raw))
  };
}
function finish(command, operator, folder, result) {
  for (const redirect of command.redirects)
    addRedirect(redirect, folder, result);
  const words = withoutPrefixes(command.words);
  const [first, ...args] = words;
  if (first === undefined || first.text === "for" || first.text === "select")
    return folder;
  const here = command.redirects.findLast((redirect) => redirect.operator === "<<<");
  const stdin = here !== undefined ? { type: "text", text: here.target.text } : command.pipe !== undefined ? { type: "pipe" } : undefined;
  const reader = result.commands.length;
  const changed = addCommand(first, args, folder, stdin, result);
  const read = result.commands[reader];
  const writer = command.pipe?.writer;
  if (read !== undefined && writer !== undefined && here === undefined)
    result.commands[reader] = { ...read, input: writer };
  const isPiped = command.pipe !== undefined || operator === "|" || operator === "|&" || operator === "&";
  return changed === undefined || isPiped ? folder : changed;
}
function withoutPrefixes(words) {
  let start = 0;
  for (;; ) {
    const text = words[start]?.text;
    if (text === undefined)
      break;
    if (text === "function")
      start += 2;
    else if (reservedWords.has(text) || assignmentPattern.test(text))
      start += 1;
    else
      break;
  }
  return words.slice(start);
}
function addRedirect({ operator, target }, folder, result) {
  if (operator === "<" || operator === "<>")
    addPath(result, "reads", target, folder);
  if (writeRedirects.has(operator) || operator === ">&" && !/^([0-9]+|-)$/.test(target.text))
    addPath(result, "writes", target, folder);
}
function addCommand(first, args, folder, stdin, result) {
  if (first.isDynamic || first.isGlob)
    result.isFullyParsed = false;
  const program = basename2(first.text);
  if (program === "git")
    addGit(first, args, folder, result);
  else if (program === "find")
    addFind(first, args, folder, result);
  else if (wrappers.has(program))
    addWrapper(first, program, args, folder, stdin, result);
  else {
    const flags = expandFlags(program, args);
    const runner = result.commands.push({ argv: [first.text, ...flags], folder }) - 1;
    addEffects(program, args, flags, folder, stdin, result);
    runBy(runner, result);
    if (program === "cd")
      return changedFolder(args, folder);
  }
  return;
}
function addGit(first, args, folder, result) {
  let index = 0;
  let gitFolder = folder;
  for (let text = args[0]?.text;text?.startsWith("-") === true; text = args[index]?.text) {
    if (text === "-C")
      gitFolder = joinFolder(gitFolder, args[index + 1]?.text ?? "");
    if (text === "-c" && /^alias\.[^=]*=\s*!/i.test(args[index + 1]?.text ?? ""))
      result.isFullyParsed = false;
    index += gitValuedOptions.has(text) ? 2 : 1;
  }
  result.commands.push({ argv: [first.text, ...expandFlags("git", args.slice(index))], folder: gitFolder });
}
function addFind(first, args, folder, result) {
  const own = [];
  const actions = [];
  for (let index = 0;index < args.length; index += 1) {
    const text = args[index].text;
    if (!findActions.has(text)) {
      own.push(text);
      continue;
    }
    const end = args.findIndex((word, at) => at > index && (word.text === ";" || word.text === "+"));
    actions.push(args.slice(index + 1, end < 0 ? args.length : end));
    index = end < 0 ? args.length : end;
  }
  const runner = result.commands.push({ argv: [first.text, ...own], folder }) - 1;
  const starts = findStarts(args);
  if (own.includes("-delete"))
    for (const start of starts)
      addPath(result, "writes", start, folder);
  for (const action of actions)
    addFindAction(action, starts, folder, result);
  runBy(runner, result);
}
function addFindAction(action, starts, folder, result) {
  const [first, ...args] = action;
  if (first === undefined)
    return;
  const reads = result.reads.length;
  const writes = result.writes.length;
  addCommand(first, args, folder, undefined, result);
  if (!action.some((word) => word.text.includes("{}")))
    return;
  result.reads.splice(reads);
  result.writes.splice(writes);
  for (const start of starts) {
    const found = { commands: [], reads: result.reads, writes: result.writes, fetches: [], isFullyParsed: true };
    const [foundFirst, ...foundArgs] = action.map((word) => foundWord(word, start));
    addCommand(foundFirst, foundArgs, folder, undefined, found);
    if (!found.isFullyParsed)
      result.isFullyParsed = false;
  }
}
function foundWord(word, start) {
  if (!word.text.includes("{}"))
    return word;
  return { text: word.text.replaceAll("{}", start.text), isGlob: word.isGlob || start.isGlob, isDynamic: word.isDynamic || start.isDynamic };
}
function findStarts(args) {
  let index = 0;
  for (let text = args[0]?.text;text === "-D" || /^-([HLP]|O\d*)$/.test(text ?? ""); text = args[index]?.text)
    index += text === "-D" ? 2 : 1;
  const end = args.findIndex((word, at) => at >= index && /^[-(!),]/.test(word.text));
  const starts = args.slice(index, end < 0 ? args.length : end);
  return starts.length > 0 ? starts : [literal(".")];
}
function addWrapper(first, program, args, folder, stdin, result) {
  const wrapper = wrappers.get(program);
  if (program === "xargs" && stdin?.type !== "text")
    result.isFullyParsed = false;
  const { options, operands } = readArguments(args, wrapper, true);
  let start = args.length - operands.length;
  if (options.some((option) => wrapper.stops?.includes(option.name) === true))
    start = args.length;
  start += wrapper.leadingOperands ?? 0;
  while (wrapper.takesAssignments === true && assignmentPattern.test(args[start]?.text ?? ""))
    start += 1;
  const hasTrailingCode = wrapper.codeOptions?.includes(args[start]?.text ?? "") === true;
  const runner = result.commands.push({ argv: [first.text, ...expandFlags(program, args.slice(0, start))], folder }) - 1;
  const innerFolder = options.findLast((option) => wrapper.folderOptions?.includes(option.name) === true)?.value;
  const wrappedFolder = innerFolder === undefined ? folder : joinFolder(folder, innerFolder.text);
  const code = hasTrailingCode ? args[start + 1] : options.findLast((option) => wrapper.codeOptions?.includes(option.name) === true)?.value;
  const rest = args.slice(hasTrailingCode ? start + 2 : start);
  const isShell = wrapper.shellUnless !== undefined && !options.some((option) => wrapper.shellUnless?.includes(option.name) === true);
  const [innerFirst, ...innerArgs] = rest;
  if (code !== undefined || isShell)
    parseLine([...code === undefined ? [] : [code], ...rest].map((word) => word.text).join(" "), wrappedFolder, result);
  else if (innerFirst !== undefined)
    addCommand(innerFirst, innerArgs, wrappedFolder, stdin, result);
  runBy(runner, result);
}
function runBy(runner, result) {
  for (const command of result.commands.slice(runner + 1))
    command.runner ??= runner;
}
function addEffects(program, args, flags, folder, stdin, result) {
  const fileProgram = fileReaders.get(program);
  const fileWriter = fileWriters.get(program);
  const copyProgram = copyPrograms.get(program);
  const fetcher = fetchers.get(program);
  const inlineFlags = inlineCodeFlags.get(program);
  if (program === "eval")
    result.isFullyParsed = false;
  else if (shells.has(program))
    addShell(args, folder, stdin, result);
  else if (program === "ssh")
    addSsh(args, stdin, result);
  else if (program === "su")
    addSu(args, folder, result);
  else if (program === "source" || program === ".")
    addPath(result, "reads", readArguments(args, {}, true).operands[0], folder);
  else if (program === "dd")
    for (const word of args.filter((arg) => arg.text.startsWith("of=")))
      addPath(result, "writes", { ...word, text: word.text.slice(3) }, folder);
  else if (fileWriter !== undefined)
    for (const operand of readArguments(args, fileWriter, false).operands)
      addPath(result, "writes", operand, folder);
  else if (copyProgram !== undefined)
    addCopy(copyProgram, args, folder, result);
  else if (fileProgram !== undefined)
    addFileArguments(fileProgram, args, folder, result);
  else if (fetcher !== undefined)
    addFetches(fetcher, args, result);
  else if (inlineFlags !== undefined) {
    if (program === "perl" && readArguments(args, perl, false).options.some((option) => option.name === "-i"))
      addFileArguments(perl, args, folder, result);
    const script = args.find((word) => !word.text.startsWith("-") || word.text === "-");
    const readsCodeFromPipe = stdin?.type === "pipe" && (script === undefined || script.text === "-");
    if (flags.some((flag) => inlineFlags.includes(flag)) || stdin?.type === "text" || readsCodeFromPipe)
      result.isFullyParsed = false;
  }
}
function addShell(args, folder, stdin, result) {
  const { options, operands } = readArguments(args, { valued: "oO", longValued: ["--rcfile", "--init-file"] }, true);
  const script = operands[0];
  if (options.some((option) => option.name === "-c")) {
    if (script !== undefined)
      parseLine(script.text, folder, result);
  } else if (script === undefined || options.some((option) => option.name === "-s"))
    addStdinCode(stdin, folder, result);
}
function addSsh(args, stdin, result) {
  const { operands } = readArguments(args, { valued: "BbcDEeFIiJLlmOoPpQRSWw" }, true);
  const remote = operands.slice(1);
  if (remote.length > 0)
    parseLine(remote.map((word) => word.text).join(" "), "~", result);
  else if (operands.length > 0)
    addStdinCode(stdin, "~", result);
}
function addSu(args, folder, result) {
  const code = readArguments(args, su, false).options.findLast((option) => suCodeOptions.includes(option.name))?.value;
  if (code !== undefined)
    parseLine(code.text, folder, result);
}
function addFetches(fetcher, args, result) {
  const { options, operands } = readArguments(args, fetcher, false);
  const urls = [...options.filter((option) => option.name === "--url").flatMap((option) => option.value === undefined ? [] : [option.value]), ...operands];
  for (const url of urls)
    result.fetches.push(/^[a-z][a-z0-9+.-]*:\/\//i.test(url.text) ? url.text : `http://${url.text}`);
}
function addStdinCode(stdin, folder, result) {
  if (stdin?.type === "text")
    parseLine(stdin.text, folder, result);
  if (stdin?.type === "pipe")
    result.isFullyParsed = false;
}
function addCopy(program, args, folder, result) {
  const { options, operands } = readArguments(args, program, false);
  const target = options.findLast((option) => program.targetOptions?.includes(option.name) === true)?.value;
  const only = operands[0];
  if (program.linksHere === true && target === undefined && operands.length === 1 && only !== undefined) {
    addPath(result, "writes", { ...only, text: basename2(only.text) }, folder);
    return;
  }
  const destination = target ?? operands.at(-1);
  const sources = target === undefined ? operands.slice(0, -1) : operands;
  if (destination === undefined || sources.length === 0)
    return;
  const isLocal = (word) => program.skipsRemote !== true || !/^[^/]*:/.test(word.text);
  for (const source of sources.filter(isLocal)) {
    if (program.sources !== undefined)
      addPath(result, program.sources, source, folder);
    if (isLocal(destination) && !source.isGlob && !destination.isGlob)
      addPathText(result, "writes", `${destination.text.replace(/\/+$/, "")}/${basename2(source.text)}`, folder);
  }
  if (isLocal(destination))
    addPath(result, "writes", destination, folder);
}
function addFileArguments(program, args, folder, result) {
  const { options, operands } = readArguments(args, program, false);
  const inPlace = options.find((option) => program.inPlaceOptions?.includes(option.name) === true && (program !== awk || option.value?.text === "inplace"));
  let files = operands;
  if (program === sed && inPlace !== undefined && inPlace.value === undefined) {
    const suffix = files[0]?.text;
    const hasScriptOption = options.some((option) => program.scriptOptions?.includes(option.name) === true);
    if (suffix === "" || !hasScriptOption && suffix !== undefined && /^\.[\w.-]*$/.test(suffix))
      files = files.slice(1);
  }
  if (program.scriptOptions !== undefined && !options.some((option) => program.scriptOptions?.includes(option.name) === true))
    files = files.slice(1);
  if (program.takesAssignments === true)
    files = files.filter((file) => !assignmentPattern.test(file.text));
  for (const file of files)
    addPath(result, inPlace === undefined ? "reads" : "writes", file, folder);
}
function readArguments(args, spec, stopsAtOperand) {
  const options = [];
  const operands = [];
  for (let index = 0;index < args.length; index += 1) {
    const word = args[index];
    const text = word.text;
    if (text === "--") {
      operands.push(...args.slice(index + 1));
      break;
    }
    if (word.isGlob || text === "-" || !text.startsWith("-")) {
      if (stopsAtOperand) {
        operands.push(...args.slice(index));
        break;
      }
      operands.push(word);
      continue;
    }
    if (text.startsWith("--")) {
      const equals = text.indexOf("=");
      if (equals >= 0)
        options.push({ name: text.slice(0, equals), value: literal(text.slice(equals + 1)) });
      else if (spec.longValued?.includes(text) === true) {
        options.push({ name: text, value: args[index + 1] });
        index += 1;
      } else
        options.push({ name: text, value: undefined });
      continue;
    }
    for (let at = 1;at < text.length; at += 1) {
      const letter = text.charAt(at);
      const rest = text.slice(at + 1);
      if (spec.optional?.includes(letter) === true) {
        options.push({ name: `-${letter}`, value: rest === "" ? undefined : literal(rest) });
        break;
      }
      if (spec.valued?.includes(letter) === true) {
        if (rest !== "")
          options.push({ name: `-${letter}`, value: literal(rest) });
        else {
          options.push({ name: `-${letter}`, value: args[index + 1] });
          index += 1;
        }
        break;
      }
      options.push({ name: `-${letter}`, value: undefined });
    }
  }
  return { options, operands };
}
function expandFlags(program, args) {
  const texts = args.map((word) => word.text);
  if (nonGetoptPrograms.has(program))
    return texts;
  const spec = fileReaders.get(program) ?? wrappers.get(program);
  const takesValue = `${spec?.valued ?? ""}${spec?.optional ?? ""}`;
  const end = texts.indexOf("--");
  return texts.flatMap((text, index) => end >= 0 && index > end || !clusterPattern.test(text) ? [text] : expandCluster(text, takesValue));
}
function expandCluster(cluster, takesValue) {
  const flags = [];
  for (let index = 1;index < cluster.length; index += 1) {
    const letter = cluster.charAt(index);
    if (takesValue.includes(letter) && index < cluster.length - 1)
      return [...flags, `-${cluster.slice(index)}`];
    flags.push(`-${letter}`);
  }
  return flags;
}
function changedFolder(args, folder) {
  const target = args.find((word) => !word.text.startsWith("-") || word.text === "-");
  if (target === undefined)
    return "~";
  return joinFolder(folder, target.text === "-" ? "$OLDPWD" : target.text);
}
function addPath(result, access, word, folder) {
  if (word !== undefined && !word.isGlob)
    addPathText(result, access, word.text, folder);
}
function addPathText(result, access, path, folder) {
  if (path === "" || path.startsWith("/dev/"))
    return;
  const joined = joinFolder(folder, path);
  if (dynamicPattern.test(joined.replace(homePrefix2, "")))
    result.isFullyParsed = false;
  result[access].push(joined);
}
function joinFolder(folder, path) {
  return folder === "" || /^(\/|~|\$HOME(\/|$))/.test(path) ? path : `${folder}/${path}`;
}
function literal(text) {
  return { text, isGlob: false, isDynamic: false };
}

// node_modules/@cmodjs/core/utils/call-effects.js
import { resolve as resolve3 } from "./cmod-vendor.js";
function callEffects(use, workspace) {
  const { fs } = workspace;
  const absolute = (path, folder = workspace.cwd) => resolve3(folder, expandHome(path, workspace.home, workspace.configRoot));
  const access = (path) => ({ path: absolute(path), contents: undefined });
  const effects = { shell: undefined, reads: [], writes: [], urls: [], subagent: undefined };
  if (use.tool === "Bash") {
    const line = textField(use, "command");
    const parsed = parseShell(line);
    const commands = parsed.commands.map(({ argv, folder }) => ({ argv, folder: absolute(folder) }));
    effects.shell = { line, commands, isFullyParsed: parsed.isFullyParsed };
    effects.reads = parsed.reads.map(access);
    effects.writes = parsed.writes.map(access);
    effects.urls = parsed.fetches;
  } else if (use.tool === "PowerShell") {
    effects.shell = { line: textField(use, "command"), commands: [], isFullyParsed: false };
  } else if (use.tool === "Edit") {
    const path = absolute(textField(use, "file_path"));
    effects.writes = [{ path, contents: once(() => editedContents(use, path, fs)) }];
  } else if (use.tool === "Write") {
    const path = absolute(textField(use, "file_path"));
    const content = textField(use, "content");
    effects.writes = [{ path, contents: once(async () => contentsOf(content, await previousContentOf(path, fs))) }];
  } else if (use.tool === "NotebookEdit") {
    const path = absolute(textField(use, "notebook_path"));
    effects.writes = [{ path, contents: once(async () => contentsOf(undefined, await previousContentOf(path, fs))) }];
  } else if (use.tool === "Read") {
    effects.reads = [access(textField(use, "file_path"))];
  } else if (use.tool === "Grep") {
    effects.reads = [access(optionalTextField(use, "path") ?? "")];
  } else if (use.tool === "Glob") {
    const folder = absolute(optionalTextField(use, "path") ?? "");
    effects.reads = [{ path: absolute(textField(use, "pattern"), folder), contents: undefined }];
  } else if (use.tool === "WebFetch") {
    effects.urls = [textField(use, "url")];
  } else if (use.tool === "Agent") {
    effects.subagent = optionalTextField(use, "subagent_type") ?? "general-purpose";
  }
  return effects;
}
async function editedContents(use, path, fs) {
  const previousContent = await previousContentOf(path, fs);
  const oldString = textField(use, "old_string");
  const newString = textField(use, "new_string");
  if (oldString === "")
    return contentsOf(previousContent === undefined || previousContent === "" ? newString : undefined, previousContent);
  if (previousContent === undefined || !previousContent.includes(oldString))
    return contentsOf(undefined, previousContent);
  const content = fieldOf(use, "replace_all") === true ? previousContent.split(oldString).join(newString) : previousContent.replace(oldString, () => newString);
  return contentsOf(content, previousContent);
}
async function previousContentOf(path, fs) {
  const stat = await fs.stat(path).catch(ifMissing(undefined));
  return stat?.kind === "file" ? fs.read(path) : undefined;
}
function contentsOf(content, previousContent) {
  return { ...content === undefined ? {} : { content }, ...previousContent === undefined ? {} : { previousContent } };
}
function once(load) {
  let loaded;
  return () => loaded ??= load();
}
function fieldOf(use, name) {
  return use.input[name];
}

class InvalidCall extends Error {
}
function textField(use, name) {
  const value = fieldOf(use, name);
  if (typeof value !== "string")
    throw new InvalidCall(`The ${use.tool} call has no text field ${name}.`);
  return value;
}
function optionalTextField(use, name) {
  return fieldOf(use, name) === undefined ? undefined : textField(use, name);
}

// node_modules/@cmodjs/core/runtime/hooks.js
function classicHook(event, hook, report) {
  const routed = async (e, next) => {
    const ours = await Promise.resolve().then(() => hook(e, next.signal)).catch((error) => {
      report({ id: `hook:${event}`, message: `The ${event} listener failed`, error });
      return;
    });
    if (ours === undefined)
      return next(e);
    return mergeClassic(await next(e), ours);
  };
  return routed;
}
function classicFailure(failed) {
  const routed = async (e, error, next) => {
    const ours = await failed(e, error);
    return ours === undefined ? undefined : mergeClassic(await next(e), ours);
  };
  return routed;
}
var frontmatter = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
var baseDirectoryLine = /^Base directory for this skill: [^\n]*\n\n/;
function userSkillHook(claude) {
  return async (e, next) => {
    const { name, root } = claude.plugin;
    if (!e.skill.startsWith(`${name}:`))
      return next(e);
    const skill = e.skill.slice(name.length + 1);
    const skills = `${root}/skills`;
    if (!await claude.fs.exists(skills) || !(await claude.fs.list(skills)).some((entry) => entry.name === skill))
      return next(e);
    if ((await claude.fs.stat(`${skills}/${skill}`)).kind !== "dir")
      return next(e);
    const env = { HOME: await claude.env.home(), CLAUDE_CONFIG_DIR: await claude.env.configHome() };
    for (const { folder } of configFolders(env, name, await claude.session.root()).toReversed()) {
      const path = `${folder}/skills/${skill}/SKILL.md`;
      if (await claude.fs.exists(path))
        return { text: `${baseDirectoryLine.exec(e.text)?.[0] ?? ""}${(await claude.fs.read(path)).replace(frontmatter, "")}` };
    }
    return next(e);
  };
}
async function callFiles(name, claude, folders, use, cwd) {
  try {
    const { home, configRoot } = await folders;
    if (home === undefined)
      throw new Error("HOME is not set, so ~ in a path has no meaning.");
    const { shell, reads, writes } = callEffects(use, { cwd, home, ...configRoot === undefined ? {} : { configRoot }, fs: claude.fs });
    const known = (accesses) => accesses.map(({ path }) => path).filter((path) => shell === undefined || !dynamicPattern.test(path));
    const unchecked = (path) => (error) => {
      if (!isMissing(error))
        claude.ui.warn("call:files", `${name}: the ${use.tool} call reads ${path}, which could not be checked: ${messageOf(error)}`);
      return;
    };
    const read = await Promise.all(known(reads).map(async (path) => (await claude.fs.stat(path).catch(unchecked(path)))?.kind === "file" ? [path] : []));
    return { read: read.flat(), changed: known(writes) };
  } catch (error) {
    if (!(error instanceof InvalidCall))
      claude.ui.warn("call:files", `${name}: the ${use.tool} call lists no files: ${messageOf(error)}`);
    return { read: [], changed: [] };
  }
}
function mergeClassic(below, ours) {
  const merged = { ...below, ...ours };
  const context = [...below["additionalContext"] ?? [], ...ours["additionalContext"] ?? []];
  if (context.length > 0)
    merged["additionalContext"] = context;
  return merged;
}

// node_modules/@cmodjs/core/runtime/sessions.js
var conversationMethods = {
  sessions: "cmod:sessions",
  session: "cmod:session",
  search: "cmod:search",
  messages: "cmod:messages",
  turns: "cmod:turns",
  contexts: "cmod:contexts",
  tasks: "cmod:tasks",
  goal: "cmod:goal",
  mail: "cmod:mail",
  updateGoal: "cmod:updateGoal",
  subscribe: "cmod:subscribe",
  subscribeSession: "cmod:subscribeSession",
  watchBefore: "cmod:watchBefore",
  invalidateOffers: "cmod:invalidateOffers",
  act: "cmod:act",
  changed: "cmod:changed",
  before: "cmod:before",
  reply: "cmod:reply",
  cancel: "cmod:cancel",
  sessionColor: "cmod:sessionColor",
  sessionMetadata: "cmod:sessionMetadata",
  currentSession: "cmod:currentSession",
  harnesses: "cmod:harnesses",
  start: "cmod:start"
};
var sessionFields = { id: true, title: true, color: true, project: true, cwd: true, model: true, parent: true, isHeadless: true, metadata: true, startedAt: true, lastAt: true, forkedFrom: true, isRunning: true, agentType: true, repository: true, repositoryUrl: true, root: true, effort: true, contextPercent: true, visitedAt: true, device: true, waitingFor: true, lastTurn: true, openCall: true, restore: true, task: true };
async function usageOf(claude) {
  const [model, usage] = await Promise.all([claude.session.model(), claude.session.usage()]);
  const { tokens, window, percent } = usage.context;
  const rateLimits = usage.rateLimits.map(({ kind, percentUsed, resetsAt }) => ({ type: kind, percent: percentUsed, ...resetsAt === undefined ? {} : { resetsAt } }));
  return { model, contextWindow: { ...tokens === undefined ? {} : { tokenCount: tokens }, size: window, ...percent === undefined ? {} : { percent } }, rateLimits, ...usage.cost === undefined ? {} : { cost: { usd: usage.cost.usd } } };
}
function payloadOf(change) {
  if (change.type === Message)
    return change.message;
  if ("turn" in change)
    return change.turn;
  if ("context" in change)
    return change.context;
  if ("task" in change) {
    const { id, title, agentType, model, openedBy, openedAt, closedAt, isBackground, forkedFrom } = change.task;
    const owner = { id, title, ...agentType === undefined ? {} : { agentType }, ...model === undefined ? {} : { model }, ...forkedFrom === undefined ? {} : { forkedFrom }, startedAt: openedAt };
    return { id, title, openedBy, openedAt, ...closedAt === undefined ? {} : { closedAt }, ...isBackground === true ? { isBackground } : {}, owner };
  }
  if ("usage" in change)
    return change.usage;
  if ("mail" in change)
    return change.mail;
  if ("offer" in change)
    return change.offer;
  return change.goal;
}
function isHeardBy(event, matcher, change) {
  const named = change.type === Message ? event === Message || event === change.message.type : event === change.type;
  return named && (matcher === undefined || matches(payloadOf(change), matcher));
}
function ownedSession(data) {
  return data.id === unsavedTask ? noSession : SessionId.parse(data.id);
}
function taskOfChange(change) {
  if (change.type === Message)
    return change.message.task;
  if (change.type === SubagentStart || change.type === SubagentEnd)
    return change.task.id === "" ? change.task.parent : change.task.id;
  if (change.type === TurnStart || change.type === TurnEnd)
    return change.turn.prompt.task;
  if (change.type === ContextStart || change.type === ContextEnd)
    return change.context.task;
  if (change.type === GoalChange)
    return change.goal.task;
  if (change.type === Offer)
    return change.offer.task;
  return;
}
function ownerOfChange(change) {
  if (change.type === SubagentStart || change.type === SubagentEnd)
    return change.task.parent;
  return taskOfChange(change);
}
function contextOfChange(change) {
  if (change.type === Message)
    return change.message.context;
  if (change.type === TurnStart || change.type === TurnEnd)
    return change.turn.context;
  if (change.type === ContextStart || change.type === ContextEnd)
    return change.context.number;
  if (change.type === SubagentStart || change.type === SubagentEnd)
    return change.task.context;
  return;
}
function isInScope(scope, session, change, isUnder) {
  if (scope.session !== undefined && scope.session !== session)
    return false;
  const task = taskOfChange(change);
  if (scope.isAgent === true)
    return (change.type === SubagentStart || change.type === SubagentEnd ? change.task.parent : task) === scope.task;
  if (scope.task !== undefined && (task === undefined || !isUnder(task, scope.task)))
    return false;
  if (scope.context !== undefined && (contextOfChange(change) !== scope.context || ownerOfChange(change) !== scope.task))
    return false;
  if (scope.turn === undefined)
    return true;
  if (change.type === Message)
    return change.message.turn === scope.turn;
  return (change.type === TurnStart || change.type === TurnEnd) && change.turn.prompt.id === scope.turn;
}
function withoutPermissionCheck(name, hearer) {
  return `${name}: ${hearer} hears Claude Code's permission check, so hooks/register.ts must call registerPermissionCheck(addHook) after registerMod.`;
}
function createSessionsClient({ name, claude, report, hearChanges, hookOn, routeOn, permissionRoutes }) {
  const call = async (method, input) => await claude.cmod.call({ to: cmodPluginName, method, input });
  const listening = new Map;
  const deciding = new Map;
  const queued = new Set;
  const parents = new Map;
  const readingParents = new Map;
  const known = new Map;
  let current = { id: noSession, title: "", project: "", cwd: "", model: "", harness: claudeCodeHarness, isHeadless: false, metadata: {}, startedAt: "", lastAt: "", isRunning: true };
  let told = { session: noSession };
  let described;
  const ownOnly = (method) => new Error(`${name}: ${method} works only in a mod's own session.`);
  const colored = ({ color: _color, ...data }) => told.session === data.id && told.color !== undefined ? { ...data, color: told.color } : data;
  const describedAs = ({ parent: _parent, ...data }, { session: _session, ...metadata }) => ({ ...data, ...metadata });
  const withMetadata = (data) => described?.session === data.id ? describedAs(data, described) : data;
  const relist = (told) => {
    const listed = known.get(told.session);
    if (listed !== undefined)
      known.set(told.session, describedAs(listed, told));
  };
  const redescribe = (next) => {
    described = next;
    current = withMetadata(current);
    relist(next);
  };
  const keyOf = (scope) => scope.session ?? current.id;
  const tellings = new Set;
  const subscribe = (key) => {
    if (queued.has(key))
      return;
    queued.add(key);
    const telling = Promise.resolve().then(async () => {
      queued.delete(key);
      const heard = (from) => [...from.get(key) ?? []].map(({ event, matcher, options, scope }) => ({ event, matcher: matcher === undefined ? undefined : sentMatcher(matcher), scope, ...options.onFailure === "refuse" ? { onFailure: "refuse" } : {}, ...options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs } }));
      const tracksTasks = [...listening.get(key) ?? [], ...deciding.get(key) ?? []].some(({ scope }) => scope.task !== undefined || scope.isEveryAgent === true);
      const subscriptions = [...heard(listening), ...tracksTasks ? [{ event: SubagentStart }] : []];
      await call(conversationMethods.subscribe, { session: key, subscriptions }).catch((error) => report(`sessions:${key}`, `Hears nothing from session ${key}`, error));
      await call(conversationMethods.watchBefore, { session: key, subscriptions: heard(deciding) }).catch((error) => report(`before:${key}`, `Changes nothing in session ${key}`, error));
      if (tracksTasks)
        await Promise.resolve(parentsOf(SessionId.parse(key))).catch((error) => report(`tasks:${key}`, "Could not read the tasks it listens under", error));
    });
    tellings.add(telling);
    telling.finally(() => tellings.delete(telling));
  };
  const subscribed = async () => {
    while (tellings.size > 0)
      await Promise.all(tellings);
  };
  const parentsOf = (session) => {
    const known = parents.get(session);
    if (known !== undefined)
      return known;
    const reading = readingParents.get(session);
    if (reading !== undefined)
      return reading;
    const read = whileCmodInstalls(() => call(conversationMethods.tasks, { session, all: true }), claude.clock.after, callDeadline.ms).then((tasks) => {
      const tree = new Map(tasks.map((task) => [task.id, task.parent]));
      parents.set(session, tree);
      return tree;
    }).finally(() => readingParents.delete(session));
    readingParents.set(session, read);
    return read;
  };
  const isUnderIn = (tree) => (task, ancestor) => {
    for (let at = task, steps = 0;at !== undefined && steps < 64; at = tree?.get(at), steps += 1)
      if (at === ancestor)
        return true;
    return false;
  };
  const inScope = ({ scope }, session, change) => {
    if (scope.task === undefined || scope.isAgent === true)
      return isInScope(scope, session, change, isUnderIn(undefined));
    const tree = parentsOf(session);
    if (tree instanceof Map)
      return isInScope(scope, session, change, isUnderIn(tree));
    return tree.then((read) => isInScope(scope, session, change, isUnderIn(read)), (error) => {
      report(`tasks:${session}`, "Could not read the tasks it listens under", error);
      return false;
    });
  };
  const remember = (session, change) => {
    if (change.type !== SubagentStart)
      return;
    parents.get(session)?.set(change.task.id, change.task.parent);
    readingParents.get(session)?.then((tree) => tree.set(change.task.id, change.task.parent), (error) => claude.ui.warn("tasks:read", `${name}: the tasks of ${session} stay unread until the next change: ${messageOf(error)}`));
  };
  const add = (into, scope, event, method, args, onChange) => {
    const key = keyOf(scope);
    const entry = { scope, event, method, ...listenerOf(name, method, args) };
    const set = into.get(key) ?? new Set;
    set.add(entry);
    into.set(key, set);
    onChange(key);
    return {
      remove() {
        for (const [at, held] of into) {
          if (!held.delete(entry))
            continue;
          if (held.size === 0)
            into.delete(at);
          onChange(at);
          return;
        }
      }
    };
  };
  const refusalOf = (options, takes, error) => options.onFailure === "refuse" && takes.includes("refuse") ? { refuse: `${name}: ${messageOf(error)}` } : undefined;
  const invoke = (method, options, cancel, run, takes = []) => withinTime(claude.clock, method, options, cancel, run).catch((error) => {
    if (cancel.aborted || error instanceof PassedTimeout && !method.startsWith("before"))
      return;
    report(`session:${method}`, `The ${method} listener failed`, error);
    return refusalOf(options, takes, error);
  });
  const decidersOf = (session, event) => [...deciding.get(session) ?? []].filter((entry) => entry.event === event);
  const decides = async (entry, session, change) => (entry.matcher === undefined || matches(payloadOf(change), entry.matcher)) && await inScope(entry, session, change);
  const combined = async (session, event, change, cancel) => {
    const askers = decidersOf(session, event).map((entry) => async (latest) => {
      if (!await decides(entry, session, latest))
        return;
      const payload = await payloadFor(session, latest);
      return invoke(entry.method, entry.options, cancel, async (time) => takenAnswer(entry.method, beforeAnswerKeys[event], await entry.listener(payload, time)), beforeAnswerKeys[event]);
    });
    const answer = await foldBefore(event, change, askers, (error) => report(`session:${methodOf("before", event)}`, `The ${methodOf("before", event)} listener failed`, error));
    return answer?.note === undefined ? answer : { ...answer, note: modNote(name, answer.note) };
  };
  const eventMethods = (scopeOf, hasBefore, ended) => {
    const method = (into, named, event) => (...args) => {
      if (ended !== undefined)
        throw new Error(`${name}: ${ended} has ended, so its ${named} never fires. Listen on its Session.`);
      const scope = scopeOf();
      if (routeOn === undefined || keyOf(scope) !== current.id)
        throw ownOnly(named);
      return add(into, scope, event, named, args, subscribe);
    };
    return Object.fromEntries([
      ...Object.entries(sessionEvents).filter(([named]) => named !== "Offer" && named !== "Send").map(([named, event]) => [`on${named}`, method(listening, `on${named}`, event)]),
      ...hasBefore ? beforeEvents.map((named) => [`before${named}`, method(deciding, `before${named}`, sessionEvents[named])]) : []
    ]);
  };
  let folders;
  const withFiles = async (message) => {
    if (message.type !== ToolCall && message.type !== ToolResult)
      return message;
    folders ??= Promise.all([claude.env.home(), claude.env.configHome()]).then(([home, configRoot]) => ({ home, configRoot }));
    return { ...message, files: await callFiles(name, claude, folders, { tool: message.name, input: message.input }, message.cwd) };
  };
  const messagesFrom = async (method, input) => Promise.all((await call(method, input)).map(withFiles));
  const searched = (request, matcher) => ({
    async* [Symbol.asyncIterator]() {
      let before = request["before"];
      for (;; ) {
        const page = await messagesFrom(conversationMethods.search, { ...request, ...before === undefined ? {} : { before } });
        for (const message of page)
          if (matcher === undefined || matches(message, matcher))
            yield message;
        const last = page.at(-1);
        if (last === undefined || page.length < searchLimit)
          return;
        before = { session: last.session, id: last.id };
      }
    }
  });
  const recordPart = (scope, ended) => ({
    search: (text, matcher) => searched({ text, ...scope }, matcher),
    ...eventMethods(() => scope, true, ended)
  });
  const turnOf = (scope, data) => {
    const task = data.prompt.task ?? scope.task;
    return {
      ...data,
      ...recordPart({ ...scope, ...task === undefined ? {} : { task }, turn: data.prompt.id }, data.closedAt === undefined ? undefined : `turn ${data.prompt.id}`),
      messages: () => messagesFrom(conversationMethods.messages, { session: scope.session, turn: data.prompt.id, ...task === undefined ? {} : { task } }),
      stop: async () => {
        if (data.closedAt !== undefined)
          throw new Error(`${name}: turn ${data.prompt.id} has ended, so there is nothing to stop.`);
        const session = scope.session ?? current.id;
        await act(session, "abort", { turn: data.prompt.id }, task === undefined ? undefined : { session, task });
      }
    };
  };
  const contextOf = (scope, data) => {
    const owned = { ...scope.session === undefined ? {} : { session: scope.session }, ...data.task === undefined ? {} : { task: data.task } };
    return {
      ...data,
      ...recordPart({ ...owned, context: data.number }, data.closedAt === undefined ? undefined : `context ${data.number}`),
      turns: async () => (await call(conversationMethods.turns, { ...owned, context: data.number })).map((turn) => turnOf(owned, turn))
    };
  };
  const subagentOf = (session, data) => {
    const record = data.isBackground === true ? { session: ownedSession(data) } : { session, task: data.id };
    return {
      id: data.id,
      title: data.title,
      openedBy: data.openedBy,
      openedAt: data.openedAt,
      ...data.closedAt === undefined ? {} : { closedAt: data.closedAt },
      ...data.status === undefined ? {} : { status: data.status },
      ...data.name === undefined ? {} : { name: data.name },
      ...data.spawnedBy === undefined ? {} : { spawnedBy: data.spawnedBy },
      ...data.isBackground === true ? { isBackground: true } : {},
      owner: ownerOf(session, data),
      ...recordPart({ session, task: data.id }),
      search: (text, matcher) => searched({ text, ...record }, matcher),
      subagents: async () => (await call(conversationMethods.tasks, record)).map((task) => subagentOf(record.session, task)),
      messages: () => messagesFrom(conversationMethods.messages, record)
    };
  };
  const payloadFor = async (session, change) => {
    const scope = { session };
    if (change.type === Message)
      return withFiles(change.message);
    if ("turn" in change)
      return turnOf(scope, change.turn);
    if ("context" in change)
      return contextOf(scope, change.context);
    if ("task" in change)
      return subagentOf(session, change.task);
    if ("usage" in change)
      return change.usage;
    if ("mail" in change)
      return change.mail;
    if ("offer" in change)
      return change.offer;
    return change.goal;
  };
  const act = (session, action, input, owned) => call(conversationMethods.act, { session: owned?.session ?? session, action, input, ...owned === undefined ? {} : { task: owned.task } });
  const sendHere = async ({ type, text, as }) => {
    if (type === Note) {
      if (as !== undefined)
        throw new Error(`${name}: a Note is always from this mod, so it takes no as.`);
      const added = await claude.session.append({ message: { type: "user", content: [{ type: "text", text: modNote(name, text) }] } });
      if (added.deny !== undefined)
        throw new Error(`${name}: Claude Code refused the note: ${added.deny}`);
      return;
    }
    const submitted = await claude.prompt.submit({ text, ...as === Person ? { asUser: true } : {} });
    if ("drop" in submitted && typeof submitted.drop === "string")
      throw new Error(`${name}: Claude Code dropped the prompt: ${submitted.drop}`);
  };
  const surfacesHere = async () => [...await claude.session.surfaces()];
  const isPast = (sequence, last) => Sequence.epochOf(sequence) !== Sequence.epochOf(last) || Sequence.countOf(sequence) > Sequence.countOf(last);
  const subscribeTo = (session, after, stop) => ({
    async* [Symbol.asyncIterator]() {
      if (hearChanges === undefined)
        throw new Error(`${name}: subscribe needs a connection to cmod serve, which this code lacks.`);
      const heard = [];
      let wake;
      stop?.addEventListener("abort", () => wake?.(), { once: true });
      const subscribed = (since) => call(conversationMethods.subscribeSession, { session, ...since === undefined ? {} : { after: since } });
      const first = await subscribed(after);
      const listening = hearChanges(session, first.provider, (change) => {
        heard.push(change);
        wake?.();
      });
      try {
        await listening.ready;
        const caught = await subscribed(first.sequence);
        let last = first.sequence;
        for (const answer of [first, caught]) {
          if (answer.snapshot !== undefined) {
            const snapshot = answer.snapshot;
            yield { kind: "snapshot", sequence: answer.sequence, session: sessionOf(() => snapshot, undefined, false, false) };
            last = answer.sequence;
          } else
            for (const { sequence, part } of answer.changes) {
              if (!isPast(sequence, last) && answer === caught)
                continue;
              yield { kind: "change", sequence, part };
              last = sequence;
            }
        }
        for (;; ) {
          if (stop?.aborted === true)
            return;
          const next = heard.shift();
          if (next === undefined) {
            await new Promise((resolve) => wake = resolve);
            wake = undefined;
            continue;
          }
          if (!isPast(next.sequence, last))
            continue;
          last = next.sequence;
          yield { kind: "change", sequence: next.sequence, part: next.part };
        }
      } finally {
        listening.remove();
      }
    }
  });
  const sessionOf = (read, owned, isOwner = owned !== undefined, hears = true) => {
    const id = () => read().id;
    const isHere = () => owned === undefined && id() === current.id;
    const scope = () => owned === undefined ? { session: id(), isAgent: true } : { session: owned.session, task: owned.task, isAgent: true };
    const where = () => owned === undefined ? { session: id() } : { session: owned.session, task: owned.task };
    const turnsOf = async (options = {}) => (await call(conversationMethods.turns, { ...where(), ...options })).map((turn) => turnOf(where(), turn));
    const contextsOf = async () => (await call(conversationMethods.contexts, where())).map((context) => contextOf(where(), context));
    const field = (get) => ({ get, enumerable: true, configurable: true });
    const data = Object.defineProperties({}, {
      ...Object.fromEntries(Object.keys(sessionFields).map((key) => [key, field(() => read()[key])])),
      native: field(() => nativeOf(read().harness, read().id)),
      process: field(() => processOf(read())),
      releasePolicy: field(() => withRelease(defaultReleasePolicy, read().release))
    });
    const session = Object.assign(data, {
      search: (text, matcher) => recordPart(scope()).search(text, matcher),
      ...hears ? eventMethods(scope, true) : {},
      context: async () => {
        const all = await contextsOf();
        const last = all.at(-1);
        if (last === undefined)
          throw new Error(`${name}: session ${id()} has no context yet.`);
        return last;
      },
      contexts: contextsOf,
      turn: async () => {
        const [last] = await turnsOf({ last: 1 });
        return last?.closedAt === undefined ? last : undefined;
      },
      turns: turnsOf,
      messages: (options = {}) => messagesFrom(conversationMethods.messages, { ...where(), ...options }),
      subagents: async () => (await call(conversationMethods.tasks, where())).map((each) => subagentOf(id(), each)),
      subagent: async (subagentId) => {
        const found = (await call(conversationMethods.tasks, where())).find((each) => each.id === subagentId);
        return found === undefined ? undefined : subagentOf(id(), found);
      },
      update: async (changes) => {
        try {
          updateOf(changes);
          if (changes.metadata !== undefined)
            withMetadataEntry(read().metadata, name, changes.metadata);
        } catch (error) {
          throw new Error(`${name}: ${messageOf(error)}`);
        }
        const told = await act(id(), "update", changes, owned);
        if (changes.release !== undefined)
          listed(await call(conversationMethods.session, { session: id() }));
        if (told === null)
          return;
        if (told.session === current.id)
          redescribe(told);
        else
          relist(told);
      },
      usage: async () => isHere() ? usageOf(claude) : act(id(), "usage", null, owned),
      surfaces: async () => isHere() ? surfacesHere() : act(id(), "surfaces", null, owned),
      async send(message) {
        if (message.text.trim() === "")
          throw new Error(`${name}: send needs text.`);
        if (message.as === Session && isHere())
          throw new Error(`${name}: session ${id()} cannot send as itself to itself.`);
        if (message.as === Session && current.id === "")
          throw new Error(`${name}: as: Session sends from the session the code runs in, and a cmod run script runs in none.`);
        if (isHere()) {
          await sendHere(message);
          return { state: "delivered" };
        }
        return await act(id(), "send", message, owned) ?? { state: "delivered" };
      },
      mail: async (options = {}) => call(conversationMethods.mail, { session: id(), ...options }),
      async end(request = {}) {
        await act(id(), "end", request.message === undefined ? null : { message: request.message }, owned);
      },
      async wait({ condition = ["ended"], heldMs = 0, timeoutMs } = {}) {
        const goal = condition.join(" or ");
        const fixed = (data) => sessionOf(() => data, undefined, false, false);
        const stop = new AbortController;
        const timers = [];
        let status = "unread";
        let reached;
        let matched;
        let held;
        const finish = (result) => {
          reached ??= result;
          stop.abort();
        };
        if (timeoutMs !== undefined)
          timers.push(claude.clock.after(timeoutMs, () => finish(new Error(`${name}: session ${id()} did not reach ${goal} within ${timeoutMs} ms, and its status is ${status}.`))));
        try {
          for await (const event of subscribeTo(id(), undefined, stop.signal)) {
            const read = event.kind === "snapshot" ? event.session : fixed(await call(conversationMethods.session, { session: id() }));
            if (stop.signal.aborted)
              break;
            status = read.isRunning ? read.process?.status ?? "starting" : "ended";
            if (!condition.includes(status)) {
              held?.cancel();
              held = undefined;
              if (status === "ended")
                finish(new Error(`${name}: session ${id()} ended before it reached ${goal}.`));
              continue;
            }
            matched = read;
            if (held !== undefined)
              continue;
            if (heldMs === 0)
              finish(read);
            else
              timers.push(held = claude.clock.after(heldMs, () => finish(matched ?? read)));
          }
        } finally {
          for (const timer of timers)
            timer.cancel();
        }
        if (reached instanceof Error)
          throw reached;
        if (reached === undefined)
          throw new Error(`${name}: waiting on session ${id()} ended with no answer.`);
        return reached;
      },
      open: () => act(id(), "open", null, owned),
      subscribe: (options = {}) => subscribeTo(id(), options.after),
      async release() {
        await act(id(), "release", null, owned);
      },
      async visit(at) {
        await act(id(), "visit", at ?? new Date().toISOString(), owned);
      }
    });
    if (isOwner)
      return session;
    return Object.assign(session, {
      delete: async () => {
        await act(id(), "delete", null);
      },
      compact: async (options = {}) => {
        const isTurning = await session.turn() !== undefined;
        await act(id(), "compact", options);
        return { runs: isTurning ? "afterTurn" : "now" };
      },
      reloadPlugins: () => act(id(), "reloadPlugins", null),
      reloadSkills: () => act(id(), "reloadSkills", null),
      restart: () => act(id(), "restart", null),
      callTool: async (toolCall) => await withFiles(await act(id(), "callTool", toolCall))
    });
  };
  const ownerOf = (session, data) => {
    const parent = session === current.id ? current : known.get(session);
    const isBackground = data.isBackground === true;
    return sessionOf(() => {
      return {
        id: ownedSession(data),
        title: data.title,
        project: parent?.project ?? "",
        ...data.agentType === undefined ? {} : { agentType: data.agentType },
        model: data.model ?? "",
        harness: claudeCodeHarness,
        ...isBackground ? { parent: session } : {},
        isHeadless: isBackground ? known.get(data.id)?.isHeadless ?? false : parent?.isHeadless ?? false,
        metadata: (isBackground ? known.get(data.id)?.metadata : undefined) ?? {},
        cwd: parent?.cwd ?? "",
        isRunning: data.closedAt === undefined && (isBackground || (parent?.isRunning ?? true)),
        startedAt: data.openedAt,
        lastAt: data.closedAt ?? data.openedAt,
        ...data.forkedFrom === undefined ? {} : { forkedFrom: data.forkedFrom }
      };
    }, isBackground ? undefined : { session, task: data.id }, true);
  };
  const processListeners = new Map;
  const processHearers = (method, payload) => [...processListeners.get(method) ?? []].filter(({ matcher, isEveryAgent }) => (payload["task"] === undefined || isEveryAgent) && (matcher === undefined || matches(payload, matcher)));
  const raise = async (method, payload, cancel) => {
    const heard = processHearers(method, payload);
    if (!method.startsWith("before")) {
      await Promise.all(heard.map(({ listener, options }) => invoke(method, options, cancel, (time) => listener(payload, time))));
      return;
    }
    const takes = takesOf(method);
    const askers = heard.map(({ listener, options }) => () => invoke(method, options, cancel, async (time) => takenAnswer(method, takes, await listener(payload, time)), takes));
    return foldAnswers(method, takes, ["refuse"], undefined, askers, (error) => report(`session:${method}`, `The ${method} listener failed`, error));
  };
  const takesOf = (method) => answerKeys[method.slice("before".length)] ?? [];
  const refusalFor = (method, payload, error) => processHearers(method, payload).map((entry) => refusalOf(entry.options, takesOf(method), error)).find((answer) => answer !== undefined);
  const commandRun = async (e) => {
    const source = (await claude.command.list()).find((command) => command.name === e.command)?.source;
    return { session: current.id, cwd: current.cwd, name: e.command, args: e.args, ...defined({ source }), from: senderOf(e.origin, false) };
  };
  const commandListeners = { beforeRun: new Set, onRun: new Set };
  for (const [method, held] of Object.entries(commandListeners))
    processListeners.set(method, held);
  routeOn?.("command.run", async (e, next) => {
    if (commandListeners.beforeRun.size === 0 && commandListeners.onRun.size === 0)
      return next(e);
    const run = await commandRun(e);
    const answer = commandListeners.beforeRun.size === 0 ? undefined : await raise("beforeRun", run, next.signal);
    if (typeof answer?.["refuse"] === "string")
      return { text: answer["refuse"] };
    if (typeof answer?.["result"] === "string")
      return { text: answer["result"], ...typeof answer["exitCode"] === "number" ? { exitCode: answer["exitCode"] } : {} };
    const args = typeof answer?.["args"] === "string" ? answer["args"] : e.args;
    const ran = await next(args === e.args ? e : { ...e, args });
    raise("onRun", { ...run, args }, next.signal);
    return typeof answer?.["note"] === "string" ? { ...ran, context: [...ran.context ?? [], modNote(name, answer["note"])] } : ran;
  }, async (e, error) => {
    const refusal = commandListeners.beforeRun.size === 0 ? undefined : refusalFor("beforeRun", await commandRun(e), error);
    return refusal === undefined ? undefined : { text: refusal.refuse };
  });
  const listenTo = (method, named) => {
    if (hookOn === undefined || routeOn === undefined)
      throw ownOnly(method);
    const isBefore = method.startsWith("before");
    if (named === "PermissionCheck" || named === "PermissionRequest") {
      const routes = permissionRoutes?.();
      if (routes === undefined)
        throw new Error(withoutPermissionCheck(name, method));
      return routes(method, { name, raise, refusalFor, hookOn, routeOn, current: () => current });
    }
    const event = processEvents[named];
    const hook = (isBefore ? event.before : undefined) ?? event.on;
    if (method === "beforeSessionStart")
      routeOn("session.compact", trackCompaction);
    if (method === "beforeModelChange")
      hookOn(event.on, () => {
        const notes = modelNotes.splice(0);
        return notes.length === 0 ? undefined : { additionalContext: notes };
      });
    const failed = (input, error) => {
      const refusal = refusalFor(method, processPayloadOf(named, input), error);
      return refusal === undefined ? undefined : hookAnswerOf(name, named, refusal);
    };
    return hookOn(hook, async (input, signal) => {
      const payload = processPayloadOf(named, input);
      if (named === "SessionStart" && payload["source"] === "compact") {
        if (!isBefore)
          return;
        const task = compacting?.agentId;
        const model = task === undefined ? await claude.session.model() : undefined;
        const answer = await raise(method, { ...payload, ...defined({ task, model, title: current.title || undefined }) }, signal);
        if (answer === undefined)
          return;
        return hookAnswerOf(name, named, task === undefined ? answer : defined({ note: answer["note"] }));
      }
      if (!isBefore) {
        raise(method, payload, signal);
        return;
      }
      if (named === "ModelChange")
        modelNotes.splice(0);
      const answer = await raise(method, payload, signal);
      if (answer === undefined)
        return;
      if (named === "ModelChange" && typeof answer["note"] === "string" && answer["refuse"] === undefined)
        modelNotes.push(modNote(name, answer["note"]));
      return hookAnswerOf(name, named, answer);
    }, isBefore ? failed : undefined);
  };
  const modelNotes = [];
  let compacting;
  const trackCompaction = async (e, next) => {
    compacting = e;
    try {
      return await next(e);
    } finally {
      if (compacting === e)
        compacting = undefined;
    }
  };
  const listen = (method, args, isEveryAgent = false) => {
    const heard = listenerOf(name, method, args);
    const entry = { ...heard, options: method === "beforePermissionRequest" ? { ...heard.options, onFailure: "refuse" } : heard.options, isEveryAgent };
    const held = processListeners.get(method) ?? new Set;
    if (!processListeners.has(method)) {
      listenTo(method, method.replace(/^(on|before)/, ""));
      processListeners.set(method, held);
    }
    held.add(entry);
    return { remove: () => void held.delete(entry) };
  };
  const processMethods = () => Object.fromEntries(Object.entries(processEvents).flatMap(([named, event]) => [`on${named}`, ..."before" in event ? [`before${named}`] : []]).map((method) => [method, (...args) => listen(method, args)]));
  const here = sessionOf(() => current);
  const everyAgent = Object.assign({ search: (text, matcher) => recordPart({ session: current.id }).search(text, matcher) }, eventMethods(() => ({ session: current.id, isEveryAgent: true }), true), { beforeSessionStart: (...args) => listen("beforeSessionStart", args, true) });
  const currentSession = Object.assign(here, processMethods(), {
    agents: everyAgent,
    async scrollTo(message, options) {
      const { deny } = await claude.ui.scroll({ to: { requestId: message.id }, ...options?.block === undefined ? {} : { block: options.block } });
      if (deny !== undefined)
        throw new Error(`${name}: Claude Code did not scroll to the message: ${deny}`);
    },
    caption: (toolCall, text) => claude.ui.notice(toolCall.callId, text),
    async invalidateOffers(options = {}) {
      await call(conversationMethods.invalidateOffers, { breakPromptCache: options.breakPromptCache === true });
    }
  });
  const failedBefore = (session, event, change, error) => {
    const asked = decidersOf(session, event).filter((entry) => isInScope(entry.scope, session, change, isUnderIn(parents.get(session))) && (entry.matcher === undefined || matches(payloadOf(change), entry.matcher)));
    return asked.map((entry) => refusalOf(entry.options, beforeAnswerKeys[event], error)).find((answer) => answer !== undefined);
  };
  const listed = (data) => {
    if (data.id !== current.id) {
      known.set(data.id, data);
      return sessionOf(() => known.get(data.id) ?? data, undefined, false, false);
    }
    current = { ...current, title: current.title || data.title, device: data.device, ...data.effort === undefined ? {} : { effort: data.effort }, ...data.release === undefined ? {} : { release: data.release }, ...data.process === undefined ? {} : { process: data.process } };
    return currentSession;
  };
  return {
    subscribed,
    sessions: {
      get current() {
        return currentSession;
      },
      list: async (options = {}) => (await call(conversationMethods.sessions, options)).map(listed),
      harnesses: () => call(conversationMethods.harnesses, {}),
      start: async (start) => listed(await call(conversationMethods.start, start.metadata === undefined ? start : { ...start, metadata: withMetadataEntry({}, name, start.metadata) }).catch((error) => Promise.reject(new Error(`${name}: ${messageOf(error)}`)))),
      get: async (id) => listed(await call(conversationMethods.session, { session: id })),
      search: (text, matcher, options = {}) => searched({ text, ...searchOptionsOf(options) }, matcher)
    },
    changed(session, change, cancel) {
      remember(session, change);
      let payload;
      for (const entry of listening.get(session) ?? []) {
        const { event, method, matcher, listener, options } = entry;
        const deliver = () => {
          payload ??= payloadFor(session, change);
          payload.then((heard) => invoke(method, options, cancel, (time) => listener(heard, time))).catch((error) => report(`session:${method}`, `The ${method} listener failed`, error));
        };
        const isHeard = isHeardBy(event, matcher, change) && inScope(entry, session, change);
        if (isHeard === true)
          deliver();
        else if (isHeard !== false)
          isHeard.then((isIn) => isIn && deliver());
      }
    },
    answerBefore(session, event, change, cancel, process) {
      if (process !== undefined && session === current.id)
        current = { ...current, process };
      return combined(session, event, change, cancel);
    },
    failedBefore,
    raise,
    listen,
    turn: (data) => turnOf({ session: current.id }, data),
    follow(next) {
      const moved = next.id !== current.id && current.id !== "";
      const previous = current.id;
      current = withMetadata(colored({ device: current.device, ...moved || current.release === undefined ? {} : { release: current.release }, ...next, title: next.title || (next.id === current.id ? current.title : ""), isRunning: true, lastAt: new Date().toISOString() }));
      if (!moved)
        return;
      for (const into of [listening, deciding]) {
        const kept = into.get(previous);
        if (kept === undefined)
          continue;
        into.delete(previous);
        for (const entry of kept)
          if (entry.scope.session === previous)
            entry.scope = { ...entry.scope, session: current.id };
        into.set(current.id, new Set([...into.get(current.id) ?? [], ...kept]));
      }
      parents.delete(previous);
      subscribe(previous);
      subscribe(current.id);
    },
    recolor(next) {
      told = next;
      current = colored(current);
    },
    redescribe
  };
}
var recordOf = (value) => typeof value === "object" && value !== null && !Array.isArray(value) ? value : {};
var defined = (fields) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
var placementOf = (input) => defined({ session: input["session_id"], task: input["agent_id"], agentType: input["agent_type"], cwd: input["cwd"], permissionMode: input["permission_mode"] });
var mcpServerOf = (server) => server === undefined ? undefined : { name: String(recordOf(server)["name"]), source: String(recordOf(server)["source"]) };
var modelChangeOf = (input) => ({
  model: input["to_model"],
  previous: input["from_model"],
  requested: input["requested_model"] ?? undefined,
  source: input["source"],
  contextTokenCount: input["context_tokens"],
  isCacheWarm: input["prompt_cache_warm"],
  cacheTtl: input["cache_ttl"],
  cacheWriteUsd: input["estimated_cache_write_usd"],
  pricing: input["pricing"]
});
var answerKeys = {
  Run: ["args", "note", "result", "exitCode", "refuse"],
  ProjectSetup: ["note"],
  SessionStart: ["note", "title", "reloadSkills", "firstPrompt"],
  ModelChange: ["ask", "refuse", "note"],
  WorktreeCreate: ["result"],
  Elicitation: ["refuse"],
  ElicitationResponse: ["refuse"],
  PermissionCheck: ["allow", "ask", "refuse", "note"],
  PermissionRequest: ["allow", "input", "updates", "refuse", "interrupt"],
  PermissionDenial: ["retry"],
  ToolBatch: ["note"],
  TodoCreate: ["refuse"],
  TodoComplete: ["refuse"],
  ReplyDisplay: ["text"]
};
var todoOf = (input) => ({ id: input["task_id"], subject: input["task_subject"], description: input["task_description"], teammate: input["teammate_name"] });
var processFields = {
  ProjectSetup: (input) => ({ trigger: input["trigger"] }),
  SessionStart: (input) => ({
    source: input["source"],
    model: input["model"],
    title: input["session_title"] || undefined,
    idleSeconds: input["seconds_since_last_response"],
    contextTokenCount: input["context_tokens"],
    isCacheWarm: input["prompt_cache_likely_expired"] === undefined ? undefined : input["prompt_cache_likely_expired"] !== true,
    cacheWriteUsd: input["estimated_cache_write_usd"]
  }),
  SessionEnd: (input) => ({ reason: input["reason"] === "prompt_input_exit" ? "exit" : input["reason"] }),
  ModelChange: modelChangeOf,
  CwdChange: (input) => ({ cwd: input["new_cwd"] ?? input["cwd"], previous: input["old_cwd"] }),
  DirectoryAdd: (input) => ({ directory: input["directory"], source: input["source"] === "slash_command" ? "command" : "sdk" }),
  WorktreeCreate: (input) => ({ name: input["name"] }),
  WorktreeRemove: (input) => ({ path: input["worktree_path"] }),
  Notification: (input) => ({ text: input["message"], title: input["title"], type: input["notification_type"] }),
  Elicitation: (input) => ({ id: input["elicitation_id"], server: input["mcp_server_name"], text: input["message"], mode: input["mode"], url: input["url"], schema: input["requested_schema"] }),
  ElicitationResponse: (input) => ({ id: input["elicitation_id"], server: input["mcp_server_name"], mode: input["mode"], action: input["action"], content: input["content"] }),
  PermissionRequest: (input) => ({ name: input["tool_name"], input: recordOf(input["tool_input"]), suggestions: input["permission_suggestions"] ?? [], mcpServer: mcpServerOf(input["mcp_server"]) }),
  PermissionDenial: (input) => ({ name: input["tool_name"], input: recordOf(input["tool_input"]), callId: input["tool_use_id"], reason: input["reason"], mcpServer: mcpServerOf(input["mcp_server"]) }),
  ToolBatch: (input) => ({
    calls: (Array.isArray(input["tool_calls"]) ? input["tool_calls"] : []).map((call) => {
      const fields = recordOf(call);
      return defined({ callId: fields["tool_use_id"], name: fields["tool_name"], input: recordOf(fields["tool_input"]), output: fields["tool_response"] });
    })
  }),
  TodoCreate: todoOf,
  TodoComplete: todoOf,
  ReplyDisplay: (input) => ({ replyId: input["message_id"], index: input["index"], isLast: input["final"], text: input["delta"] })
};
function processPayloadOf(named, input) {
  const fields = recordOf(input);
  return { ...placementOf(fields), ...defined(processFields[named](fields)) };
}
function hookAnswerOf(name, named, answer) {
  const refuse = typeof answer["refuse"] === "string" ? answer["refuse"] : undefined;
  const note = typeof answer["note"] === "string" ? [modNote(name, answer["note"])] : undefined;
  if (named === "SessionStart")
    return defined({ additionalContext: note, sessionTitle: answer["title"], reloadSkills: answer["reloadSkills"] === true ? true : undefined, initialUserMessage: answer["firstPrompt"] });
  if (named === "ModelChange") {
    if (refuse !== undefined)
      return { permissionDecision: "deny", permissionDecisionReason: refuse };
    return typeof answer["ask"] === "string" ? { permissionDecision: "ask", permissionDecisionReason: answer["ask"] } : undefined;
  }
  if (named === "ProjectSetup")
    return defined({ additionalContext: note });
  if (named === "WorktreeCreate")
    return defined({ worktreePath: answer["result"] });
  if (named === "PermissionDenial")
    return answer["retry"] === true ? { retry: true } : undefined;
  if (named === "ToolBatch")
    return defined({ additionalContext: note });
  if (named === "ReplyDisplay")
    return defined({ displayContent: answer["text"] });
  return refuse === undefined ? undefined : { block: refuse };
}
function searchOptionsOf({ running, since, everyProject, metadata, before }) {
  return {
    ...running === undefined ? {} : { running },
    ...since === undefined ? {} : { since },
    ...everyProject === undefined ? {} : { everyProject },
    ...metadata === undefined ? {} : { metadata },
    ...before === undefined ? {} : { before: { session: before.session, id: before.id } }
  };
}

// node_modules/@cmodjs/core/runtime/router.js
var unaborted = new AbortController().signal;
function createRouter() {
  const routes = new Map;
  return {
    add(event, hook, failed) {
      const route = { hook, ...failed === undefined ? {} : { failed } };
      routes.set(event, [...routes.get(event) ?? [], route]);
      return {
        remove() {
          const chain = (routes.get(event) ?? []).filter((each) => each !== route);
          if (chain.length === 0)
            routes.delete(event);
          else
            routes.set(event, chain);
        }
      };
    },
    dispatch(event, e, next, signal = unaborted) {
      const chain = routes.get(event);
      const call = async (index, current) => {
        const route = chain?.[index];
        if (route === undefined)
          return next(current);
        return route.hook(current, Object.assign((passed) => call(index + 1, passed), { signal }));
      };
      return call(0, e);
    },
    dispatchFailure(event, e, error, next, called) {
      const chain = routes.get(event);
      const fail = async (index, current) => {
        const route = chain?.[index];
        if (route === undefined)
          return next(current);
        const answer = await route.failed?.(current, error, Object.assign((passed) => fail(index + 1, passed), { signal: unaborted, called }));
        return answer === undefined ? fail(index + 1, current) : answer;
      };
      return fail(0, e);
    }
  };
}

// node_modules/@cmodjs/core/runtime/interfaces.js
var sessionsInterface = "cmod/Sessions";
var styleInterface = "cmod/Style";
var programsInterface = "cmod/Programs";
var filesInterface = "cmod/Files";
var boardInterface = "cmod/Board";
var interfaceMethods = { providers: "cmod:providers", provider: "cmod:provider", provided: "cmod:provided", listen: "cmod:listenProvided", unlisten: "cmod:unlistenProvided", tell: "cmod:tellProvided", ask: "cmod:askProvided", heard: "cmod:heard" };
var providerHoldMs = hookMs / 4;
function checkInterfaceName(name) {
  if (!interfaceName.test(name))
    throw new Error(`${name} is no interface name, such as demo/Platform.`);
}
function methodName(name, method) {
  return `${name}.${method}`;
}
var cancellableMark = Symbol("cancellable");
function providerClient(name, identity, call, listen) {
  return new Proxy(identity, {
    get: (known, key) => {
      if (typeof key !== "string" || key === "then")
        return;
      if (key === "mod" || key === "program" || key === "session" || key === "device")
        return known[key];
      const event = /^(on|before)([A-Z]\w*)$/.exec(key);
      if (event === null)
        return (...args) => call(key, args);
      return (...args) => {
        const { matcher, listener, options } = listenerOf(name, key, args);
        return listen(event[1], event[2] ?? "", matcher, listener, options);
      };
    }
  });
}
var acceptMs = callDeadline.ms;
var mailTtlMs = longestMs;
var sweepMs = mailTtlMs / 10;
function createProviders({ name, call, changed, after, report }) {
  const provided = new Map;
  const heard = new Map;
  let nextListener = 0;
  const toCmod = (method, input) => whileCmodInstalls(() => call(cmodPluginName, method, input), after, callDeadline.ms);
  const run = async ({ interface: named, method, args }) => {
    const runs = provided.get(named)?.[method];
    if (runs === undefined)
      throw new Error(`${name} provides no ${named}.${method}.`);
    return await runs(...args) ?? null;
  };
  const replyingTo = new Map;
  const replying = async (replyTo, run) => {
    const cancel = new AbortController;
    replyingTo.set(replyTo, cancel);
    await new Promise((resolve) => after(0, resolve));
    const reply = await run(cancel.signal).then((value) => ({ replyTo, value }), (error) => ({ replyTo, error: messageOf(error) }));
    replyingTo.delete(replyTo);
    if (!cancel.signal.aborted)
      await toCmod(conversationMethods.reply, reply).catch(report);
  };
  const answer = (method, asked, caller, signal) => {
    if (method === interfaceMethods.heard && caller === cmodPluginName) {
      const run = async (within) => await heard.get(asked.id)?.(asked.payload, within) ?? null;
      if (asked.replyTo === undefined)
        return run(signal);
      replying(asked.replyTo, run);
      return Promise.resolve({ isReplying: true });
    }
    return method === interfaceMethods.provided && asked.program === undefined ? run(asked) : undefined;
  };
  const listening = new Map;
  const client = (named, identity) => providerClient(named, identity, (method, args) => {
    const asked = { interface: named, method, args, ...identity };
    return beforeDeadline({ after }, callDeadline, methodName(named, method), async () => {
      await Promise.all(listening.get(named) ?? []);
      return identity.mod === name && identity.program === undefined ? run(asked) : call(identity.program === undefined ? identity.mod : cmodPluginName, interfaceMethods.provided, asked);
    });
  }, (kind, event, matcher, listener, options) => {
    const id = `${named}#${nextListener += 1}`;
    heard.set(id, listener);
    const ready = toCmod(interfaceMethods.listen, { id, interface: named, kind, event, ...identity, ...matcher === undefined ? {} : { matcher: sentMatcher(matcher) }, ...options }).then(() => {
      return;
    }, (error) => {
      heard.delete(id);
      report(error);
    });
    const pending = listening.get(named) ?? new Set;
    pending.add(ready);
    listening.set(named, pending);
    ready.then(() => pending.delete(ready));
    return {
      ready,
      remove() {
        if (heard.delete(id))
          toCmod(interfaceMethods.unlisten, { id }).catch(report);
      }
    };
  });
  return {
    provided: () => [...provided.keys()],
    cancel: (replyTo) => replyingTo.get(replyTo)?.abort(new Error(`${name}: the cmod plugin cancelled this listener.`)),
    provide(named, methods) {
      checkInterfaceName(named);
      provided.set(named, methods);
      const ready = Promise.resolve(changed());
      const send = (method, event, payload) => toCmod(method, { interface: named, event, payload });
      return {
        remove() {
          if (provided.get(named) === methods && provided.delete(named))
            changed();
        },
        tell: (event, payload) => void send(interfaceMethods.tell, event, payload).catch(report),
        ask: (event, payload) => send(interfaceMethods.ask, event, payload),
        ready
      };
    },
    async providers(named) {
      const listed = await toCmod(interfaceMethods.providers, { name: named });
      return [...listed.mods.map((mod) => client(named, { mod, device: listed.device })), ...listed.programs.map((identity) => client(named, identity))];
    },
    serveProvider: (named, at) => client(named, at ?? { mod: cmodPluginName, program: cmodPluginName }),
    answer
  };
}

// node_modules/@cmodjs/core/runtime/state.js
var lifetimes = ["memory", "session", "project", "global"];
var keptProjects = 20;
var listeners = new WeakMap;
var writebackMs = 5000;
var unread = Symbol("unread");
function sessionKeyOf(name, key, session) {
  return `${name}.${key}.sessions.${session}`;
}
var reading;
function readsOf(run) {
  const outer = reading;
  const reads = new Set;
  reading = reads;
  try {
    return [run(), reads];
  } finally {
    reading = outer;
    for (const read of reads)
      outer?.add(read);
  }
}
function createState({ name, initial, session, root, claude, report, changed: redraw, forkParent }) {
  const changed = (key) => {
    redraw(key);
    for (const listener of listeners.get(state) ?? [])
      listener();
  };
  const declared = declaredGroups(name, initial);
  const current = copied(declared);
  let projectRoot = root;
  let sessionId = session;
  let turn = Promise.resolve();
  const inTurn = (task) => {
    const run = turn.then(task);
    turn = Promise.allSettled([run]);
    return run;
  };
  const ownersKey = (lifetime, key) => lifetime === "project" ? `${name}.${key}.projects.` : sessionKeyOf(name, key, "");
  const storeKey = (lifetime, key, owner) => lifetime === "global" ? `${name}.${key}` : `${ownersKey(lifetime, key)}${owner}`;
  const read = (lifetime, key, owner) => claude.store.get(storeKey(lifetime, key, owner));
  const write = async (lifetime, key, value, owner, seen) => {
    const stored = storeKey(lifetime, key, owner);
    const before = await claude.store.get(stored);
    if (seen.value !== unread && JSON.stringify(before) !== JSON.stringify(seen.value))
      return;
    seen.value = before;
    if (lifetime !== "project") {
      if (JSON.stringify(before) === JSON.stringify(value))
        return;
      return claude.store.set(stored, value);
    }
    await claude.store.delete(storeKey(lifetime, key, owner));
    await claude.store.set(storeKey(lifetime, key, owner), value);
    const owners = (await claude.store.keys()).filter((stored) => stored.startsWith(ownersKey(lifetime, key)));
    for (const oldest of owners.slice(0, -keptProjects))
      await claude.store.delete(oldest);
  };
  const unwritten = new Map;
  let isWritebackDue = false;
  let isEnding = false;
  const writeBack = () => {
    isWritebackDue = false;
    for (const { lifetime, key, value, owner, seen } of unwritten.values())
      keep(lifetime, key, value, owner, seen);
  };
  const keep = (lifetime, key, value, owner, seenBefore) => {
    const stored = storeKey(lifetime, key, owner);
    const seen = { value: seenBefore };
    return inTurn(() => write(lifetime, key, value, owner, seen)).then(() => void unwritten.delete(stored), (error) => {
      const failed = (cause) => {
        unwritten.delete(stored);
        report({ id: `state:${lifetime}.${key}`, message: `Could not keep state.${lifetime}.${key}`, error: cause });
      };
      if (!messageOf(error).includes(heldLock))
        return failed(error);
      if (isEnding)
        return failed(new Error(`Another Claude Code held the store's lock until this session ended: ${messageOf(error)}`));
      unwritten.set(stored, { lifetime, key, value, owner, seen: unwritten.get(stored)?.seen ?? seen.value });
      if (isWritebackDue)
        return;
      isWritebackDue = true;
      claude.clock.after(writebackMs, writeBack);
    });
  };
  const transcriptsKey = `${name}.$transcripts.`;
  const forgetEndedSessions = async (current) => {
    const stored = await claude.store.keys();
    const ended = async (recorded) => {
      const transcript = await claude.store.get(recorded);
      return typeof transcript !== "string" || !await claude.fs.exists(transcript);
    };
    const owners = stored.filter((key) => key.startsWith(transcriptsKey) && key !== `${transcriptsKey}${current}`);
    await Promise.all(owners.map(async (recorded) => {
      if (!await ended(recorded))
        return;
      const owner = recorded.slice(transcriptsKey.length);
      await Promise.all(stored.filter((key) => key.startsWith(`${name}.`) && key.endsWith(`.sessions.${owner}`)).map((value) => claude.store.delete(value)));
      await claude.store.delete(recorded);
    }));
  };
  const loadGroups = async (only, next) => {
    const loaded = [];
    for (const lifetime of only) {
      for (const key of Object.keys(declared[lifetime]))
        loaded.push([lifetime, key, lifetime === "memory" ? undefined : await read(lifetime, key, lifetime === "project" ? next.root : next.session)]);
    }
    projectRoot = next.root;
    sessionId = next.session;
    for (const [lifetime, key, saved] of loaded)
      current[lifetime][key] = saved === undefined ? declared[lifetime][key] : frozen(name, `${lifetime}.${key}`, saved);
    changed();
  };
  const copySession = async (from, to) => {
    for (const key of Object.keys(declared.session)) {
      const saved = await read("session", key, from);
      if (saved !== undefined)
        await write("session", key, saved, to, { value: unread });
    }
  };
  const hasSaved = async (owner) => (await claude.store.keys()).some((key) => key.startsWith(`${name}.`) && key.endsWith(`.sessions.${owner}`));
  const group = (lifetime) => new Proxy(current[lifetime], {
    get(target, key) {
      if (typeof key === "string")
        reading?.add(`${lifetime}.${key}`);
      return Reflect.get(target, key);
    },
    set(target, key, value) {
      if (typeof key !== "string")
        throw new Error(`${name}: mod.state.${lifetime} keys are text, not ${String(key)}.`);
      if (!Object.hasOwn(declared[lifetime], key))
        throw new Error(`${name}: mod.state.${lifetime}.${key} is not declared. Add it to state.${lifetime} in defineMod with its starting value.`);
      if (Object.is(target[key], value))
        return true;
      target[key] = frozen(name, `${lifetime}.${key}`, value);
      if (lifetime !== "memory") {
        const owner = lifetime === "project" ? projectRoot : sessionId;
        keep(lifetime, key, value, owner, unread);
      }
      changed(`${lifetime}.${key}`);
      return true;
    }
  });
  const state = Object.freeze(Object.fromEntries(Object.keys(initial).map((lifetime) => [lifetime, group(lifetime)])));
  return {
    state,
    get root() {
      return projectRoot;
    },
    changed,
    load: () => inTurn(async () => {
      if (Object.keys(declared.session).length > 0 && !await hasSaved(sessionId)) {
        const parent = await forkParent();
        if (parent !== undefined)
          await copySession(parent, sessionId);
      }
      return loadGroups(lifetimes, { root: projectRoot, session: sessionId });
    }),
    moveTo: (nextRoot) => inTurn(async () => nextRoot === projectRoot ? undefined : loadGroups(["project"], { root: nextRoot, session: sessionId })),
    switchSession: (nextSession, source, transcript) => inTurn(async () => {
      if (Object.keys(declared.session).length > 0) {
        await claude.store.set(`${transcriptsKey}${nextSession}`, transcript);
        forgetEndedSessions(nextSession).catch((error) => report({ id: "state:sessions", message: "Could not forget the session values of ended sessions", error }));
      }
      if (nextSession === sessionId)
        return;
      if (source === "fork")
        await copySession(sessionId, nextSession);
      return loadGroups(["memory", "session"], { root: projectRoot, session: nextSession });
    }),
    async end() {
      isEnding = true;
      await Promise.all([...unwritten.values()].map(({ lifetime, key, value, owner, seen }) => keep(lifetime, key, value, owner, seen)));
      isEnding = false;
    }
  };
}
function declaredGroups(name, initial) {
  const groups = { memory: {}, session: {}, project: {}, global: {} };
  for (const [lifetime, values] of Object.entries(initial)) {
    if (!isLifetime(lifetime))
      throw new Error(`${name}: state.${lifetime} is not a lifetime. Put each value in state.memory, state.session, state.project, or state.global.`);
    if (!isPlainObject(values))
      throw new Error(`${name}: state.${lifetime} is not an object of values. Write state: { ${lifetime}: { key: value } }.`);
    for (const [key, value] of Object.entries(values))
      groups[lifetime][key] = frozen(name, `${lifetime}.${key}`, value);
  }
  return groups;
}
function copied(groups) {
  return { memory: { ...groups.memory }, session: { ...groups.session }, project: { ...groups.project }, global: { ...groups.global } };
}
function isLifetime(group) {
  return lifetimes.includes(group);
}
function frozen(name, path, value) {
  const isArray = Array.isArray(value);
  if (!isArray && !isPlainObject(value))
    return value;
  const copy = isArray ? value.map((item) => frozen(name, path, item)) : Object.fromEntries(Object.entries(value).map(([field, item]) => [field, frozen(name, path, item)]));
  const example = isArray ? `mod.state.${path} = [...mod.state.${path}, item]` : `mod.state.${path} = { ...mod.state.${path}, field: value }`;
  const refuse = () => {
    throw new Error(`${name}: mod.state.${path} cannot change in place. Assign it a new value, such as ${example}, so the mod redraws and keeps it.`);
  };
  return new Proxy(Object.freeze(copy), { set: refuse, defineProperty: refuse, deleteProperty: refuse });
}
function isPlainObject(value) {
  if (typeof value !== "object" || value === null)
    return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

// node_modules/@cmodjs/core/runtime/conversations.js
var relayKinds = new Set(["act", "goal", "taskEnd"]);
var forkKeys = new Set(["fork", "isBackground", "at", "source"]);

// node_modules/@cmodjs/core/runtime/announce.js
var announcementMs = 1e4;
async function announcementOf(claude, plugin, added, openSettings) {
  const manifest = jsonOf(await claude.fs.read(`${plugin.root}/.claude-plugin/plugin.json`).catch(ifMissing(undefined)));
  const { program, hotkeys } = plugin.steps;
  const rules = (await claude.fs.list(`${plugin.root}/rules`).catch(ifMissing([]))).filter((entry) => entry.kind === "file" && entry.name.endsWith(".md")).map((entry) => entry.name.slice(0, -".md".length)).toSorted();
  const lines = [
    isObject(manifest) && typeof manifest["description"] === "string" ? manifest["description"] : undefined,
    added.length > 0 ? `Adds ${listed(added)}.` : undefined,
    rules.length > 0 ? `Adds ${rules.length} ${rules.length === 1 ? "rule" : "rules"}: ${listed(rules)}.` : undefined,
    program === undefined ? undefined : `Installed the ${program} program.`,
    ...Object.values(hotkeys ?? {}).flatMap(({ title, default: combo }) => combo === undefined ? [] : [`Binds ${combo} to ${title}.`])
  ].filter((line) => line !== undefined);
  return { message: "Installed", ...lines.length === 0 ? {} : { description: lines.join(`
`) }, action: { label: "Settings", onClick: () => openSettings() } };
}
function jsonOf(text) {
  try {
    return text === undefined ? undefined : JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError)
      return;
    throw error;
  }
}

// node_modules/@cmodjs/core/runtime/bound.js
var current;
var chains;
function bind(imports) {
  current = imports;
  chains?.enter(imports);
}
function bound() {
  const imports = chains?.get() ?? current;
  if (imports === undefined)
    throw new Error("A mod's imports work once its setup runs. Call them from setup or from a hook, never at the top of a module.");
  return imports;
}

// node_modules/@cmodjs/core/runtime/engine.js
var engines = new WeakMap;
function keepEngine(mod, engine) {
  engines.set(mod, engine);
}
function engineOf(mod) {
  const engine = engines.get(mod);
  if (engine === undefined)
    throw new Error("This mod has not started, so it reaches no Claude Code calls yet.");
  return engine;
}

// node_modules/@cmodjs/core/runtime/programs.js
function lastLineOf(text) {
  const trimmed = text.trim();
  return trimmed === "" ? undefined : trimmed.slice(trimmed.lastIndexOf(`
`) + 1).trim();
}
function cmodError(stderr, command) {
  const line = lastLineOf(stderr) ?? "";
  const prefix = `cmod ${command}: `;
  return line.startsWith(prefix) ? line.slice(prefix.length) : line;
}
async function readLines(stream, onLine) {
  let pending = "";
  let lastError = "";
  let piece = await stream.next();
  while (piece.done !== true) {
    if (piece.value.stream === "stderr") {
      lastError = lastLineOf(piece.value.text) ?? lastError;
    } else {
      const lines = `${pending}${piece.value.text}`.split(`
`);
      pending = lines.pop() ?? "";
      for (const text of lines)
        onLine(text);
    }
    piece = await stream.next();
  }
  if (pending !== "")
    onLine(pending);
  return { code: piece.value.code, signal: piece.value.signal, lastError };
}
var stopSignals = ["SIGTERM", "SIGHUP", "SIGINT"];
function stoppedBy(signal) {
  return `was stopped by ${signal}.`;
}
function isStoppedFromOutside(error) {
  const message = messageOf(error);
  return stopSignals.some((signal) => message.endsWith(stoppedBy(signal)));
}
function spawnCmod(claude, args, session, env = {}) {
  return claude.process.spawn({ argv: ["cmod", ...args], env: { ...env, CLAUDE_CODE_SESSION_ID: session } });
}
async function isHeld(claude, lock, staleMs) {
  const now = await claude.clock.now();
  const holders = await claude.fs.list(lock).catch(ifMissing([]));
  const touched = await Promise.all(holders.map(async ({ name }) => (await claude.fs.stat(`${lock}/${name}`).catch(ifMissing(undefined)))?.mtimeMs ?? 0));
  return touched.some((at) => now - at < staleMs);
}
async function cmodStore(claude) {
  return storeFolder({ HOME: await claude.env.home(), XDG_DATA_HOME: await claude.env.dataHome() });
}
async function newestCmodVersion(claude) {
  const store = await cmodStore(claude);
  return readCmodVersion({
    list: async (folder) => (await claude.fs.list(folder).catch(ifMissing([]))).map((entry) => entry.name),
    exists: async (path) => await claude.fs.stat(path).catch(ifMissing(undefined)) !== undefined
  }, store);
}
async function runCmod(claude, args, session) {
  const lines = [];
  const { code, signal, lastError } = await readLines(spawnCmod(claude, args, session), (line) => void lines.push(line));
  const command = `cmod ${args.slice(0, 2).join(" ")}`;
  if (signal !== null)
    throw new Error(`${command} ${stoppedBy(signal)}`);
  if (code !== 0)
    throw new Error(cmodError(lastError, args[0]) || `${command} ${formatExit(code, "")}.`);
  return lines.join(`
`);
}
function spawnedAfter(ready, spawn) {
  let resolve = () => {
    return;
  };
  let reject = () => {
    return;
  };
  const result = new Promise((resolved, rejected) => {
    resolve = resolved;
    reject = rejected;
  });
  result.catch(() => {
    return;
  });
  const stream = async function* () {
    try {
      await ready;
      const ended = yield* spawn();
      resolve(ended);
      return ended;
    } finally {
      reject(new Error("cmod: the stream closed before the program ended."));
    }
  }();
  return Object.assign(stream, { result });
}
function locatingPrograms(claude) {
  let folder;
  let names = new Set;
  let downloading;
  const located = (argv) => {
    const [name, ...rest] = argv;
    return folder !== undefined && name !== undefined && (name === "cmod" || names.has(name)) ? [`${folder}/${name}`, ...rest] : argv;
  };
  const waiting = (argv) => argv[0] === "cmod" ? downloading : undefined;
  return {
    claude: {
      ...claude,
      process: {
        run: (argv, init) => {
          const ready = waiting(argv);
          return ready === undefined ? claude.process.run(located(argv), init) : ready.then(() => claude.process.run(located(argv), init));
        },
        spawn: (request) => {
          const ready = waiting(request.argv);
          const spawn = () => claude.process.spawn({ ...request, argv: located(request.argv) });
          return ready === undefined ? spawn() : spawnedAfter(ready, spawn);
        },
        hookEnv: () => claude.process.hookEnv()
      }
    },
    waitFor(download) {
      const current = download.then(() => {
        if (downloading === current)
          downloading = undefined;
      });
      current.catch(() => {
        return;
      });
      downloading = current;
    },
    async refresh() {
      const programs = `${await cmodStore(claude)}/programs`;
      names = new Set((await claude.fs.list(programs).catch(ifMissing([]))).map((entry) => entry.name));
      folder = programs;
    }
  };
}

// node_modules/@cmodjs/core/runtime/listing.js
var watchedKinds = ["agents"];
var globOf = { agents: "**/*.md", skills: "*/SKILL.md" };
var nameOf = (kind, { path, name }) => {
  if (name !== undefined)
    return name;
  const parts = path.split("/");
  return kind === "agents" ? (parts.at(-1) ?? "").replace(/\.md$/, "") : parts.at(-2) ?? "";
};
function createListing({ claude, files, places, watches, run, report }) {
  const listeners = { tools: new Set, agents: new Set, skills: new Set };
  const watching = {};
  const watchQueue = {};
  const pending = new Set;
  const developedRoots = async () => {
    const listed = await claude.fs.read(developmentPath(await cmodStore(claude), await claude.session.id())).catch(ifMissing(undefined));
    const { pluginDirs } = listed === undefined ? {} : JSON.parse(listed);
    const folders = Array.isArray(pluginDirs) ? pluginDirs.filter((folder) => typeof folder === "string") : [];
    return Promise.all(folders.map(async (folder) => [JSON.parse(await claude.fs.read(`${folder}/.claude-plugin/plugin.json`)).name, folder]));
  };
  const pluginRoots = async () => {
    const roots = new Map([[claude.plugin.name, claude.plugin.root], ...await developedRoots()]);
    if (places.configRoot === undefined)
      return roots;
    const text = await claude.fs.read(`${places.configRoot}/plugins/installed_plugins.json`).catch(ifMissing(""));
    const installed = text === "" ? {} : JSON.parse(text);
    for (const [id, copies] of Object.entries(installed.plugins ?? {})) {
      const name = id.replace(/@[^@]*$/, "");
      const copy = copies[0];
      if (!roots.has(name) && copy !== undefined)
        roots.set(name, copy.installPath);
    }
    return roots;
  };
  const foldersOf = async (kind) => [
    ...places.configRoot === undefined ? [] : [{ source: "userSettings", folder: `${places.configRoot}/${kind}` }],
    { source: "projectSettings", folder: `${places.projectRoot()}/.claude/${kind}` },
    ...[...await pluginRoots()].map(([plugin, root]) => ({ source: "plugin", plugin, folder: `${root}/${kind}` }))
  ];
  const defined = async (kind) => {
    const folders = await foldersOf(kind);
    const found = await files.find(folders.map(({ folder }) => `${folder}/${globOf[kind]}`));
    return (source, plugin, name) => {
      const scope = folders.find((each) => each.source === source && each.plugin === plugin);
      return scope === undefined ? undefined : found.find((match) => match.path.startsWith(`${scope.folder}/`) && nameOf(kind, match) === name);
    };
  };
  const usage = async () => (await claude.session.usage({ breakdown: "summary" })).context.breakdown;
  const notify = (kind) => {
    if (pending.has(kind))
      return;
    pending.add(kind);
    claude.clock.after(0, () => {
      pending.delete(kind);
      for (const listener of listeners[kind]) {
        Promise.resolve().then(() => run(listener)).catch((error) => report({ id: `${kind}:onChange`, message: `The ${kind}.onChange listener failed`, error }));
      }
    });
  };
  const watchFolders = (kind) => {
    watchQueue[kind] = (watchQueue[kind] ?? Promise.resolve()).then(async () => {
      watching[kind]?.remove();
      watching[kind] = undefined;
      if (listeners[kind].size === 0)
        return;
      const folders = await foldersOf(kind);
      if (listeners[kind].size > 0)
        watching[kind] = watches.add(folders.map(({ folder }) => `${folder}/${globOf[kind]}`), () => notify(kind));
    }).catch((error) => report({ id: `${kind}:onChange`, message: `Could not watch the ${kind} files`, error }));
  };
  const subscribe = (kind, listener) => {
    listeners[kind].add(listener);
    if (kind === "agents" && listeners[kind].size === 1)
      watchFolders(kind);
    return {
      remove() {
        listeners[kind].delete(listener);
        if (kind === "agents" && listeners[kind].size === 0)
          watchFolders(kind);
      }
    };
  };
  return {
    tools: {
      list: async () => (await claude.tool.list()).map(({ name, description, inputSchema }) => ({ name, description, ...inputSchema === undefined ? {} : { inputSchema } })),
      onChange: (listener) => subscribe("tools", listener)
    },
    agents: {
      async list() {
        const [breakdown, find] = await Promise.all([usage(), defined("agents")]);
        return (breakdown?.agents ?? []).map(({ agentType, source }) => {
          const colon = source === "plugin" ? agentType.indexOf(":") : -1;
          const match = find(source, colon === -1 ? undefined : agentType.slice(0, colon), colon === -1 ? agentType : agentType.slice(colon + 1));
          return {
            name: agentType,
            description: match?.description ?? "",
            ...match === undefined ? {} : { path: match.path },
            metadata: match?.metadata ?? {},
            ...match?.error === undefined ? {} : { error: match.error }
          };
        });
      },
      onChange: (listener) => subscribe("agents", listener)
    },
    skills: {
      async list() {
        const [breakdown, find] = await Promise.all([usage(), defined("skills")]);
        return (breakdown?.skills?.skillFrontmatter ?? []).flatMap(({ name, source, pluginName }) => {
          const match = find(source, pluginName, pluginName !== undefined && name.startsWith(`${pluginName}:`) ? name.slice(pluginName.length + 1) : name);
          if (match === undefined)
            return [];
          return [{ name, description: match.description ?? "", path: match.path, metadata: match.metadata, ...match.error === undefined ? {} : { error: match.error } }];
        });
      },
      onChange: (listener) => subscribe("skills", listener)
    },
    changed() {
      for (const kind of watchedKinds)
        if (listeners[kind].size > 0)
          watchFolders(kind);
      for (const kind of Object.keys(listeners))
        if (listeners[kind].size > 0)
          notify(kind);
    }
  };
}

// node_modules/@cmodjs/core/runtime/board.js
function createModBoard({ served, session, isPersonActing }) {
  const writer = async () => isPersonActing() ? null : await session();
  const proof = ({ epoch, token }) => ({ epoch, token });
  return {
    upload: async ({ data, name, type }) => served().upload(await session(), { data: base64Of(data), name, ...type === undefined ? {} : { type } }),
    download: async (id) => {
      const { data, ...file } = await served().download(await session(), id);
      return { ...file, data: bytesOf2(data) };
    },
    post: async (channel, input) => served().post(await writer(), channel, input),
    reply: async (id, input) => served().reply(await writer(), id, input),
    edit: async (id, text, options) => served().edit(await writer(), id, text, options),
    label: async (id, change) => served().label(await writer(), id, change),
    react: async (id, emoji, options) => served().react(await writer(), id, emoji, options),
    schedule: async (target, input) => served().schedule(await session(), target, input),
    schedules: async (query) => served().schedules(await session(), query),
    cancelSchedule: async (id) => served().cancelSchedule(await session(), id),
    pauseSchedule: async (id) => served().pauseSchedule(await session(), id),
    resumeSchedule: async (id) => served().resumeSchedule(await session(), id),
    thread: async (id, range) => served().thread(await session(), id, range),
    threads: async (query) => served().threads(await session(), query),
    tasks: {
      create: async (target, input) => served().tasksCreate(await session(), target, input),
      list: async (query) => served().tasksList(await session(), query),
      claim: async (target, options) => served().tasksClaim(await session(), target, options),
      renew: async (claim, lease) => served().tasksRenew(await session(), claim.task.id, proof(claim), lease),
      complete: async (claim, result) => served().tasksComplete(await session(), claim.task.id, proof(claim), result),
      fail: async (claim, reason) => served().tasksFail(await session(), claim.task.id, proof(claim), reason),
      block: async (target, reason, options) => typeof target === "string" ? served().tasksBlock(await session(), target, reason, options) : served().tasksBlock(await session(), target.task.id, reason, { ...options, proof: proof(target) }),
      unblock: async (id) => served().tasksUnblock(await session(), id),
      cancel: async (id, reason) => served().tasksCancel(await session(), id, reason),
      assign: async (id, actor) => served().tasksAssign(await session(), id, actor)
    },
    inbox: {
      items: async (query) => served().inboxItems(await session(), query),
      mark: async (id, options) => served().inboxMark(await session(), id, options),
      snooze: async (id, until) => served().inboxSnooze(await session(), id, until),
      follow: async (target) => served().inboxFollow(await session(), target)
    },
    poll: async (query) => served().poll(await session(), query),
    onEvent: (...args) => served().onEvent(...args),
    beforePost: (...args) => {
      const hasMatcher = typeof args[1] === "function";
      const listener = hasMatcher ? args[1] : args[0];
      const own = async (write, signal) => write.session === await session() ? listener(write, signal) : undefined;
      return served().beforePost(...hasMatcher ? [args[0], own, args[2]] : [own, args[1]]);
    }
  };
}
function base64Of(bytes) {
  let text = "";
  for (let at = 0;at < bytes.length; at += 32768)
    text += String.fromCharCode(...bytes.subarray(at, at + 32768));
  return btoa(text);
}
function bytesOf2(base64) {
  const text = atob(base64);
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

// node_modules/@cmodjs/core/runtime/metadata.js
import { resolve as resolve5 } from "./cmod-vendor.js";
var updateTries = 5;
function resolvedPath(path, places) {
  const configured = /^~\/\.claude(?=\/|$)/.exec(path);
  if (configured !== null && places.configRoot !== undefined)
    return resolve5(`${places.configRoot}${path.slice(configured[0].length)}`);
  const prefix = homePrefix.exec(path)?.[0];
  if (prefix !== undefined) {
    if (places.home === undefined)
      throw new Error(`${path} starts with ${prefix}, and HOME is not set. Start Claude Code with HOME set.`);
    return resolve5(expandHome(path, places.home, places.configRoot));
  }
  return path.startsWith("/") ? resolve5(path) : resolve5(places.projectRoot(), path);
}
function createModFiles({ name, served, places, report }) {
  const logged = new Set;
  const ownOf = (metadata) => {
    const own = metadata[name];
    return isEntries(own) ? own : {};
  };
  return {
    async find(glob) {
      const patterns = (typeof glob === "string" ? [glob] : glob).map((pattern) => resolvedPath(pattern, places));
      const found = await served().find([...patterns]);
      return found.map(({ path, name: declared, description, body, metadata, data, error, errorLine }) => {
        if (error !== undefined && errorLine !== undefined && !logged.has(error))
          report({ id: `metadata:${path}`, message: `Skips the metadata of ${path}`, description: error });
        if (error !== undefined)
          logged.add(error);
        return {
          path,
          ...declared === undefined ? {} : { name: declared },
          ...description === undefined ? {} : { description },
          ...body === undefined ? {} : { body },
          metadata: ownOf(metadata),
          data,
          ...error === undefined ? {} : { error }
        };
      });
    },
    async read(path) {
      const { metadata } = await served().read(resolvedPath(path, places)).catch((error) => {
        throw new Error(`${name}: ${messageOf(error)}`, { cause: error });
      });
      return ownOf(metadata);
    },
    async update(path, change) {
      const given = resolvedPath(path, places);
      for (let tries = 1;tries <= updateTries; tries += 1) {
        const { metadata, signature } = await served().read(given).catch((error) => {
          throw new Error(`${name}: ${messageOf(error)}`, { cause: error });
        });
        const kept = metadata[name];
        const next = change(kept === undefined ? undefined : structuredClone(kept));
        if (JSON.stringify(next) === JSON.stringify(kept))
          return;
        const { isWritten } = await served().write(given, name, next === undefined ? null : JSON.parse(JSON.stringify(next)), signature);
        if (isWritten)
          return;
      }
      throw new Error(`${name}: ${given} changed ${updateTries} times while ${name} updated its metadata, so ${name} left it as it was.`);
    }
  };
}
function isEntries(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// node_modules/@cmodjs/core/options.js
var optionKey = /^[A-Za-z_]\w*$/;
function checkOptions(name, options) {
  for (const [key, declared] of Object.entries(options)) {
    const at = `${name}: options.${key}`;
    if (!optionKey.test(key))
      throw new Error(`${at} is not an option name. Use letters, digits, and _, starting with a letter, as Claude Code passes each option on as CLAUDE_PLUGIN_OPTION_${key.toUpperCase()}.`);
    if (declared.title.trim() === "")
      throw new Error(`${at} needs a title, the label /config shows.`);
    if (declared.type === "choice" && (declared.choices ?? []).length === 0)
      throw new Error(`${at} is a choice with no choices. Give option.choice(['a', 'b'], { ... }).`);
    if (declared.type === "choice" && declared.default !== undefined && !(declared.choices ?? []).includes(declared.default))
      throw new Error(`${at} defaults to ${String(declared.default)}, which is not one of its choices: ${(declared.choices ?? []).join(", ")}.`);
  }
  return options;
}
function projectOptionsOf(name, declared, text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch (error) {
    return { values: {}, ignored: [`is not JSON (${messageOf(error)}). Fix the file; ${name} uses its other options until then.`] };
  }
  if (!isObject(file))
    return { values: {}, ignored: ['is not a JSON object. Write one, such as { "branch": "main" }.'] };
  const values = {};
  const ignored = [];
  for (const [key, value] of Object.entries(file)) {
    const option = declared[key];
    if (option === undefined)
      ignored.push(`sets ${key}, which ${name} does not declare. ${Object.keys(declared).length === 0 ? "Remove it." : `Remove it, or use one of: ${Object.keys(declared).join(", ")}.`}`);
    else if (option.type === "secret")
      ignored.push(`sets ${key}, a secret, and a project file is committed for everyone to read. Remove it. ${secretFix}`);
    else {
      const misfit = fitsOption(option, value);
      if (misfit === undefined)
        values[key] = value;
      else
        ignored.push(`sets ${key} to ${JSON.stringify(value)}, and ${option.title} ${misfit}.`);
    }
  }
  return { values, ignored };
}
function isUnset(value) {
  return value === undefined || value === "" || Array.isArray(value) && value.length === 0;
}
function fitsOption(declared, value) {
  const type = declared.type;
  if (type === "toggle")
    return typeof value === "boolean" ? undefined : "takes true or false";
  if (type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value))
      return "takes a number";
    if (declared.min !== undefined && value < declared.min)
      return `takes ${declared.min} or more`;
    if (declared.max !== undefined && value > declared.max)
      return `takes ${declared.max} or less`;
    return;
  }
  if (type === "list")
    return Array.isArray(value) && value.every((item) => typeof item === "string") ? undefined : "takes a list of text";
  if (typeof value !== "string")
    return "takes text";
  if (type === "choice" && !(declared.choices ?? []).includes(value))
    return `takes one of: ${(declared.choices ?? []).join(", ")}`;
  return;
}

// node_modules/@cmodjs/core/ui/elements.js
var tableFacts = new WeakMap;
var plainTerminal = { hasNerdFont: false, theme: "dark" };
var keyedDrawnIn;
function drawnIn() {
  return drawing?.drawnIn ?? keyedDrawnIn ?? plainTerminal;
}
var unbuilt = Symbol("an element built outside a render");
var drawing;
var lowerings = new Map;
function hostComponent(name, canonical, lower) {
  lowerings.set(name, lower);
  return (props) => elementNamed(name, canonical(props));
}
function elementNamed(name, props) {
  return drawing === undefined ? { [unbuilt]: { name, props } } : build(drawing, name, props);
}
function drawWith(table, draw, markdown) {
  const outer = drawing;
  const current = { table, markdown, drawnIn: tableFacts.get(table) ?? plainTerminal };
  drawing = current;
  try {
    const drawn = built(current, draw());
    return drawn === dropped ? build(current, "Box", {}) : drawn;
  } finally {
    drawing = outer;
  }
}
function element(name) {
  return (props) => elementNamed(name, props);
}
var dropped = Symbol("an element its app does not draw");
function build(current, name, props) {
  const lower = lowerings.get(name);
  if (lower !== undefined)
    return lower(props);
  const { fallback, ...rest } = props;
  const draw = current.table[name];
  const isMarkdown = name === "Markdown" && current.markdown !== undefined;
  if (draw === undefined && !isMarkdown)
    return fallback === undefined || fallback === "drop" ? dropped : built(current, fallback);
  const children = "children" in rest ? built(current, rest.children) : undefined;
  const ready = "children" in rest ? { ...rest, children: children === dropped ? [] : children } : rest;
  if (isMarkdown)
    return current.markdown(ready);
  return draw(ready);
}
function built(current, value) {
  if (Array.isArray(value))
    return value.map((child) => built(current, child)).filter((child) => child !== dropped);
  if (typeof value !== "object" || value === null || !(unbuilt in value))
    return value;
  const { name, props } = value[unbuilt];
  return build(current, name, props);
}
function drawnAs(facts, draw) {
  const outerDrawnIn = keyedDrawnIn;
  keyedDrawnIn = facts;
  try {
    return draw();
  } finally {
    keyedDrawnIn = outerDrawnIn;
  }
}
function drawKeyed(keyPrefix, draw) {
  const outer = drawing;
  const outerDrawnIn = keyedDrawnIn;
  keyedDrawnIn = outer?.drawnIn ?? keyedDrawnIn;
  drawing = undefined;
  try {
    return keyed(draw(), keyPrefix);
  } finally {
    drawing = outer;
    keyedDrawnIn = outerDrawnIn;
  }
}
function keyed(value, keyPrefix) {
  if (Array.isArray(value))
    return value.map((each) => keyed(each, keyPrefix));
  if (typeof value !== "object" || value === null || !(unbuilt in value))
    return value;
  const { name, props } = value[unbuilt];
  const prefixed = Object.fromEntries(Object.entries(props).map(([field, each]) => [field, field === "key" && typeof each === "string" ? `${keyPrefix}${each}` : keyed(each, keyPrefix)]));
  return { [unbuilt]: { name, props: prefixed } };
}
var elementKey = "$cmodElement";
var handlerKey = "$cmodHandler";
function elementData(value, numberOf) {
  if (typeof value === "function")
    return { [handlerKey]: numberOf(value) };
  if (Array.isArray(value))
    return value.map((each) => elementData(each, numberOf));
  if (typeof value !== "object" || value === null)
    return value;
  if (unbuilt in value) {
    const { name, props } = value[unbuilt];
    if (name === "Client")
      throw new Error("Client draws only in panes and styles.");
    return { [elementKey]: name, props: elementData(props, numberOf) };
  }
  if (Object.getPrototypeOf(value) !== Object.prototype)
    throw new Error("a widget draws only the elements of ui/elements.js and ui/components.js, text, numbers, and plain objects.");
  return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, elementData(each, numberOf)]));
}
function elementOf(data, keyPrefix, press) {
  if (Array.isArray(data))
    return data.map((each) => elementOf(each, keyPrefix, press));
  if (typeof data !== "object" || data === null)
    return data;
  const fields = data;
  if (typeof fields[handlerKey] === "number") {
    const handler = fields[handlerKey];
    return (...args) => press(handler, JSON.parse(JSON.stringify(args)));
  }
  const name = fields[elementKey];
  if (name === undefined)
    return Object.fromEntries(Object.entries(fields).map(([key, each]) => [key, elementOf(each, keyPrefix, press)]));
  if (typeof name !== "string" || !(Object.hasOwn(constructors, name) || lowerings.has(name)))
    throw new Error(`a widget drew ${String(name)}, which is not an element of ui/elements.js or ui/components.js.`);
  const props = elementOf(fields["props"], keyPrefix, press);
  const keyed = typeof props["key"] === "string" ? { ...props, key: `${keyPrefix}${props["key"]}` } : props;
  return Object.hasOwn(constructors, name) ? constructors[name](keyed) : elementNamed(name, keyed);
}
var focusable = new Set(["Button", "Input", "Select"]);
function drawsFocusable(data, key) {
  if (typeof data !== "object" || data === null)
    return false;
  if (Array.isArray(data))
    return data.some((each) => drawsFocusable(each, key));
  const fields = data;
  const props = fields["props"];
  if (focusable.has(fields[elementKey]) && props?.["key"] === key)
    return true;
  return Object.values(fields).some((each) => drawsFocusable(each, key));
}
var claudeCodeKinds = {
  terminal: ["Box", "Text", "Button", "Input", "Select", "Link", "Code", "Markdown", "Progress", "Client", "Raster", "Image"],
  desktop: ["Box", "Text", "Button", "Input", "Select", "Svg", "Link", "Code", "Markdown", "Progress", "Client", "Shader", "Image"],
  mobile: ["Box", "Text", "Button", "Input", "Select", "Svg", "Link", "Code", "Markdown", "Progress", "Shader", "Image"],
  vscode: ["Box", "Text", "Button", "Input", "Select", "Svg", "Link", "Code", "Markdown", "Progress", "Image"]
};
var claudeCodeHotkeys = /^[0-9a-z!-/:-@[-`{-~]$/;
function forClaudeCode(given, surface, open, facts = {}) {
  const kinds = claudeCodeKinds[surface];
  const table = Object.fromEntries(Object.entries(given).filter(([kind]) => kinds.includes(kind)));
  const { Button: button, Link: link, Image: image, Svg: svg, Raster: raster } = table;
  const opening = (draw) => (given) => {
    const { hotkey, ...unkeyed } = given;
    const props = typeof hotkey === "string" && claudeCodeHotkeys.test(hotkey) ? given : unkeyed;
    const { href, ...rest } = props;
    if (typeof href !== "string")
      return draw(props);
    const { label, children } = rest;
    const hasChildren = children !== undefined && !(Array.isArray(children) && children.length === 0);
    if (surface !== "terminal" && href.startsWith("https:") && link !== undefined)
      return link({ href, ...typeof label === "string" ? { label } : {}, ...hasChildren ? { children } : {} });
    return draw({ ...rest, onPress: (press) => open(href, press) });
  };
  const named = (draw) => ({ label, ...rest }) => draw({ alt: label, ...rest });
  const resolved = {
    ...table,
    ...button === undefined ? {} : { Button: opening(button) },
    ...image === undefined ? {} : { Image: named(image) },
    ...svg === undefined ? {} : { Svg: named(svg) },
    ...raster === undefined ? {} : { Raster: ({ label, ...rest }) => raster(rest) }
  };
  tableFacts.set(resolved, surface === "terminal" ? { ...plainTerminal, ...facts } : plainTerminal);
  return resolved;
}
var Box = element("Box");
var Text = element("Text");
var Button = element("Button");
var Link = element("Link");
var Code = element("Code");
var Markdown = element("Markdown");
var Input = element("Input");
var Select = element("Select");
var Image = element("Image");
var Svg = element("Svg");
var Raster = element("Raster");
var Client = element("Client");
var constructors = { Box, Text, Button, Link, Code, Markdown, Input, Select, Image, Svg, Raster };

// node_modules/@cmodjs/core/runtime/buttons.js
function filledButton({ key, label, hotkey, variant = "secondary", onPress }) {
  const isPrimary = variant === "primary";
  return Button({
    plain: true,
    key,
    label,
    variant,
    ...hotkey === undefined ? {} : { hotkey },
    onPress,
    children: Text({ backgroundColor: isPrimary ? "claude" : "userMessageBackground", color: isPrimary ? "inverseText" : "text", bold: isPrimary, children: ` ${label} ` })
  });
}

// node_modules/@cmodjs/core/ui/areas.js
var AbovePrompt = "abovePrompt";
var BelowPrompt = "belowPrompt";
var Working = "working";
var TurnEnd2 = "turnEnd";
var Dashboard = "dashboard";

// node_modules/@cmodjs/core/ui/panes.js
var partId = /^[A-Za-z0-9_-]{1,64}$/;
var sizeKeys = ["columns", "rows"];
function checkPart(name, kind, id, title, takenBy) {
  if (!partId.test(id))
    throw new Error(`${name}: "${id}" is not a ${kind} id. Use 1 to 64 letters, digits, "_", or "-".`);
  if (title.trim() === "")
    throw new Error(`${name}: the ${kind} "${id}" needs a title, the label its tab shows.`);
  if (takenBy !== undefined)
    throw new Error(`${name}: the ${takenBy} "${id}" is already added. Give the ${kind} another id.`);
}
function checkPane(name, pane, takenBy) {
  checkPart(name, "pane", pane.id, pane.title, takenBy);
  for (const key of sizeKeys) {
    const size = pane[key];
    if (typeof size !== "function" && size !== undefined && (!Number.isInteger(size) || size <= 0))
      throw new Error(`${name}: the pane "${pane.id}" has ${key} ${size}. Use a whole number above 0, or leave it out.`);
  }
}

// node_modules/@cmodjs/core/ui/styles.js
var ToolGroup = "toolGroup";
var ToolProgress = "toolProgress";
var CommandOutput = "commandOutput";
var AskUserQuestion = "askUserQuestion";
var components = {
  prompt: "UserMessage",
  reply: "AssistantMessage",
  toolCall: "ToolUse",
  toolResult: "ToolResult",
  notice: "InfoNotice",
  [ToolGroup]: "ToolGroup",
  [ToolProgress]: "ToolProgress",
  [CommandOutput]: "CommandOutput",
  [AskUserQuestion]: "AskUserQuestion",
  [Working]: "Spinner",
  [TurnEnd2]: "TurnDuration"
};
var modComponents = ["AbovePrompt", "Pane", ...new Set(Object.values(components))];
function componentOf(kind) {
  return typeof kind === "string" && Object.hasOwn(components, kind) ? components[kind] : undefined;
}
function nameOf2(kind) {
  return typeof kind === "string" ? `${kind.charAt(0).toUpperCase()}${kind.slice(1)}` : kind.name;
}

// node_modules/@cmodjs/core/runtime/ui.js
var partMethods = {
  list: "cmod:parts",
  draw: "cmod:draw",
  press: "cmod:press",
  shown: "cmod:shown",
  changed: "cmod:partsChanged",
  stylers: "cmod:markdownStylers"
};
var stalePress = "that button drew before the last redraw. Press the one it shows now.";
var unmeasuredColumns = 80;
function viewportColumns(e) {
  return e.viewport?.columns ?? unmeasuredColumns;
}
function styledAt(e, columns = viewportColumns(e)) {
  return { surface: e.surface, columns: Math.max(columns, 0) };
}
async function openLink(claude, href, surface) {
  if (surface === "terminal") {
    const [browser, sshConnection, display, waylandDisplay] = await Promise.all([claude.env.browser(), claude.env.sshConnection(), claude.env.display(), claude.env.waylandDisplay()]);
    const os = browser || sshConnection ? "" : (await claude.process.run(["uname", "-s"])).stdout.trim().toLowerCase();
    const command = browserCommand({ os, browser, sshConnection, display, waylandDisplay }, href);
    if (command !== undefined && (await claude.process.run(command)).exitCode === 0)
      return "opened";
  }
  const copied = await claude.ui.copy({ text: href, surface });
  if (!copied.isCopied)
    throw new Error(`cmod could not open ${href} or copy it: ${copied.reason}`);
  return "copied";
}
var bullet = "⏺";
function paneSize(pane, state) {
  const size = {};
  for (const key of sizeKeys) {
    const wanted = pane[key];
    const value = typeof wanted === "function" ? wanted(state) : wanted;
    if (value === undefined)
      continue;
    if (!Number.isInteger(value) || value <= 0)
      throw new Error(`the pane "${pane.id}" gets ${key} ${value} from its state. Return a whole number above 0, or undefined for Claude Code's default.`);
    size[key] = value;
  }
  return size;
}
function times(count) {
  return count === 1 ? "1 time" : `${count} times`;
}
function pieceProps(props, given, isFirst) {
  const merged = { ...props, ...given };
  return isFirst || !("isFirstOfReply" in merged) ? merged : { ...merged, isFirstOfReply: false };
}
function laterKeys(key) {
  let used = 0;
  return () => key === undefined ? undefined : `${key}:${used += 1}`;
}
function inheriting(props, draw, laterKey = laterKeys(props.key)) {
  const { dimColor, onLinkPress, pressableLinks } = props;
  const inherited = { ...dimColor === undefined ? {} : { dimColor }, ...onLinkPress === undefined ? {} : { onLinkPress }, ...pressableLinks === undefined ? {} : { pressableLinks } };
  let isKeyTaken = false;
  const keyOf = (left) => {
    if (left.key !== undefined)
      return left.key;
    if (isKeyTaken)
      return laterKey();
    isKeyTaken = true;
    return props.key;
  };
  return (left) => {
    const key = keyOf(left);
    return draw({ ...inherited, ...key === undefined ? {} : { key }, ...left });
  };
}
function threw(error) {
  return `threw, so Claude Code draws its own: ${messageOf(error)}`;
}
async function drawComponent(table, draw, drawDefault, markdown, source) {
  const calls = [];
  let first;
  try {
    first = drawWith(table, () => draw(({ children, ...props }) => {
      const drawing = table.Box({});
      calls.push({ given: props, drawing });
      return drawing;
    }), markdown);
  } catch (error) {
    return { failure: threw(error) };
  }
  if (calls.length === 0)
    return { drawing: first, isClaudesRow: false };
  const [only] = calls;
  if (source !== undefined && calls.length === 1 && only?.drawing === first && Object.entries(only.given).every(([key, value]) => key === "source" && value === source))
    return;
  const whole = calls.findIndex((call) => call.drawing === first);
  const pieces = await Promise.all(calls.map(({ given }, index) => drawDefault(given, index === whole)));
  let used = 0;
  let second;
  try {
    second = drawWith(table, () => draw(() => pieces[used++] ?? Box({})), markdown);
  } catch (error) {
    return { failure: threw(error) };
  }
  if (used !== pieces.length)
    return { failure: `used Default ${times(pieces.length)}, then ${times(used)}, so Claude Code draws its own. A render must draw the same for the same props.` };
  return { drawing: second, isClaudesRow: whole >= 0 };
}
function drawPieces(pieces, place) {
  const spaced = pieces.map(({ drawing, isClaudesRow }, index) => (index > 0 || place === "inReply") && !isClaudesRow ? Box({ marginTop: 1, flexDirection: "column", children: drawing }) : drawing);
  const column = (drawings) => Box({ flexDirection: "column", children: drawings });
  const [opening, ...rest] = spaced;
  if (place !== "opensReply" || opening === undefined)
    return column(spaced);
  if (pieces[0]?.isClaudesRow !== true)
    return Box({ children: [Box({ minWidth: 2, children: Text({ color: "text", children: bullet }) }), Box({ flexDirection: "column", flexGrow: 1, children: spaced })] });
  return column([opening, Box({ paddingLeft: 2, children: column(rest) })]);
}
function merged(updates) {
  const parts = updates.findLast((update) => update.parts !== undefined)?.parts;
  const requests = updates.flatMap((update) => update.requests ?? []);
  const isRedrawn = updates.some((update) => update.redraw === true);
  const changed = [...new Set(updates.flatMap((update) => update.changed ?? []))];
  const isStart = updates.some((update) => update.isStart === true);
  return { ...parts === undefined ? {} : { parts }, ...isRedrawn ? { redraw: true } : {}, ...changed.length === 0 ? {} : { changed }, ...requests.length === 0 ? {} : { requests }, ...isStart ? { isStart } : {} };
}
var keptDrawInputs = 200;
var tellGapMs = 100;
function createUi({ name, claude, router, report, announce, mod, borrowed, nextDraw, provided, drawnIn }) {
  const panes = new Map;
  const paneLogs = new Map;
  const openPanes = new Set;
  const paneStates = new Map;
  const syncPanes = async () => {
    const listed = new Map((await claude.ui.panes()).map((open) => [open.id, open]));
    for (const id of panes.keys()) {
      const open = listed.get(id);
      if (open?.isPlaced === true)
        openPanes.add(id);
      else
        openPanes.delete(id);
      if (open === undefined)
        paneStates.delete(id);
      else
        paneStates.set(id, { isShown: open.isShown, isFocused: open.isFocused });
    }
  };
  const readPanes = () => syncPanes().catch((error) => claude.ui.warn("panes:read", `${name} keeps its panes' open, shown, and focused state from before: ${messageOf(error)}`));
  const requestedSizes = new Map;
  const styles = new Set;
  const styleReads = new Set;
  const paneReads = new Set;
  const markdownRenders = new Map;
  let read;
  let stylers = [];
  let stylersSeen = 0;
  let isRouted = false;
  let isResizeQueued = false;
  const widgets = new Map;
  const parts = new Map;
  let shownParts = { open: [], shown: null, isFocused: false };
  const draws = new Map;
  const latestDraws = new Map;
  const failedDraws = new Set;
  let beforeStart = [];
  let askedDepth = 0;
  const askedCalls = new Set;
  let unheldRequests = 0;
  let collected;
  let collecting = 0;
  let handOff;
  let pressLeft;
  let queued;
  let isCooling = false;
  let queuedWaiters = [];
  const partList = () => {
    const provides = [...provided(), ...markdownRenders.size > 0 ? [styleInterface] : []];
    return {
      widgets: [...widgets.values()].map(({ id, title, areas: listed, place }) => ({ id, title, areas: listed, ...place === undefined ? {} : { place } })),
      pages: [...parts.values()].map(({ init: { id, title }, place }) => ({ id, title, ...place === undefined ? {} : { place } })),
      ...provides.length === 0 ? {} : { provides }
    };
  };
  const hear = (listed, isRestyled) => {
    if (!Array.isArray(listed))
      return;
    const heard = listed.filter((styler) => typeof styler === "string" && styler !== name);
    if (!isRestyled && heard.join("\x00") === stylers.join("\x00"))
      return;
    stylers = heard;
    stylersSeen += 1;
    if (name === cmodPluginName || panes.size > 0)
      claude.ui.invalidate("ui.render");
  };
  const treeOf = (render, handlers) => {
    const drawn = render();
    return drawn === undefined ? null : elementData(drawn, (run) => handlers.push(run) - 1);
  };
  const isDrawingChanged = (key, inputs) => {
    const unchanged = [];
    for (const sent of inputs.values()) {
      const handlers = [];
      try {
        if (JSON.stringify(treeOf(sent.render, handlers)) !== sent.tree)
          return true;
      } catch (error) {
        claude.ui.warn(`drawing:${key}`, `${name}: the ${key} drawing threw, so the cmod plugin asks for it again: ${messageOf(error)}`);
        return true;
      }
      unchanged.push([sent, handlers]);
    }
    for (const [sent, handlers] of unchanged) {
      const latest = sent.draws.at(-1);
      if (latest !== undefined && draws.has(latest))
        draws.set(latest, { id: key, handlers });
    }
    return false;
  };
  const changedParts = () => [...latestDraws].filter(([key, inputs]) => key !== "markdown" && isDrawingChanged(key, inputs)).map(([key]) => key.slice(key.indexOf(":") + 1));
  const withChangedParts = ({ redraw, ...update }) => {
    if (redraw !== true)
      return update;
    const changed = changedParts();
    return changed.length === 0 ? update : { ...update, redraw, changed };
  };
  const tell = async (needed, isAsked) => {
    if (Object.keys(needed).length === 0)
      return;
    const input = { ...needed, ...isAsked ? { isAsked: true } : {} };
    return claude.cmod.call({ to: cmodPluginName, method: partMethods.changed, input }).then((answer) => {
      if (isAsked && input.requests !== undefined && !(isObject(answer) && answer["isHeld"] === true))
        unheldRequests += 1;
      if (isObject(answer) && name !== cmodPluginName)
        hear(answer["stylers"], false);
    }, (error) => {
      if (isStillInstalling(cmodPluginName, error))
        return;
      claude.ui.warn("parts:tell", `${name}: the cmod plugin did not hear about its widgets, views, and pages: ${messageOf(error)}`);
    });
  };
  const tellQueued = async () => {
    const needed = withChangedParts(merged(queued ?? []));
    const waiting = queuedWaiters;
    queued = undefined;
    queuedWaiters = [];
    if (needed.changed !== undefined) {
      isCooling = true;
      claude.clock.after(tellGapMs, () => {
        isCooling = false;
        if (queued !== undefined)
          tellQueued();
      });
    }
    try {
      await tell(needed, false);
    } finally {
      for (const resolve of waiting)
        resolve();
    }
  };
  let startWaiters = [];
  const send = (update) => {
    if (collected !== undefined)
      return void collected.push(update);
    if (beforeStart !== undefined)
      return void beforeStart.push(update);
    if (askedDepth === 0) {
      const told = new Promise((resolve) => queuedWaiters.push(resolve));
      if (queued !== undefined)
        queued.push(update);
      else {
        queued = [update];
        if (!isCooling)
          Promise.resolve().then(tellQueued);
      }
      return told;
    }
    const told = tell(withChangedParts(update), true).finally(() => askedCalls.delete(told));
    askedCalls.add(told);
    return told;
  };
  const asked = async (run) => {
    askedDepth += 1;
    try {
      const value = await run();
      while (askedCalls.size > 0)
        await Promise.allSettled(askedCalls);
      return value;
    } finally {
      askedDepth -= 1;
    }
  };
  const collect = async (run) => {
    collecting += 1;
    collected ??= [];
    const handedOff = new Promise((resolve) => handOff = resolve);
    try {
      await Promise.race([run(), handedOff]);
    } finally {
      collecting -= 1;
      handOff = undefined;
    }
    const mine = collected;
    collected = collecting === 0 ? undefined : [];
    return withChangedParts(merged(mine));
  };
  const logOnce = (what) => {
    let hasLogged = false;
    return (failure) => {
      if (!hasLogged)
        report({ id: `draw:${what}`, message: `The ${what} failed`, description: failure });
      hasLogged = true;
    };
  };
  const renderOf = (type) => markdownRenders.get(type);
  const drawnBlock = (piece, at, drawClaudes, keyPrefix, nestedIn) => {
    if ("text" in piece)
      return drawClaudes({ text: piece.text });
    const { render, props: block } = piece;
    const draw = () => drawKeyed(keyPrefix, () => render.Component({ ...block, ...at, Default: ({ source = block.source }) => drawClaudes({ text: source }) }));
    try {
      return nestedIn === undefined ? draw() : drawWith(nestedIn.table, draw, nestedIn.markdown);
    } catch (error) {
      render.log(threw(error));
      return drawClaudes({ text: block.source });
    }
  };
  const othersFrom = (table, at, from, unkeyedScope) => (props, laterKey = laterKeys(props.key)) => {
    if (from >= stylers.length)
      return table.Markdown(props);
    const scope = props.key ?? unkeyedScope();
    for (const [index, styler] of stylers.entries()) {
      if (index < from)
        continue;
      const cached = `${stylersSeen}\x00${at.surface}\x00${at.columns}\x00${props.text}`;
      const next = othersFrom(table, at, index + 1, unkeyedScope);
      const drawn = drawWith(table, () => borrowed(styler, cached, { markdown: props.text, ...at }, scope), inheriting(props, (part) => next(part, laterKey), laterKey));
      if (drawn !== undefined)
        return drawn;
    }
    return table.Markdown(props);
  };
  const markdownIn = (table, at) => {
    const reader = read;
    let unkeyed = 0;
    const unkeyedScope = () => String(unkeyed++);
    const others = othersFrom(table, at, 0, unkeyedScope);
    if (reader === undefined)
      return stylers.length === 0 ? undefined : others;
    const styled = (props) => {
      const pieces = reader(props.text, renderOf);
      if (pieces.every((piece) => ("text" in piece)))
        return others(props);
      const scope = props.key ?? unkeyedScope();
      const laterKey = laterKeys(props.key);
      const drawClaudes = inheriting(props, (part) => others(part, laterKey), laterKey);
      const drawings = pieces.map((piece, index) => drawnBlock(piece, at, drawClaudes, `${scope}:${index}:`, { table, markdown: inheriting(props, styled, laterKey) }));
      return drawPieces(drawings.map((drawing) => ({ drawing, isClaudesRow: false })), "pane");
    };
    return styled;
  };
  const markdownDrawing = (text, at) => {
    const pieces = read === undefined ? [] : read(text, renderOf);
    if (pieces.every((piece) => ("text" in piece)))
      return Markdown({ text });
    return drawnAs(at.surface === "terminal" ? drawnIn() : plainTerminal, () => drawPieces(pieces.map((piece, index) => ({ drawing: drawnBlock(piece, at, Markdown, `${index}:`), isClaudesRow: false })), "pane"));
  };
  const routeMarkdown = (createReader) => {
    if (read !== undefined)
      return;
    const reader = createReader();
    read = reader;
    router.add("ui.render", async (e, next) => {
      if (e.component !== "AssistantMessage")
        return next(e);
      const pieces = reader(e.props.text, renderOf, e.requestId);
      if (pieces.every((piece) => ("text" in piece)))
        return next(e);
      const table = claude.ui.resolve(e);
      const nested = markdownIn(table, styledAt(e));
      const drawClaudes = (text, isFirst) => next({ ...e, props: pieceProps(e.props, { text }, isFirst) });
      const drawn = await Promise.all(pieces.map(async (piece, index) => {
        if ("text" in piece)
          return;
        const { render, props: block } = piece;
        const component = await drawComponent(table, (Default) => drawKeyed(`${index}:`, () => render.Component({ ...block, ...styledAt(e), id: e.requestId, Default })), ({ source = block.source }, isClaudesRow) => drawClaudes(source, index === 0 && isClaudesRow), nested, block.source);
        if (component === undefined)
          return;
        if (!("failure" in component))
          return component;
        render.log(component.failure);
        return;
      }));
      const runs = [];
      const placed = [];
      pieces.forEach((piece, index) => {
        const own = drawn[index];
        if (own !== undefined)
          return void placed.push(own);
        const last = runs.at(-1);
        if (last !== undefined && placed.at(-1) === last)
          return void (last.end = piece.end);
        const run = { start: piece.start, end: piece.end, isFirst: index === 0 };
        runs.push(run);
        placed.push(run);
      });
      const claudes = await Promise.all(runs.map((run) => drawClaudes(e.props.text.slice(run.start, run.end), run.isFirst)));
      const ordered = placed.map((each) => ("drawing" in each) ? each : { drawing: claudes[runs.indexOf(each)], isClaudesRow: true });
      return drawWith(table, () => drawPieces(ordered, e.props.isFirstOfReply ? "opensReply" : "inReply"));
    });
  };
  const openAt = (pane, size, focus) => {
    requestedSizes.set(pane.id, size);
    const { id, title, closeOnEscape, holdToasts } = pane;
    return claude.ui.open({ id, title, ...size, ...closeOnEscape === true ? { closeOnEscape } : {}, ...holdToasts === true ? { holdToasts } : {}, ...focus === true ? { focus } : {} });
  };
  const resize = async (pane) => {
    try {
      const size = paneSize(pane, mod().state);
      const requested = requestedSizes.get(pane.id);
      if (requested?.columns === size.columns && requested?.rows === size.rows)
        return;
      await openAt(pane, size);
    } catch (error) {
      claude.ui.warn(`pane:resize:${pane.id}`, `${name}: the ${pane.title} pane kept its size: ${messageOf(error)}`);
    }
  };
  const handle = async (pane, handler, run) => {
    try {
      await run();
    } catch (error) {
      report({ id: `pane:${pane.id}:${handler}`, message: `The ${pane.title} pane's ${handler} threw`, error });
    }
  };
  const routePanes = () => {
    if (isRouted)
      return;
    isRouted = true;
    router.add("ui.render", (e, next) => {
      const added = panes.get(e.requestId);
      if (added === undefined || e.component !== "Pane")
        return next(e);
      const { init } = added;
      openPanes.add(init.id);
      paneStates.set(init.id, { isShown: true, isFocused: e.props.isFocused });
      readPanes();
      const table = claude.ui.resolve(e);
      try {
        const [drawn, reads] = readsOf(() => drawWith(table, () => init.render(mod(), { ...e.props, surface: e.surface, params: added.params }), markdownIn(table, styledAt(e, e.props.bodyColumns))));
        for (const read of reads)
          paneReads.add(read);
        return drawn;
      } catch (error) {
        paneLogs.get(init.id)?.(`threw: ${messageOf(error)}`);
        return drawWith(table, () => Text({ color: "error", children: `The ${init.title} pane could not draw: ${messageOf(error)}` }));
      }
    });
    router.add("ui.scroll", async (e, next) => {
      const init = panes.get(e.requestId)?.init;
      const moved = await next(e);
      if (init?.onScroll === undefined || e.component !== "Pane" || moved.deny !== undefined)
        return moved;
      await handle(init, "onScroll", () => init.onScroll?.(mod(), e));
      return moved;
    });
    router.add("ui.close", async (e, next) => {
      openPanes.delete(e.id);
      paneStates.delete(e.id);
      const closed = await next(e);
      await readPanes();
      const init = panes.get(e.id)?.init;
      if (init?.onClose !== undefined)
        await handle(init, "onClose", () => init.onClose?.(mod(), e));
      return closed;
    });
  };
  const scrollIn = (id, target, options) => claude.ui.scroll({ to: target, in: id, ...options?.block === undefined ? {} : { block: options.block } }).then(({ deny }) => {
    if (deny !== undefined)
      throw new Error(`${name}: Claude Code did not scroll ${id}: ${deny}`);
  });
  const addPane = (init) => {
    checkPane(name, init, panes.has(init.id) ? "pane" : undefined);
    const added = { init, params: undefined };
    panes.set(init.id, added);
    paneLogs.set(init.id, logOnce(`${init.title} pane`));
    announce(`the ${init.title} pane`);
    routePanes();
    const sized = init;
    const pane = {
      id: init.id,
      get isOpen() {
        return openPanes.has(init.id);
      },
      get isShown() {
        return paneStates.get(init.id)?.isShown ?? false;
      },
      get isFocused() {
        return paneStates.get(init.id)?.isFocused ?? false;
      },
      get params() {
        return added.params;
      },
      async open(...[options]) {
        if (options !== undefined && "params" in options)
          added.params = options.params;
        const { isPlaced } = await openAt(sized, paneSize(sized, mod().state), options?.focus);
        if (isPlaced)
          openPanes.add(init.id);
        await syncPanes();
        claude.ui.invalidate("ui.render");
      },
      async close() {
        await claude.ui.close({ id: init.id });
        openPanes.delete(init.id);
        paneStates.delete(init.id);
        await syncPanes();
      },
      toggle: (options) => openPanes.has(init.id) ? pane.close() : pane.open(options),
      scrollTo: (target, options) => scrollIn(init.id, target, options),
      async focus(key) {
        const { deny } = await claude.ui.focus({ requestId: init.id, key });
        if (deny !== undefined)
          throw new Error(`${name}: Claude Code did not focus "${key}" in the ${init.title} pane: ${deny}`);
      },
      remove() {
        if (panes.get(init.id) !== added)
          return;
        panes.delete(init.id);
        paneLogs.delete(init.id);
        if (openPanes.has(init.id))
          claude.ui.close({ id: init.id }).catch((error) => claude.ui.warn(`pane:close:${init.id}`, `${name}: the ${init.title} pane stayed open: ${messageOf(error)}`));
        openPanes.delete(init.id);
        paneStates.delete(init.id);
      }
    };
    return pane;
  };
  const openEntry = (id) => shownParts.open.find((each) => each.id === id);
  const takenBy = (id) => widgets.has(id) ? "widget" : parts.get(id)?.kind;
  const addPart = (kind, init, place) => {
    checkPart(name, kind, init.id, init.title, takenBy(init.id));
    const added = { init, kind, place, params: undefined };
    const key = `${kind}:${init.id}`;
    let requested;
    parts.set(init.id, added);
    announce(place === "settings" ? `the ${init.title} view in Settings` : `the ${init.title} ${kind}`);
    send({ parts: partList() });
    const part = {
      id: init.id,
      get isOpen() {
        if (requested?.[0] === shownParts)
          return requested[1];
        return place === "settings" ? shownParts.shown === init.id : openEntry(init.id) !== undefined;
      },
      get isShown() {
        return [shownParts.shown, ...shownParts.inApps ?? []].includes(init.id);
      },
      get isFocused() {
        return shownParts.shown === init.id && shownParts.isFocused;
      },
      get params() {
        return openEntry(init.id)?.params ?? added.params;
      },
      async open(...[options]) {
        if (options !== undefined && "params" in options)
          added.params = options.params;
        requested = [shownParts, true];
        await send({ requests: [{ open: init.id, ...added.params === undefined ? {} : { params: added.params }, ...options?.focus === true ? { focus: true } : {} }] });
      },
      toggle: (options) => part.isOpen ? part.close() : part.open(options),
      close: async () => {
        requested = [shownParts, false];
        await send({ requests: [{ close: init.id }] });
      },
      scrollTo: async (target, options) => {
        await send({ requests: [{ scroll: init.id, to: target, ...options?.block === undefined ? {} : { block: options.block } }] });
      },
      focus: async (focused) => {
        const latest = [...latestDraws.get(key)?.values() ?? []].at(-1);
        if (latest === undefined || !drawsFocusable(treeOf(latest.render, []), focused))
          throw new Error(`${name}: the ${init.title} ${kind} draws no Button, Input, or Select with the key "${focused}".`);
        await send({ requests: [{ focus: init.id, key: focused }] });
      },
      remove() {
        if (parts.get(init.id) !== added)
          return;
        parts.delete(init.id);
        forgetDraws(key);
        send({ parts: partList(), requests: [{ close: init.id }] });
      }
    };
    return part;
  };
  const addWidget = (init) => {
    checkPart(name, "widget", init.id, init.title, takenBy(init.id));
    widgets.set(init.id, init);
    announce(`the ${init.title} widget`);
    send({ parts: partList() });
    return {
      id: init.id,
      remove() {
        if (widgets.get(init.id) !== init)
          return;
        widgets.delete(init.id);
        forgetDraws(`widget:${init.id}`);
        send({ parts: partList() });
      }
    };
  };
  const addStyle = ({ kind, render }) => {
    const markdown = typeof kind === "string" ? undefined : kind;
    const component = componentOf(kind);
    if (markdown === undefined && component === undefined)
      throw new Error(`${name}: ${String(kind)} is not a kind styles.add draws, such as ToolCall or CodeBlock.`);
    const feature = `the style of ${nameOf2(kind)}`;
    if (styles.has(feature))
      throw new Error(`${name}: ${feature} is already added. Add one style per kind.`);
    styles.add(feature);
    announce(feature);
    const Component = (props) => {
      const [drawn, reads] = readsOf(() => render(mod(), props));
      for (const read of reads)
        styleReads.add(read);
      return drawn;
    };
    const stop = (subscription) => () => {
      subscription?.remove();
      if (markdown !== undefined && markdownRenders.delete(markdown.markdown))
        send({ parts: partList() });
      styles.delete(feature);
      claude.ui.invalidate("ui.render");
    };
    if (markdown !== undefined) {
      markdownRenders.set(markdown.markdown, { Component, log: logOnce(`${nameOf2(kind)} style`) });
      routeMarkdown(markdown.createReader);
      send({ parts: partList() });
      return { kind, remove: stop() };
    }
    const log = logOnce(`${nameOf2(kind)} style`);
    const drawing = router.add("ui.render", async (e, next) => {
      if (e.component !== component)
        return next(e);
      const table = claude.ui.resolve(e);
      const drawn = await drawComponent(table, (Default) => Component({ ...e.props, ...styledAt(e), id: e.requestId, Default }), (given, isClaudesRow) => next({ ...e, props: pieceProps(e.props, given, isClaudesRow) }), markdownIn(table, styledAt(e)));
      if (drawn === undefined)
        return next(e);
      if ("failure" in drawn) {
        log(drawn.failure);
        return next(e);
      }
      if (e.component !== "AssistantMessage")
        return drawn.drawing;
      return drawWith(table, () => drawPieces([drawn], e.props.isFirstOfReply ? "opensReply" : "inReply"));
    });
    return { kind, remove: stop(drawing) };
  };
  const forgetDraws = (key) => {
    for (const kept of latestDraws.get(key)?.values() ?? [])
      for (const draw of kept.draws)
        draws.delete(draw);
    latestDraws.delete(key);
  };
  const drawPart = (key, title, input, render, drawFailure = () => {
    return;
  }) => {
    let handlers = [];
    let tree;
    try {
      tree = treeOf(render, handlers);
      failedDraws.delete(key);
    } catch (error) {
      if (!failedDraws.has(key))
        report({ id: key, message: `The ${title} could not draw`, error });
      failedDraws.add(key);
      handlers = [];
      tree = treeOf(() => drawFailure(error), handlers);
    }
    const number = nextDraw();
    const inputs = latestDraws.get(key) ?? new Map;
    latestDraws.set(key, inputs);
    const drawnFor = JSON.stringify("turn" in input ? { ...input, turn: input.turn.prompt.id } : input);
    const earlier = inputs.get(drawnFor)?.draws ?? [];
    const kept = [...earlier, number].slice(-2);
    for (const draw of earlier)
      if (!kept.includes(draw))
        draws.delete(draw);
    inputs.delete(drawnFor);
    inputs.set(drawnFor, { draws: kept, tree: JSON.stringify(tree), render });
    const [oldest] = inputs;
    if (inputs.size > keptDrawInputs && oldest !== undefined) {
      for (const draw of oldest[1].draws)
        draws.delete(draw);
      inputs.delete(oldest[0]);
    }
    draws.set(number, { id: key, handlers });
    return { draw: number, tree };
  };
  const draw = (input) => {
    if ("markdown" in input)
      return drawPart("markdown", "markdown style", input, () => markdownDrawing(input.markdown, { surface: input.surface, columns: input.columns }));
    if ("page" in input) {
      const { page, ...props } = input;
      const added = parts.get(page);
      if (added === undefined)
        throw new Error(`${name} has no view or page ${page}.`);
      const title = `${added.init.title} ${added.kind}`;
      return drawPart(`${added.kind}:${page}`, title, input, () => added.init.render(mod(), props), (error) => Text({ color: "error", children: `The ${title} could not draw: ${messageOf(error)}` }));
    }
    const { widget: id, turn, ...given } = input;
    const widget = widgets.get(id);
    if (widget === undefined || !widget.areas.includes(given.area))
      return null;
    const context = given.area === TurnEnd2 && turn !== undefined ? { ...given, turn } : given;
    return drawPart(`widget:${id}`, `${widget.title} widget`, input, () => widget.render(mod(), context));
  };
  const press = async ({ draw: drawn, handler, args }, caller) => {
    const known = draws.get(drawn);
    const run = known?.handlers[handler];
    if (known === undefined || run === undefined)
      throw new Error(`${name}: ${stalePress}`);
    if (caller !== cmodPluginName && known.id !== "markdown")
      throw new Error(`${name}: ${caller} pressed a button only the cmod plugin draws.`);
    const pressed = async () => {
      try {
        await run(...args);
      } catch (error) {
        report({ id: known.id, message: "Its button failed", error, isCritical: true });
      }
    };
    if (caller === cmodPluginName)
      return collect(pressed);
    await pressed();
    return null;
  };
  return {
    panes: { add: addPane },
    views: { add: (init) => addPart("view", init, "sidebar") },
    pages: { add: (init) => addPart("page", init) },
    settings: {
      add: (init) => addPart("view", init, "settings"),
      open: async () => {
        await send({ requests: [{ settings: true }] });
      }
    },
    widgets: { add: addWidget },
    styles: { add: addStyle },
    asked,
    async leavePress() {
      if (handOff !== undefined) {
        const release = handOff;
        handOff = undefined;
        pressLeft = new Promise((resolve) => claude.clock.after(0, () => resolve(pressLeft = undefined)));
        release();
      }
      await pressLeft;
    },
    isPersonActing: () => askedDepth > 0 || collecting > 0,
    async answerInput(run, passInput) {
      const before = unheldRequests;
      const answer = await asked(run);
      if (unheldRequests > before)
        await passInput();
      return answer;
    },
    answer(method, input, caller) {
      const isMarkdown = method === partMethods.draw && isObject(input) && typeof input["markdown"] === "string";
      if (caller !== cmodPluginName && !isMarkdown && method !== partMethods.press)
        return;
      if (method === partMethods.list)
        return Promise.resolve({ value: partList() });
      if (method === partMethods.draw)
        return Promise.resolve().then(() => ({ value: draw(input) }));
      if (method === partMethods.press)
        return press(input, caller).then((value) => ({ value }));
      if (method === partMethods.shown) {
        shownParts = input;
        return Promise.resolve({ value: null });
      }
      if (method === partMethods.stylers) {
        hear(input, true);
        return Promise.resolve({ value: null });
      }
      return;
    },
    markdownIn,
    markdownDrawing,
    restyled: (stylers) => hear(stylers, true),
    told: async () => {
      if (queued === undefined)
        return;
      isCooling = false;
      await tellQueued();
    },
    relisted() {
      const isStarting = beforeStart !== undefined;
      const told = send({ parts: partList() });
      return isStarting ? new Promise((resolve) => startWaiters.push(resolve)) : told ?? Promise.resolve();
    },
    started() {
      const held = merged(beforeStart ?? []);
      beforeStart = undefined;
      const waiting = startWaiters;
      startWaiters = [];
      Promise.resolve(send({ ...held, parts: partList(), isStart: true })).finally(() => {
        for (const resolve of waiting)
          resolve();
      });
    },
    changed(key) {
      if (widgets.size > 0 || parts.size > 0)
        send({ redraw: true });
      const isDrawnFrom = key === undefined ? openPanes.size > 0 || styles.size > 0 : openPanes.size > 0 && paneReads.has(key) || styles.size > 0 && styleReads.has(key);
      if (isDrawnFrom)
        claude.ui.invalidate("ui.render");
      if (openPanes.size === 0 || isResizeQueued)
        return;
      isResizeQueued = true;
      Promise.resolve().then(() => {
        isResizeQueued = false;
        for (const { init } of panes.values()) {
          if (openPanes.has(init.id))
            resize(init);
        }
      });
    },
    async restorePanes() {
      if (panes.size > 0)
        await syncPanes();
    }
  };
}

// node_modules/@cmodjs/core/runtime/installer.js
var installView = "cmod:install";
var keptDraws = 8;
function createInstaller(name, claude, waiting, nextDraw) {
  let question;
  let isOpen = false;
  let isSeen = false;
  let waitingForShow = [];
  let collected;
  const draws = new Map;
  const send = async (update) => {
    if (collected !== undefined)
      return void collected.push(update);
    await withBareRefusals(claude()).cmod.call({ to: cmodPluginName, method: partMethods.changed, input: update });
  };
  const log = (what) => (error) => claude().ui.warn("installer:page", `${name}: ${what}: ${messageOf(error)}`);
  const open = (isAsked) => send({ requests: [{ open: installView, focus: true }], ...isAsked ? { isAsked: true } : {} });
  const show = async (next, build, cancelled) => {
    question?.cancel();
    const answer = new Promise((resolve) => {
      let isAnswered = false;
      const done = (value) => {
        if (isAnswered)
          return;
        isAnswered = true;
        waiting.hide();
        claude().clock.after(0, () => resolve(value));
      };
      question = { ...build(done), cancel: () => done(cancelled) };
    });
    waiting.show(() => open(true), next);
    if (isOpen) {
      await send({ redraw: true, changed: [installView] }).catch(log("the installer did not redraw"));
    } else {
      isOpen = true;
      await open(false).catch((error) => {
        isOpen = false;
        waiting.hide();
        throw error;
      });
    }
    for (const resolve of waitingForShow)
      resolve();
    waitingForShow = [];
    return answer;
  };
  const redraw = () => void send({ redraw: true, changed: [installView] }).catch(log("the installer did not redraw"));
  const actions = (...buttons) => Box({ gap: 2, flexShrink: 0, children: buttons });
  const dialog = (title, ...children) => Box({ flexDirection: "column", gap: 1, children: [title, ...children] });
  const draw = (props) => {
    if (question === undefined && !isOpen)
      claude().clock.after(0, () => void send({ requests: [{ close: installView }] }).catch(log("a leftover install view stayed open")));
    const handlers = [];
    const tree = elementData(question?.draw(props) ?? Text({ dimColor: true, children: `${name} needs nothing from you now.` }), (run) => handlers.push(run) - 1);
    const drawn = nextDraw();
    draws.set(drawn, handlers);
    for (const kept of draws.keys())
      if (draws.size > keptDraws)
        draws.delete(kept);
    return { draw: drawn, tree };
  };
  const collect = async (run) => {
    const outer = collected;
    const mine = [];
    collected = mine;
    try {
      await run();
    } finally {
      collected = outer;
    }
    return merged(mine);
  };
  const press = async ({ draw: drawn, handler, args }) => {
    const run = draws.get(drawn)?.[handler];
    if (run === undefined)
      throw new Error(`${name}: ${stalePress}`);
    return collect(() => run(...args));
  };
  return {
    answer(method, input) {
      const { page, ...props } = isObject(input) ? input : {};
      if (method === partMethods.draw && page === installView)
        return Promise.resolve({ value: draw({ ...props, params: undefined }) });
      if (method === partMethods.press && isObject(input) && typeof input["draw"] === "number" && draws.has(input["draw"]))
        return press(input).then((value) => ({ value }));
      return;
    },
    hear(shown) {
      if (shown.open.some((each) => each.id === installView)) {
        isSeen = isOpen;
        return;
      }
      if (!isSeen)
        return;
      isOpen = false;
      isSeen = false;
      question?.cancel();
    },
    options(missing, save) {
      const saved = new Map;
      const failures = new Map;
      return show(`Enter ${missing.length === 1 ? "one setting" : `${missing.length} settings`}`, (answer) => ({
        draw: () => dialog(Text({ bold: true, children: `Set up ${name}` }), Text({ children: `${name} needs ${missing.length === 1 ? "one setting" : `${missing.length} settings`}:` }), ...missing.map(([key, option]) => {
          const label = Box({ flexDirection: "column", children: [Text({ bold: true, children: option.title }), ...option.description === "" ? [] : [Text({ dimColor: true, wrap: "wrap", children: option.description })]] });
          if (option.type === "secret") {
            return Box({ flexDirection: "column", children: [label, Text({ dimColor: true, wrap: "wrap", children: `${secretFix} Then press Next.` }), filledButton({ key: `secret:${key}`, label: "Open /config", onPress: () => void claude().command.run({ command: "config" }) })] });
          }
          const failure = failures.get(key);
          const field = Input({
            key: `option:${key}`,
            label: "Value",
            placeholder: option.type === "choice" ? (option.choices ?? []).join(", ") : option.type === "toggle" ? "true or false" : option.type === "list" ? "comma-separated" : "",
            value: saved.get(key) ?? "",
            submitLabel: "save",
            onSubmit: (value) => void save(key, value).then((refused) => {
              if (refused === undefined) {
                saved.set(key, value);
                failures.delete(key);
              } else
                failures.set(key, refused);
            }).catch((error) => failures.set(key, messageOf(error))).finally(redraw)
          });
          const status = failure !== undefined ? [Text({ color: "error", wrap: "wrap", children: failure })] : saved.has(key) ? [Text({ color: "success", children: "✓ saved" })] : [];
          return Box({ flexDirection: "column", children: [label, field, ...status] });
        }), actions(filledButton({ key: "next", hotkey: "x", variant: "primary", label: "Next", onPress: () => answer(true) }), filledButton({ key: "not-now", hotkey: "n", label: "Not now", onPress: () => answer(false) })))
      }), false);
    },
    step(mod, step, index, total) {
      let notice;
      return show(`Step ${index} of ${total}: ${step.title}`, (answer) => ({
        draw: (props) => {
          let body;
          try {
            body = step.render(mod, props);
          } catch (error) {
            body = Text({ color: "error", wrap: "wrap", children: `The ${step.title} step could not draw: ${messageOf(error)}` });
          }
          const next = async () => {
            try {
              if (await step.isDone(mod))
                return answer(true);
              notice = { color: "warning", text: `Finish ${step.title} first.` };
            } catch (error) {
              notice = { color: "error", text: `The ${step.title} step's isDone failed: ${messageOf(error)}` };
            }
            await send({ redraw: true, changed: [installView] });
          };
          return dialog(Text({ children: [Text({ bold: true, children: step.title }), Text({ dimColor: true, children: `  (${index} of ${total})` })] }), body, ...notice === undefined ? [] : [Text({ color: notice.color, wrap: "wrap", children: notice.text })], actions(filledButton({ key: "next", hotkey: "x", variant: "primary", label: index === total ? "Finish" : "Next", onPress: () => void next() }), filledButton({ key: "not-now", hotkey: "n", label: "Not now", onPress: () => answer(false) })));
        }
      }), false);
    },
    async close() {
      question?.cancel();
      question = undefined;
      if (!isOpen)
        return;
      isOpen = false;
      isSeen = false;
      await send({ requests: [{ close: installView }] }).catch(log("the install view stayed open"));
    },
    changed() {
      if (question !== undefined && isOpen)
        redraw();
    },
    shown: () => new Promise((resolve) => void waitingForShow.push(resolve)),
    collect
  };
}

// node_modules/@cmodjs/core/runtime/options.js
class MissingOptions extends Error {
  keys;
  titles;
  constructor(keys, titles) {
    super(`it needs ${listed(titles)}`);
    this.keys = keys;
    this.titles = titles;
  }
}
function createOptions({ name, declared, fromClaude, claude, report, changed }) {
  let values = merged2(declared, fromClaude, {}, new Set);
  let locked;
  let loadedRoot;
  const readLocked = async () => {
    if (Object.keys(declared).length === 0)
      return new Set;
    const rows = await claude.config.list().catch((error) => {
      claude.ui.warn("options:config", `${name} could not read /config, so a project's options.json may override a value your organization set: ${messageOf(error)}`);
      return [];
    });
    return new Set(rows.filter((row) => row.isLocked && row.key.startsWith(`${name}.`)).map((row) => row.key.slice(name.length + 1)));
  };
  const readProject = async (root) => {
    const path = `${projectConfigFolder(root, name)}/options.json`;
    if (!await claude.fs.exists(path))
      return {};
    const { values: kept, ignored } = projectOptionsOf(name, declared, await claude.fs.read(path));
    for (const reason of ignored)
      report({ id: `options:${path} ${reason}`, message: `Ignores part of ${path}`, description: `${path} ${reason}` });
    return kept;
  };
  return {
    get values() {
      return values;
    },
    get missing() {
      return Object.entries(declared).filter(([key, option]) => option.default === undefined && isUnset(values[key])).map(([key]) => key);
    },
    async load(root) {
      if (Object.keys(declared).length === 0)
        return;
      locked ??= await readLocked();
      const project = await readProject(root);
      const isFirst = loadedRoot === undefined;
      loadedRoot = root;
      const next = merged2(declared, fromClaude, project, locked);
      if (!isFirst && JSON.stringify(next) === JSON.stringify(values))
        return;
      values = next;
      if (!isFirst)
        changed();
    }
  };
}
function merged2(declared, fromClaude, project, locked) {
  return Object.freeze(Object.fromEntries(Object.entries(declared).map(([key, option]) => [key, valueOf(key, option, fromClaude[key], project, locked)])));
}
function valueOf(key, option, own, project, locked) {
  if (locked.has(key))
    return own;
  if (Object.hasOwn(project, key))
    return project[key];
  if (!isUnset(own) && fitsOption(option, own) === undefined)
    return Array.isArray(own) ? Object.freeze([...own]) : own;
  return option.default ?? (option.type === "list" ? Object.freeze([]) : option.type === "number" ? undefined : "");
}

// node_modules/@cmodjs/core/runtime/toaster.js
var failedMethod = "cmod:failed";
var githubRepository = /^https:\/\/github\.com\/([^/]+\/[^/#?]+?)(?:\.git)?(?:\/issues)?\/?$/;
var linkLimit = 2048;
var hiddenKey = "cmod:hidden-failures";
var failedCallMs = 30000;
var logAgainMs = [1e4, 60000, 300000];
var defaultDuration = 4000;
var visibleToasts = 3;
var columnGap = 2;
var nameColumn = 16;
var spinner = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
var spinnerMs = 100;
var spinFrames = 1e4 / spinnerMs;
var still = "…";
var icons = {
  default: { glyph: " " },
  success: { glyph: "✓", color: "success" },
  info: { glyph: "ℹ", color: "suggestion" },
  warning: { glyph: "⚠", color: "warning" },
  error: { glyph: "✗", color: "error" }
};
function createToaster(claude, name, version) {
  const entries = new Map;
  const hidden = new Map;
  const sent = new Map;
  claude.store.get(hiddenKey).then((saved) => {
    if (typeof saved !== "object" || saved === null)
      return;
    for (const [id, hides] of Object.entries(saved))
      if (typeof hides === "string" && !hidden.has(id))
        hidden.set(id, hides);
  }, (error) => warn("hidden:read", `${name}: could not read the failures you hid: ${messageOf(error)}`));
  let lastId = 0;
  let frame = 0;
  let spinning;
  let isHeld = false;
  let showsAll = false;
  let bandId;
  const isLoading = (entry) => entry.type === "loading" || entry.trying !== undefined;
  const isSpinning = (entry) => entry.spinsFrom !== undefined && frame - entry.spinsFrom < spinFrames;
  const changed = () => {
    for (const entry of entries.values())
      entry.spinsFrom = isLoading(entry) ? entry.spinsFrom ?? frame : undefined;
    const spins = [...entries.values()].some(isSpinning);
    if (spins && spinning === undefined) {
      spinning = claude.clock.every(spinnerMs, () => {
        frame += 1;
        changed();
      });
    }
    if (!spins && spinning !== undefined) {
      spinning.cancel();
      spinning = undefined;
    }
    if (entries.size <= visibleToasts)
      showsAll = false;
    claude.ui.invalidate("ui.render");
  };
  const disarm = (entry) => {
    entry.timer?.cancel();
    entry.timer = undefined;
  };
  const arm = (entry) => {
    const duration = entry.options.duration ?? defaultDuration;
    if (entry.timer !== undefined || entry.type === "loading" || entry.isOpen || !Number.isFinite(duration))
      return;
    entry.timer = claude.clock.after(duration, () => {
      entry.timer = undefined;
      if (isHeld)
        arm(entry);
      else
        dismiss(entry.id);
    });
  };
  const dismiss = (id) => {
    if (id === undefined)
      sent.clear();
    else
      sent.delete(String(id));
    for (const entry of entries.values()) {
      if (id !== undefined && entry.id !== id && !entry.merged.has(String(id)))
        continue;
      for (const merged of entry.merged.keys())
        sent.delete(merged);
      disarm(entry);
      entries.delete(entry.id);
    }
    changed();
  };
  const put = (type, message, options, actions, hides) => {
    const id = options.id ?? (lastId += 1);
    const previous = entries.get(id);
    if (previous?.trying !== undefined && type === "loading") {
      previous.trying = options.description ?? message;
      changed();
      return id;
    }
    if (previous !== undefined)
      disarm(previous);
    const reporting = hides !== undefined && previous?.hides === hides ? previous.reporting : undefined;
    const entry = { id, type, message, options, actions, ...hides === undefined ? {} : { hides }, merged: new Map, count: 1, at: new Date, isOpen: previous?.isOpen ?? false, reporting, timer: undefined };
    if (type === "error" && previous?.message !== message)
      claude.ui.log(`${name}: ${message}${typeof options.description === "string" ? `: ${options.description}` : ""}`, { to: "debug" });
    entries.set(id, entry);
    changed();
    return id;
  };
  const show = (type) => (message, options = {}) => put(type, message, options, options.action === undefined ? [] : [options.action]);
  const hide = (entry) => {
    dismiss(entry.id);
    if (entry.hides === undefined)
      return;
    for (const [id, hides] of [[String(entry.id), entry.hides], ...entry.merged])
      hidden.set(id, hides);
    claude.store.set(hiddenKey, Object.fromEntries(hidden)).catch((error) => warn("hidden:write", `${name}: could not remember the failure you hid: ${messageOf(error)}`));
  };
  const toast = Object.assign(show("default"), {
    success: show("success"),
    info: show("info"),
    warning: show("warning"),
    error: show("error"),
    loading: show("loading"),
    dismiss,
    promise(task, messages) {
      const id = show("loading")(messages.loading, messages.id === undefined ? {} : { id: messages.id });
      const settled = Promise.resolve().then(() => typeof task === "function" ? task() : task).then((value) => {
        show("success")(typeof messages.success === "function" ? messages.success(value) : messages.success, { id });
        return value;
      }, (error) => {
        show("error")(typeof messages.error === "function" ? messages.error(error) : messages.error, { id });
        throw error;
      });
      settled.catch(() => {
        return;
      });
      return id;
    }
  });
  const copy = async (text) => {
    const copied = await claude.ui.copy({ text });
    if (!copied.isCopied)
      throw new Error(copied.reason);
  };
  const press = (entry, run) => () => void Promise.resolve().then(run).catch((error) => fail({ id: `press:${entry.id}`, message: `${entry.message}: the press failed`, error, isCritical: true }));
  const logFailure = (failure) => claude.cmod.call({ to: cmodPluginName, method: failedMethod, input: failure });
  const modVersion = () => claude.fs.read(`${claude.plugin.root}/.claude-plugin/plugin.json`).then((text) => String(JSON.parse(text).version)).catch((failure) => `unknown (${messageOf(failure)})`);
  const detailsOf = (version, at, text) => `${name} ${version}, @cmodjs/core ${coreVersion}, at ${at.toISOString()}
${text}`;
  const warned = new Map;
  const warn = (id, text) => {
    claude.ui.log(text, { to: "debug" });
    const at = new Date;
    const repeat = `${text}
${at.toISOString().slice(0, 16)}`;
    if (warned.get(id) === repeat)
      return;
    warned.set(id, repeat);
    claude.clock.after(0, () => {
      (async () => {
        const version = await modVersion();
        await logFailure({ mod: name, id, message: text, details: detailsOf(version, at, text), at: at.toISOString(), isCritical: false, root: claude.plugin.root, level: "warning", version, core: coreVersion });
      })().catch(() => {
        return;
      });
    });
  };
  const showsToast = async (failure, isShown) => {
    const call = { isSettled: false };
    try {
      const logged = logFailure(failure).finally(() => void (call.isSettled = true));
      const answer = await (isShown ? logged : beforeDeadline(claude.clock, { ms: failedCallMs }, failedMethod, () => logged));
      if (isObject(answer) && typeof answer["showsToast"] === "boolean")
        return answer["showsToast"];
      throw new Error(`cmod answered ${answer === undefined ? "nothing" : JSON.stringify(answer)}, not { showsToast: true or false }`);
    } catch (error) {
      if (!call.isSettled || isUnanswered(error))
        return "unanswered";
      claude.ui.log(`${name}: cmod kept no Log of ${failure.id}, so it shows the toast: ${messageOf(error)}`, { to: "debug" });
      return;
    }
  };
  const fail = ({ id, message, error, description = error === undefined || describe(error) === message ? undefined : describe(error), retry, isCritical = false, root = claude.plugin.root }) => {
    if (!isCritical && (isUnanswered(error) || isStoppedFromOutside(error))) {
      warn(id, `${name}: ${message}: ${describe(error)}`);
      return id;
    }
    const hides = `${version() ?? ""}
${message}
${error === undefined ? "" : describe(error)}`;
    const at = new Date;
    const repeat = `${hides}
${description ?? ""}
${at.toISOString().slice(0, 16)}`;
    if (sent.get(id) === repeat)
      return id;
    sent.set(id, repeat);
    const stack = error instanceof Error && error.stack !== undefined ? `

${error.stack}` : "";
    const details = async (failedAt) => detailsOf(await modVersion(), failedAt, `${message}${description === undefined ? "" : `
${description}`}${stack}`);
    const logged = async (tries = 0) => {
      const contact = await contactOf(claude);
      const version = await modVersion();
      const failure = { mod: name, id, message, details: detailsOf(version, at, `${message}${description === undefined ? "" : `
${description}`}${stack}`), at: at.toISOString(), isCritical, root, ...contact === undefined ? {} : { contact }, level: "error", version, core: coreVersion };
      const shows = await showsToast(failure, isCritical);
      const wait = logAgainMs[tries];
      if (shows === "unanswered" && wait !== undefined)
        return void claude.clock.after(wait, () => void logged(tries + 1));
      if (shows === "unanswered")
        claude.ui.log(`${name}: cmod did not answer ${logAgainMs.length + 1} times, so ${id} reached no Log and shows its toast`, { to: "debug" });
      if (isCritical)
        return;
      if (shows !== false)
        return show();
      claude.ui.log(`${name}: ${message}${description === undefined ? "" : `: ${description}`}`, { to: "debug" });
    };
    const show = () => {
      if (hidden.get(id) === hides)
        return;
      hidden.delete(id);
      const own = entries.get(id);
      const text = description ?? message;
      const shown = own === undefined ? [...entries.values()].find((entry) => entry.hides !== undefined && entry.trying === undefined && (entry.options.description ?? entry.message) === text) : own.hides === hides && own.trying === undefined && own.options.description === description ? own : undefined;
      if (shown !== undefined) {
        if (shown !== own)
          shown.merged.set(id, hides);
        shown.count += 1;
        shown.at = new Date;
        changed();
        return;
      }
      const actions = [{ label: "Report", onClick: startReporting }, ...retry === undefined ? [] : [{ label: "Retry", onClick: tryAgain }], ...fixes];
      put("error", message, { id, ...description === undefined ? {} : { description }, duration: Infinity }, actions, hides);
    };
    const startReporting = async () => {
      const shown = entries.get(id);
      if (shown === undefined)
        return;
      shown.reporting = { contact: await contactOf(claude), details: await details(shown.at) };
      disarm(shown);
      changed();
      if (bandId === undefined)
        return;
      const focused = await claude.ui.focus({ requestId: bandId, key: `toast:${id}:ask-claude` });
      if ("deny" in focused)
        warn("report:focus", `${name}: the Report choices did not take the keys: ${String(focused.deny)}`);
    };
    const tryAgain = async () => {
      const shown = entries.get(id);
      if (shown === undefined || retry === undefined || shown.trying !== undefined)
        return;
      shown.trying = "Starting";
      changed();
      try {
        await retry();
      } finally {
        if (entries.get(id) === shown) {
          shown.trying = undefined;
          changed();
        }
      }
    };
    const fixes = [
      { sentence: installFix, label: "Plugins", onClick: () => claude.command.run({ command: "plugin" }) },
      { sentence: secretFix, label: "Open /config", onClick: () => claude.command.run({ command: "config" }) }
    ].filter(({ sentence }) => `${message}
${description ?? ""}`.includes(sentence));
    if (isCritical)
      show();
    claude.clock.after(0, () => void logged());
    return id;
  };
  const toggle = (entry) => () => {
    entry.isOpen = !entry.isOpen;
    disarm(entry);
    changed();
  };
  const row = (entry, columns) => {
    const { description } = entry.options;
    const isText = typeof description === "string";
    const icon = entry.type === "loading" || entry.trying !== undefined ? { glyph: isSpinning(entry) ? spinner[frame % spinner.length] : still, color: "claude" } : icons[entry.type];
    const message = isText ? Button({ plain: true, key: `toast:${entry.id}:open`, label: entry.message, onPress: toggle(entry) }) : Text({ children: entry.message });
    const details = !isText ? description : Text({ dimColor: true, wrap: entry.isOpen ? "wrap" : "truncate-end", children: entry.isOpen ? description : firstLine(description) });
    const fixed = (child) => Box({ flexShrink: 0, children: child });
    const close = Button({ plain: true, dimColor: true, key: `toast:${entry.id}:close`, label: "✕", onPress: () => hide(entry) });
    const actions = entry.actions.map((action, index) => Button({ plain: true, key: `toast:${entry.id}:${index === 0 ? "action" : `action-${index}`}`, label: action.label, onPress: press(entry, action.onClick) }));
    const time = Text({ dimColor: true, children: entry.count > 1 ? `${clockTime(entry.at)} · ${entry.count} times` : clockTime(entry.at) });
    const buttons = actions.length === 0 ? [] : [Box({ gap: columnGap, flexWrap: "wrap", children: [...actions, time].map(fixed) })];
    const trying = entry.trying === undefined ? undefined : Box({ gap: 1, children: [Text({ dimColor: true, children: "Trying again:" }), typeof entry.trying === "string" ? Text({ dimColor: true, wrap: "truncate-end", children: entry.trying }) : entry.trying] });
    const text = details === undefined ? [] : [trying ?? details];
    const under = trying !== undefined && details === undefined ? [trying] : entry.reporting === undefined ? buttons : reportChoices(entry, entry.reporting);
    return Box({
      width: columns,
      gap: columnGap,
      justifyContent: "space-between",
      children: [
        Box({
          gap: columnGap,
          flexShrink: 1,
          children: [
            fixed(Text({ ...icon.color === undefined ? {} : { color: icon.color }, children: icon.glyph })),
            fixed(Text({ dimColor: true, children: name.padEnd(nameColumn) })),
            Box({ flexDirection: "column", flexShrink: 1, children: [message, ...text, ...under] })
          ]
        }),
        fixed(close)
      ]
    });
  };
  const reportChoices = (entry, { contact, details, status }) => {
    const say = (said) => {
      entry.reporting = { contact, details, status: said };
      changed();
    };
    const back = () => {
      entry.reporting = undefined;
      changed();
    };
    const askClaude = async () => {
      await claude.prompt.submit({ text: reportPrompt(name, contact, details), asUser: true });
      back();
    };
    const copyError = async () => {
      const copied = await claude.ui.copy({ text: details });
      say(copied.isCopied ? "Copied the error." : `Could not copy it: ${copied.reason}`);
    };
    const report = contact === undefined ? [] : [reportLink(`toast:${entry.id}:report`, contact, name, entry.message, details)];
    return [
      Text({ dimColor: true, children: "Claude writes up the problem and files it with your tools. You approve each step before anything is posted." }),
      Box({
        gap: 2,
        flexWrap: "wrap",
        children: [
          Button({ plain: true, key: `toast:${entry.id}:ask-claude`, label: "Ask Claude to report it", onPress: press(entry, askClaude) }),
          ...report,
          Button({ plain: true, key: `toast:${entry.id}:copy`, label: "Copy the error", onPress: press(entry, copyError) }),
          Button({ plain: true, dimColor: true, key: `toast:${entry.id}:back`, label: "Back", onPress: back })
        ]
      }),
      ...status === undefined ? [] : [Text({ dimColor: true, children: status })]
    ];
  };
  return {
    toast,
    copy,
    fail,
    warn,
    get shown() {
      return [...entries.values()].map(({ type, message, options }) => ({ type, message, ...typeof options.description === "string" ? { description: options.description } : {} }));
    },
    draw(drawn, table, band, drawnIn, markdown) {
      bandId = drawnIn;
      isHeld = band.hasSurvey === true;
      if (isHeld || entries.size === 0)
        return drawn;
      const all = [...entries.values()];
      const hidden = showsAll ? 0 : Math.max(all.length - visibleToasts, 0);
      for (const entry of all.slice(hidden))
        arm(entry);
      const more = Button({
        plain: true,
        dimColor: true,
        key: "toasts:more",
        label: `+${hidden} more`,
        onPress: () => {
          showsAll = true;
          changed();
        }
      });
      return drawWith(table, () => Box({ flexDirection: "column", children: [drawn, ...hidden > 0 ? [more] : [], ...all.slice(hidden).map((entry) => row(entry, band.bodyColumns))] }), markdown);
    }
  };
}
function describe(error) {
  const messages = [];
  for (let cause = error;cause !== undefined; cause = cause instanceof Error ? cause.cause : undefined) {
    const text = messageOf(cause);
    if (!messages.some((earlier) => earlier.includes(text) || text.includes(earlier)))
      messages.push(text);
  }
  return messages.join(`
`);
}
async function contactOf(claude) {
  const manifest = await claude.fs.read(`${claude.plugin.root}/.claude-plugin/plugin.json`).then((text) => JSON.parse(text)).catch((error) => {
    claude.ui.log(`${claude.plugin.name}: could not read whom to report to: ${messageOf(error)}`, { to: "debug" });
    return {};
  });
  const repositoryUrl = isObject(manifest["repository"]) ? manifest["repository"]["url"] : manifest["repository"];
  const repository = [manifest["supportUrl"], repositoryUrl].map((url) => typeof url === "string" ? githubRepository.exec(url)?.[1] : undefined).find((found) => found !== undefined);
  if (repository !== undefined)
    return { kind: "github", repository };
  const author = manifest["author"];
  const address = isObject(author) ? author["email"] : undefined;
  return typeof address === "string" && address !== "" ? { kind: "email", address } : undefined;
}
function reportLink(key, contact, name, message, details) {
  const title = `${name}: ${message}`.slice(0, 120);
  const linkOf = (body) => contact.kind === "github" ? `https://github.com/${contact.repository}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}` : `mailto:${contact.address}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  let body = details;
  while (linkOf(body).length > linkLimit && body.length > 0)
    body = `${body.slice(0, Math.floor(body.length * 0.8))}…`;
  return Button({ plain: true, key, href: linkOf(body), label: contact.kind === "github" ? "Report it on GitHub (opens your browser)" : "Email the author (opens your mail app)" });
}
function reportPrompt(name, contact, details) {
  const where = contact === undefined ? `${name} names no place to report it, so find its author from its plugin.json or its marketplace.` : contact.kind === "github" ? `Report it as an issue on https://github.com/${contact.repository}.` : `Email it to ${contact.address}.`;
  return `The ${name} mod failed. Report it to its author. ${where} First check whether it is reported already, and add to that report instead of filing a new one. Show me the report before you post it.

${details}`;
}
function clockTime(at) {
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
}

// node_modules/@cmodjs/core/runtime/hotkeys.js
async function readCombos(claude, configRoot) {
  if (configRoot === undefined)
    return new Map;
  const text = await claude.fs.read(`${configRoot}/keybindings.json`).catch(ifMissing("{}"));
  try {
    return boundCombos(JSON.parse(text));
  } catch (error) {
    claude.ui.warn("hotkeys:read", `${configRoot}/keybindings.json is not JSON, so cmod reads no combos from it: ${messageOf(error)}`);
    return new Map;
  }
}
async function createHotkeys({ name, declared, configRoot, claude, router, answerInput, report }) {
  const entries = Object.entries(declared);
  if (entries.length === 0)
    return {};
  const combos = await readCombos(claude, configRoot);
  const listeners = new Map;
  const commands = new Map;
  for (const [hotkey, { title }] of entries) {
    listeners.set(hotkey, new Set);
    claude.command.register({ name: hotkeyCommand(name, hotkey), description: title, immediate: true }).then(({ command }) => void commands.set(command, hotkey), (error) => report({ id: `hotkey:${hotkey}`, message: `The ${title} hotkey is not added`, error }));
  }
  router.add("command.run", async (e, next) => {
    const hotkey = commands.get(e.command);
    if (hotkey === undefined)
      return next(e);
    return answerInput(async () => {
      for (const listener of listeners.get(hotkey) ?? []) {
        try {
          await listener();
        } catch (error) {
          report({ id: `hotkey:${hotkey}`, message: `The ${declared[hotkey]?.title ?? hotkey} hotkey failed`, error, isCritical: true });
        }
      }
      return {};
    }, () => next(e));
  });
  return Object.fromEntries(entries.map(([hotkey, { title }]) => [
    hotkey,
    {
      title,
      combo: combos.get(hotkeyCommand(name, hotkey)),
      onPress(listener) {
        listeners.get(hotkey)?.add(listener);
        return { remove: () => void listeners.get(hotkey)?.delete(listener) };
      }
    }
  ]));
}

// node_modules/@cmodjs/core/runtime/drawing-rules.js
var oncePerKey = new Set(["Input", "Select", "Markdown", "Client", "Raster", "Image"]);
function refusal(tree, inside) {
  const seen = new Set;
  for (const { type, key } of nodesIn(tree, inside)) {
    if (!oncePerKey.has(type) || typeof key !== "string")
      continue;
    if (seen.has(`${type}\x00${key}`))
      return `${type} "${key}" is drawn twice; each takes its own key`;
    seen.add(`${type}\x00${key}`);
  }
  const [hovering] = hoversOutsideKeys(tree, inside, false);
  if (hovering === undefined)
    return;
  return `${hovering.type}${typeof hovering.key === "string" ? ` "${hovering.key}"` : ""} hover has no Box with a key around it; the nearest keyed Box is what the pointer hovers, or a scope names its group`;
}
function insideData(node) {
  if (typeof node !== "object" || node === null || Array.isArray(node))
    return;
  const { $cmodElement: type, props } = node;
  if (typeof type !== "string")
    return;
  const fields = typeof props === "object" && props !== null ? props : {};
  return { type, key: fields["key"], hover: fields["hover"], children: [fields["children"]].flat(Number.POSITIVE_INFINITY) };
}
function* nodesIn(node, inside) {
  for (const each of [node].flat(Number.POSITIVE_INFINITY)) {
    const drawn = inside(each);
    if (drawn === undefined)
      continue;
    yield drawn;
    for (const child of drawn.children)
      yield* nodesIn(child, inside);
  }
}
function* hoversOutsideKeys(node, inside, isInKeyedBox) {
  for (const each of [node].flat(Number.POSITIVE_INFINITY)) {
    const drawn = inside(each);
    if (drawn === undefined)
      continue;
    const isKeyed = isInKeyedBox || drawn.type === "Box" && typeof drawn.key === "string";
    if (typeof drawn.hover === "object" && drawn.hover !== null && !("scope" in drawn.hover) && !isKeyed)
      yield drawn;
    for (const child of drawn.children)
      yield* hoversOutsideKeys(child, inside, isKeyed);
  }
}

// node_modules/@cmodjs/core/runtime/widgets.js
var areaComponents = { abovePrompt: "AbovePrompt", belowPrompt: "PromptHint", working: "Spinner", turnEnd: "TurnDuration", dashboard: "Pane" };

// node_modules/@cmodjs/core/runtime/parts.js
function componentOf2(input) {
  if (input["turn"] !== undefined)
    return "TurnDuration";
  const area = input["area"];
  return typeof area === "string" && area in areaComponents ? areaComponents[area] : "Pane";
}
function componentsOf(inputs) {
  return [...new Set(inputs.map(componentOf2))];
}
function partOf(input) {
  const id = input["widget"] ?? input["page"];
  return typeof id === "string" ? id : undefined;
}
var layoutInputs = new Set(["columns", "isFocused", "surface"]);
function shownAs(mod, input) {
  const part = Object.entries(input).filter(([key]) => !layoutInputs.has(key)).map(([key, value]) => [key, key === "turn" && isObject(value) && isObject(value["prompt"]) ? value["prompt"]["id"] : value]);
  return `${mod}\x00${JSON.stringify(part)}`;
}
var keptDrawings = 200;
var refilledParts = 20;
function remember(kept, key, value) {
  kept.delete(key);
  kept.set(key, value);
  const [oldest] = kept.keys();
  if (kept.size > keptDrawings && oldest !== undefined)
    kept.delete(oldest);
}
function drawnParts({ claude, report, press }) {
  const drawn = new Map;
  const drawing = new Map;
  const shownBy = new Map;
  const lastGood = new Map;
  const generations = new Map;
  let forgotten = 0;
  const keyOf = (mod, cached) => `${mod}\x00${cached}`;
  const generationOf = (mod, part) => Math.max(generations.get(mod) ?? 0, part === undefined ? 0 : generations.get(keyOf(mod, part)) ?? 0);
  const toldRefusals = new Set;
  const asked = new Map;
  const unanswered = new Set;
  const draw = (mod, cached, input, name, isRefill) => {
    const key = keyOf(mod, cached);
    const part = partOf(input);
    const shown = shownAs(mod, input);
    remember(shownBy, key, shown);
    remember(asked, key, { mod, cached, input, name });
    const generation = generationOf(mod, part);
    if (drawn.get(key)?.generation === generation)
      return;
    const keep = (data, failure, isInstalling = false) => {
      const before = drawn.get(key);
      const isChanged = before === undefined || before.failure !== failure || JSON.stringify(before.data?.tree) !== JSON.stringify(data?.tree);
      const rule = data === null ? undefined : refusal(data.tree, insideData);
      const told = `${mod}\x00${part ?? ""}\x00${rule}`;
      if (rule !== undefined && !toldRefusals.has(told)) {
        toldRefusals.add(told);
        report(`refused:${mod}/${part ?? "markdown"}`, `${name} drew what Claude Code refuses`, new Error(rule));
      }
      remember(drawn, key, { data, ...failure === undefined ? {} : { failure }, ...rule === undefined ? {} : { refusal: rule }, ...isInstalling ? { isInstalling: true } : {}, generation });
      if (data !== null && rule === undefined)
        remember(lastGood, shown, data);
      if (generationOf(mod, part) !== generation)
        claude.ui.invalidate("ui.render");
      return isChanged;
    };
    const pending = drawing.get(key) ?? claude.cmod.call({ to: mod, method: partMethods.draw, input }).then((data) => (unanswered.delete(key), keep(data ?? null)), (error) => {
      if (isStillInstalling(mod, error))
        return keep(drawn.get(key)?.data ?? null, undefined, true);
      if (isRefill && isUnanswered(error))
        return true;
      if (!isUnanswered(error)) {
        report(`draw:${mod}`, `${name} drew nothing`, error);
        return keep(drawn.get(key)?.data ?? null, messageOf(error));
      }
      if (!unanswered.has(key))
        report(`draw:${mod}`, `${name} drew nothing`, error);
      unanswered.add(key);
      return false;
    }).finally(() => drawing.delete(key));
    drawing.set(key, pending);
    return pending;
  };
  const fill = (mod, cached, input, name) => draw(mod, cached, input, name, false);
  return {
    fill,
    element(mod, cached, keyPrefix, name, reportId) {
      const key = keyOf(mod, cached);
      const entry = drawn.get(key);
      const shown = shownBy.get(key) ?? "";
      if (entry !== undefined)
        remember(drawn, key, entry);
      const data = entry !== undefined && entry.data !== null && entry.refusal === undefined ? entry.data : lastGood.get(shown);
      if (data === undefined)
        return;
      remember(lastGood, shown, data);
      if (data.tree === null)
        return null;
      try {
        return elementOf(data.tree, keyPrefix, (handler, args) => press(mod, { draw: data.draw, handler, args }));
      } catch (error) {
        report(reportId, `${name} could not draw`, error);
        return;
      }
    },
    failure(mod, cached) {
      return drawn.get(keyOf(mod, cached))?.failure;
    },
    emptyReason(mod, cached) {
      const key = keyOf(mod, cached);
      const entry = drawn.get(key);
      if (entry === undefined)
        return { kind: unanswered.has(key) ? "failed" : "waiting" };
      if (entry.failure !== undefined)
        return { kind: "failed" };
      if (entry.refusal !== undefined)
        return { kind: "refused", rule: entry.refusal };
      if (entry.isInstalling === true && entry.data === null)
        return { kind: "installing" };
      return entry.data?.tree === null ? { kind: "null" } : { kind: "waiting" };
    },
    forget(mod, ids) {
      forgotten += 1;
      for (const key of ids?.map((id) => keyOf(mod, id)) ?? [mod])
        generations.set(key, forgotten);
    },
    async refill(mod) {
      const stale = [...asked].filter(([key, each]) => each.mod === mod && drawn.get(key)?.generation !== generationOf(mod, partOf(each.input))).map(([, each]) => each);
      if (stale.length === 0)
        return [];
      if (stale.some(({ input }) => ("markdown" in input)))
        return "everything";
      if (stale.some(({ input }) => input["turn"] !== undefined) || stale.length > refilledParts)
        return componentsOf(stale.map(({ input }) => input));
      await new Promise((resolve) => claude.clock.after(0, resolve));
      const changes = await Promise.all(stale.map(({ cached, input, name }) => draw(mod, cached, input, name, true) ?? false));
      return componentsOf(stale.filter((_, index) => changes[index] === true).map(({ input }) => input));
    }
  };
}

// node_modules/@cmodjs/core/runtime/watches.js
import { picomatch } from "./cmod-vendor.js";

// node_modules/@cmodjs/core/runtime/watched-files.js
function isUnder(path, root) {
  return path === root || path.startsWith(root === "/" ? "/" : `${root}/`);
}

// node_modules/@cmodjs/core/runtime/watches.js
function createWatches(files, report) {
  return {
    add(paths, listener) {
      const watched = paths.map((path) => {
        const scanned = picomatch.scan(path);
        if (!scanned.isGlob)
          return { root: path, isMatch: (changed) => isUnder(changed, path) };
        const isMatch = picomatch(path, { dot: true });
        return { root: scanned.base === "" ? "/" : scanned.base, isMatch: (changed) => isMatch(changed) };
      });
      const roots = [...new Set(watched.map(({ root }) => root))];
      const heard = (change) => {
        if ("error" in change) {
          subscription.remove();
          report({ id: "fs:onChange", message: "Could not read the files fs.onChange watches", error: new Error(change.error) });
          return;
        }
        if (roots.find((root) => watched.some((each) => each.root === root && each.isMatch(change.path))) !== change.root)
          return;
        Promise.resolve().then(() => listener({ path: change.path, type: change.type })).catch((error) => report({ id: "fs:onChange", message: "The fs.onChange listener failed", error }));
      };
      const listened = roots.map((root) => files().onChange({ root }, heard));
      const subscription = { remove: () => listened.forEach((each) => each.remove()) };
      return subscription;
    }
  };
}

// node_modules/@cmodjs/core/ui/palette.js
var themePalette = {
  foreground: "text",
  background: "inverseText",
  mutedForeground: "inactive",
  border: "subtle",
  input: "promptBorder",
  primary: "claude",
  accent: "userMessageBackground",
  info: "suggestion",
  success: "success",
  warning: "warning",
  destructive: "error"
};
var ansiPalettes = {
  "dark-ansi": { ...themePalette, mutedForeground: "ansi:whiteBright", input: "ansi:white", border: "ansi:blackBright" },
  "light-ansi": { ...themePalette, mutedForeground: "ansi:black", input: "ansi:blackBright", border: "ansi:white" }
};
function paletteOf(theme) {
  return ansiPalettes[theme] ?? themePalette;
}

// node_modules/@cmodjs/core/ui/components.js
var palette = () => paletteOf(drawnIn().theme);
var toneTokens = { info: "info", success: "success", warning: "warning", critical: "destructive" };
var textOf2 = (tone) => tone === "neutral" ? { dimColor: true } : { color: palette()[toneTokens[tone]] };
var Tabs = hostComponent("Tabs", ({ tabs, selected, onSelect, children }) => ({
  key: "",
  tabs: tabs.map(({ key, label, hotkey }) => ({ key, label, ...hotkey === undefined ? {} : { hotkey }, isSelected: key === selected, onSelect: () => onSelect(key) })),
  ...children === undefined ? {} : { children }
}), ({ key: prefix, tabs, children }) => {
  const row = tabs.map(({ key, label, hotkey, isSelected, onSelect }) => isSelected ? Text({ children: [...hotkey === undefined ? [] : [Text({ color: palette().primary, children: hotkey }), ": "], Text({ bold: true, underline: true, children: label })] }) : Button({ plain: true, dimColor: true, key: `${prefix}tab:${key}`, ...hotkey === undefined ? {} : { hotkey }, label, onPress: onSelect }));
  return Box({ flexDirection: "column", gap: 1, children: [Box({ gap: 3, children: row }), children] });
});
var Split = hostComponent("Split", ({ children }) => ({ children }), ({ children }) => {
  const width = `${Math.floor(100 / Math.max(children.length, 1))}%`;
  return Box({ gap: 1, children: children.map((child) => Box({ width, children: child })) });
});
var Panel = hostComponent("Panel", ({ title, description, actions, children }) => ({ title, ...description === undefined ? {} : { description }, ...actions === undefined ? {} : { actions }, ...children === undefined ? {} : { children } }), ({ title, description, actions, children }) => {
  const header = description === undefined && actions === undefined ? [] : [Box({ justifyContent: "space-between", columnGap: 2, flexWrap: "wrap", children: [Text({ dimColor: true, wrap: "wrap", children: description ?? "" }), ...actions === undefined ? [] : [Box({ gap: 2, flexShrink: 0, children: actions })]] })];
  return Box({
    flexDirection: "column",
    flexGrow: 1,
    children: [
      Box({ flexDirection: "column", flexGrow: 1, gap: header.length === 0 ? 0 : 1, minWidth: [...title].length + 6, borderStyle: "round", borderColor: palette().border, paddingX: 1, children: [...header, children] }),
      Box({ position: "absolute", top: 0, left: 2, children: Text({ bold: true, wrap: "truncate-end", children: ` ${title} ` }) })
    ]
  });
});
var Toggle = hostComponent("Toggle", ({ label, checked, onChange }) => ({ key: "", label, checked, onToggle: () => onChange(!checked) }), ({ key, label, checked, onToggle }) => Button({ plain: true, key: `${key}toggle:${label}`, label: `${checked ? "[x]" : "[ ]"} ${label}`, onPress: onToggle }));
var cardColumns = 36;
function card(text, isShown) {
  return Box({
    position: "absolute",
    bottom: 1,
    left: 0,
    width: Math.min(text.length + 2, cardColumns),
    ...isShown ? {} : { display: "none", hover: { display: "flex" } },
    backgroundColor: palette().foreground,
    paddingX: 1,
    children: Text({ color: palette().background, wrap: "wrap", children: text })
  });
}
var Tooltip = hostComponent("Tooltip", ({ text, children }) => ({ key: "", text, ...children === undefined ? {} : { children } }), ({ key, text, children }) => Box({ key: `${key}tooltip:${text}`, children: [children, card(text, false)] }));
var Help = hostComponent("Help", ({ text, isOpen, onOpenChange }) => ({ key: "", text, isOpen, onToggle: () => onOpenChange(!isOpen) }), ({ key, text, isOpen, onToggle }) => Box({ key: `${key}help:${text}`, children: [Button({ plain: true, key: `${key}help-button:${text}`, label: "?", onPress: onToggle }), card(text, isOpen)] }));
var Dialog = hostComponent("Dialog", ({ title, children, actions }) => ({ title, actions, ...children === undefined ? {} : { children } }), ({ title, children, actions }) => Box({ flexDirection: "column", gap: 1, paddingX: 1, children: [Text({ bold: true, children: title }), children, Box({ gap: 2, children: actions })] }));
var Pagination = hostComponent("Pagination", ({ page, pages, onPage }) => ({
  page,
  pages,
  ...page > 1 ? { onPrevious: () => onPage(page - 1) } : {},
  ...page < pages ? { onNext: () => onPage(page + 1) } : {}
}), ({ page, pages, onPrevious, onNext }) => Box({
  gap: 2,
  children: [
    onPrevious === undefined ? Text({ dimColor: true, children: "p: Previous" }) : Button({ plain: true, hotkey: "p", label: "Previous", onPress: onPrevious }),
    Text({ dimColor: true, children: `${page} of ${pages}` }),
    onNext === undefined ? Text({ dimColor: true, children: "n: Next" }) : Button({ plain: true, hotkey: "n", label: "Next", onPress: onNext })
  ]
}));
var eighths = ["", "▏", "▎", "▍", "▌", "▋", "▊", "▉"];
var roundedLeft = "";
var roundedRight = "";
function filledSections(sections) {
  let reached = 0;
  return sections.map((section) => {
    const filled = Math.min(Math.max(section.value, 0), 100 - reached);
    reached += filled;
    return { ...section, value: filled };
  });
}
var Progress = hostComponent("Progress", ({ width = 24, label, buffer, ...given }) => {
  const sections = "sections" in given ? filledSections(given.sections) : given.tone === undefined ? undefined : filledSections([given]);
  const value = sections === undefined && "value" in given ? Math.min(Math.max(given.value, 0), 100) : (sections ?? []).reduce((sum, each) => sum + each.value, 0);
  const buffered = buffer === undefined ? undefined : Math.min(Math.max(buffer, value), 100);
  return { value, width, ...label === undefined ? {} : { label }, ...sections === undefined ? {} : { sections }, ...buffered === undefined || buffered === value ? {} : { buffer: buffered } };
}, ({ value, width, sections, buffer }) => {
  const isRounded = drawnIn().hasNerdFont && width > 2;
  const colors = palette();
  const cells = isRounded ? width - 2 : width;
  const units = cells * eighths.length;
  let reached = 0;
  const ends = (sections ?? [{ value }]).map((section) => {
    reached += section.value;
    return { end: Math.round(reached / 100 * units), color: "color" in section ? section.color : section.tone === undefined ? colors.primary : section.tone === "neutral" ? colors.mutedForeground : colors[toneTokens[section.tone]] };
  });
  const buffered = Math.round((buffer ?? 0) / 100 * units);
  const colorAt = (unit) => ends.find(({ end }) => unit < end)?.color ?? (unit < buffered ? colors.input : colors.border);
  const drawn = [];
  for (let cell = 0;cell < cells; cell++) {
    const from = cell * eighths.length;
    const left = colorAt(from);
    const right = colorAt(from + eighths.length - 1);
    let edge = 1;
    while (edge < eighths.length && colorAt(from + edge) === left)
      edge++;
    drawn.push(left === right ? { color: left, children: "█" } : { color: left, backgroundColor: right, children: eighths[edge] ?? "█" });
  }
  const capped = isRounded ? [{ color: colorAt(0), children: roundedLeft }, ...drawn, { color: colorAt(units - 1), children: roundedRight }] : drawn;
  return Text({ children: runsOf(capped).map((run) => Text(run)) });
});
function runsOf(cells) {
  const runs = [];
  for (const cell of cells) {
    const last = runs.at(-1);
    if (last !== undefined && last.color === cell.color && last.backgroundColor === cell.backgroundColor && last.children !== roundedLeft && cell.children !== roundedRight)
      last.children += cell.children;
    else
      runs.push({ ...cell });
  }
  return runs;
}
var List = hostComponent("List", ({ label, children }) => ({ label, ...children === undefined ? {} : { children } }), ({ children }) => Box({ flexDirection: "column", children }));
var statusOf = (tone) => tone === undefined ? [] : [tone === "off" ? Text({ dimColor: true, children: "○ " }) : Text({ ...textOf2(tone), children: "● " })];
function treeRow({ key, label, description, leading, trailing, tone, isSelected, depth = 0, isOpen, onToggle, onPress }) {
  const opener = isOpen !== undefined && onToggle !== undefined ? Button({ plain: true, key: `${key}:toggle`, onPress: onToggle, children: Text({ dimColor: true, children: isOpen ? "▾" : "▸" }) }) : Text({ children: " " });
  const shown = Text({ wrap: "truncate-end", ...isSelected === true ? { bold: true } : {}, children: [...statusOf(tone), ...leading === undefined ? [] : [Text({ dimColor: true, children: `${leading} ` })], label] });
  const row = Box({ columnGap: 1, minWidth: 0, children: [opener, onPress === undefined ? shown : Button({ plain: true, key, onPress, children: shown })] });
  const end = [...description === undefined ? [] : [Text({ dimColor: true, children: description })], ...trailing === undefined ? [] : [trailing]];
  if (end.length === 0)
    return Box({ paddingLeft: depth * 2, children: row });
  return Box({ width: "100%", paddingLeft: depth * 2, columnGap: 1, justifyContent: "space-between", children: [row, Box({ flexShrink: 0, columnGap: 1, children: end })] });
}
var ListItem = hostComponent("ListItem", ({ onOpenChange, ...props }) => ({ ...props, ...onOpenChange === undefined || props.isOpen === undefined ? {} : { onToggle: () => onOpenChange(props.isOpen !== true) } }), (props) => {
  const { key, label, description, leading, trailing, tone, isSelected, depth, onPress } = props;
  if (depth !== undefined)
    return treeRow(props);
  const shown = [...statusOf(tone), ...leading === undefined ? [] : [Text({ dimColor: true, children: `${leading} ` })], label, ...description === undefined ? [] : [Text({ dimColor: true, children: ` ${description}` })], ...trailing === undefined ? [] : [" ", trailing]];
  if (isSelected === true || onPress === undefined)
    return Box({ ...isSelected === true ? { backgroundColor: palette().accent } : {}, paddingX: 1, children: Text({ wrap: "truncate-end", ...isSelected === true ? { bold: true } : {}, children: shown }) });
  return Box({ paddingX: 1, children: Button({ plain: true, dimColor: true, key, onPress, children: shown }) });
});
var pillCaps = { start: "", end: "" };
var fillOf = ({ tone, color }) => color ?? (tone === undefined || tone === "neutral" ? palette().mutedForeground : palette()[toneTokens[tone]]);
var Badge = hostComponent("Badge", (given) => ("color" in given) ? { color: given.color, children: given.children } : { tone: given.tone ?? "neutral", children: given.children }, (badge) => {
  const fill = fillOf(badge);
  const body = { backgroundColor: fill, color: palette().background, bold: true };
  if (!drawnIn().hasNerdFont)
    return Text({ ...body, children: [" ", badge.children, " "] });
  return Text({ children: [Text({ color: fill, children: pillCaps.start }), Text({ ...body, children: badge.children }), Text({ color: fill, children: pillCaps.end })] });
});
var wordsOf = (children) => {
  const all = [children].flat(Infinity).filter((each) => each !== null && each !== undefined && typeof each !== "boolean");
  return all.every((each) => typeof each === "string" || typeof each === "number") ? all.join("") : undefined;
};
var Banner = hostComponent("Banner", ({ tone = "info", title, children, actions }) => ({ tone, ...title === undefined ? {} : { title }, ...children === undefined ? {} : { children }, ...actions === undefined ? {} : { actions } }), ({ tone, title, children, actions }) => Box({
  flexDirection: "column",
  children: [
    ...title === undefined ? [] : [Text({ ...textOf2(tone), bold: true, wrap: "wrap", children: title })],
    ...children === undefined ? [] : [wordsOf(children) === undefined ? children : Text({ ...title === undefined ? textOf2(tone) : {}, wrap: "wrap", children: wordsOf(children) })],
    ...actions === undefined ? [] : [Box({ gap: 2, flexShrink: 0, children: actions })]
  ]
}));

// node_modules/@cmodjs/core/runtime/lifecycle.js
var listenMethods = [conversationMethods.subscribe, conversationMethods.watchBefore];
var answeredAtOnce = [...listenMethods, partMethods.draw];
var announcedKey = "cmod:announced";
var cmodUpdatedKey = "cmod:cmod-updated-for";
var installId = "cmod:install";
var askingId = "cmod:asking";
var recordId = "cmod:record";
var downloadId = "cmod:download";
var installRetrySeconds = [2, 4, 8, 16, 32, 64, 128];
var cmodCheckMs = 1000;
var recordCheckMs = 1000;
var drawsPerMs = 1000;
var cmodWaitMs = 60000;
var cmodSlowCheckMs = 1e4;
var startHoldMs = hookMs / 2;
var parentAskMs = 60000;
var parentRetryMs = 1000;
var stallTicks = 3;
var stallMs = 60000;
var settingsLoadMs = 500;
var shellTools = ["Bash", "PowerShell"];
var factsMs = 2000;
async function roundsBarEnds(claude) {
  const path = preferencesPath(await cmodStore(claude));
  const text = await claude.fs.read(path).catch(ifMissing(undefined));
  return parsePreferences(text === undefined ? undefined : JSON.parse(text), path).roundsBarEnds;
}
function followDrawnIn(claude, name) {
  let facts = { hasNerdFont: false, theme: "dark" };
  let isNerdFont;
  let readAt = Number.NEGATIVE_INFINITY;
  let isReading = false;
  const read = async (now) => {
    readAt = now;
    isNerdFont ??= claude.env.terminal().then(isNerdFontTerminal);
    const [rounds, rows, isKnown] = await Promise.all([
      roundsBarEnds(claude).catch((error) => (claude.ui.warn("preferences:read", `${name} rounds its bars only in a terminal it knows: ${messageOf(error)}`), false)),
      claude.config.list().catch((error) => (claude.ui.warn("config:read", `${name} draws for a theme with full color: ${messageOf(error)}`), [])),
      isNerdFont
    ]);
    const theme = rows.find((row) => row.key === "theme")?.value;
    const next = { hasNerdFont: rounds || isKnown, theme: typeof theme === "string" ? theme : "dark" };
    const isChanged = next.hasNerdFont !== facts.hasNerdFont || next.theme !== facts.theme;
    facts = next;
    return isChanged;
  };
  return {
    facts: () => facts,
    read: async () => void await read(await claude.clock.now()),
    drawn: () => {
      if (isReading)
        return;
      isReading = true;
      claude.clock.now().then((now) => now - readAt >= factsMs && read(now)).then((isChanged) => isChanged && claude.ui.invalidate("ui.render")).finally(() => void (isReading = false));
    }
  };
}
async function readPlugin(claude) {
  const { name, root } = claude.plugin;
  const read = (path) => claude.fs.read(path).catch(ifMissing(undefined));
  const [manifest, packageJson, store] = await Promise.all([readJson(read, `${root}/.claude-plugin/plugin.json`), readJson(read, `${root}/package.json`), cmodStore(claude)]);
  const version = isObject(manifest) && typeof manifest["version"] === "string" ? manifest["version"] : undefined;
  const steps = readSteps(packageJson) ?? {};
  if (name === cmodPluginName) {
    const installed = await newestCmodVersion(claude);
    return { name, root, version, store, steps, isInstalled: version !== undefined && installed !== undefined && isAtLeast(installed, version), shouldRecord: false };
  }
  const plugin = { name, root, version, store, steps };
  const record = await readRecord(read, store, name);
  if (Object.keys(steps).length === 0)
    return { ...plugin, isInstalled: true, shouldRecord: record?.version !== version };
  const readStepFile = async (path) => (await claude.fs.stat(path).catch(ifMissing(undefined)))?.kind === "file" ? claude.fs.read(path) : undefined;
  const scripts = await scriptsSha256(steps, {
    read: (path) => readStepFile(`${root}/${path}`),
    list: (folder) => filesBelow(claude, `${root}/${folder}`)
  });
  if (version === undefined || record?.scriptsSha256 !== scripts)
    return { ...plugin, isInstalled: false, shouldRecord: false };
  const isInstalled = record.version === version || record.root === root;
  const modifiedMs = await programModifiedMs(async (path) => (await claude.fs.stat(path).catch(ifMissing(undefined)))?.mtimeMs, store, record);
  return { ...plugin, isInstalled, shouldRecord: isInstalled && (record.version !== version || isProgramNewer(record, modifiedMs)) };
}
async function filesBelow(claude, folder) {
  const entries = await claude.fs.list(folder);
  const paths = await Promise.all(entries.map(async ({ name, kind, isLink }) => {
    if (kind === "file" || isLink)
      return [name];
    if (kind === "dir")
      return (await filesBelow(claude, `${folder}/${name}`)).map((path) => `${name}/${path}`);
    return [];
  }));
  return paths.flat();
}
async function readJson(read, path) {
  const text = await read(path);
  if (text === undefined)
    return;
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${path} is not JSON (${messageOf(error)}). Fix it, then press Retry.`);
  }
}
function createLifecycle(definition, permissionRoutes = () => {
  return;
}, options = {}, asksPerson = true, serveCmodPlugin) {
  let router = createRouter();
  let startingRouter;
  let phase = "starting";
  let runtime;
  let programs;
  let plugin;
  let activation;
  let mod;
  const openSettings = async () => {
    await claude().cmod.call({ to: cmodPluginName, method: partMethods.changed, input: { requests: [{ settings: true }], isAsked: true } });
  };
  let imports;
  let raise;
  let settingsLoaded;
  let told;
  let markdownIn;
  let failure;
  let pluginOptions = options;
  let drawCount = 0;
  const nextDraw = () => drawCount += 1;
  const installer = createInstaller(definition.name, () => claude(), {
    show: (open, next) => {
      if (phase !== "active")
        runtime?.toaster.toast.dismiss(installId);
      runtime?.toaster.toast.info("Finish setting up", { id: askingId, description: next, duration: Infinity, action: { label: "Continue", onClick: open } });
    },
    hide: () => runtime?.toaster.toast.dismiss(askingId)
  }, nextDraw);
  let shouldRecord = false;
  let recording;
  let missedSessionStart;
  let hasHeardSessionStart = false;
  const heldListens = new Map;
  let settleStart = () => {
    return;
  };
  const startSettled = new Promise((resolve) => settleStart = resolve);
  let installSettled;
  let settleInstall = () => {
    return;
  };
  const whenInstalled = () => phase === "installing" || phase === "waiting" ? installSettled ??= new Promise((resolve) => {
    settleInstall = () => {
      installSettled = undefined;
      resolve();
    };
  }) : undefined;
  const claude = () => {
    if (runtime === undefined)
      throw new Error(`${definition.name}: the lifecycle has not started. registerMod(addHook, mod, options) starts it at session.start.`);
    return runtime.claude;
  };
  const installing = (description) => runtime?.toaster.toast.loading("Installing", { id: installId, ...description === undefined ? {} : { description } });
  const toastFailure = (shown) => runtime?.toaster.fail(shown);
  const fail = (reason, fix, retry, error) => {
    phase = "failed";
    settleInstall();
    failure ??= new Error(`${definition.name}: ${reason}${/[.!?]$/.test(reason) ? "" : "."}${fix === undefined ? "" : ` ${fix}`}`, { cause: error });
    const again = retry === undefined ? {} : { retry: () => (failure = undefined, stopRetrying(), retry().catch(report)) };
    toastFailure({ id: installId, message: reason, ...fix === undefined ? {} : { description: fix }, ...error === undefined ? {} : { error }, ...again, isCritical: true });
    watchRecord();
  };
  const notSetUp = () => {
    const why = failure === undefined ? "" : messageOf(failure);
    const own = `${definition.name}: `;
    return why === "" ? `${definition.name} is not set up.` : `${definition.name} is not set up: ${why.startsWith(own) ? why.slice(own.length) : why}`;
  };
  const installAgain = () => install();
  const updateAgain = () => claude().store.delete(cmodUpdatedKey).then(installAgain);
  let retrying;
  const retryLater = (next) => {
    const seconds = installRetrySeconds[Math.min(next.tries, installRetrySeconds.length - 1)];
    retrying?.timer.cancel();
    retrying = { ...next, tries: next.tries + 1, timer: claude().clock.after(seconds * 1000, () => void retryInBackground().catch(report)) };
    fail(next.reason, `Trying again in ${seconds} s.`, installAgain);
  };
  const stopRetrying = () => {
    retrying?.timer.cancel();
    retrying = undefined;
  };
  const failInstall = (reason, when) => {
    if (when === undefined) {
      stopRetrying();
      return fail(reason, undefined, installAgain);
    }
    retryLater({ when, tries: retrying?.when === when ? retrying.tries : 0, reason });
  };
  const retryInBackground = async () => {
    if (phase !== "failed" || retrying === undefined)
      return;
    if (await recover()) {
      stopRetrying();
      return whenActive();
    }
    await install(true);
    await whenActive();
  };
  const finish = async () => {
    await programs?.refresh();
    phase = "ready";
    activation ??= new Promise((resolve) => claude().clock.after(0, () => resolve(activate().catch(report))));
    settleInstall();
    claude().ui.invalidate("ui.render");
  };
  const recordThroughCmod = async () => {
    if (plugin === undefined || await newestCmodVersion(claude()) === undefined)
      return;
    let failed;
    const { code, lastError } = await readLines(claude().process.spawn({ argv: ["cmod", "setup", plugin.root, "--events"], env: { CLAUDE_CODE_SESSION_ID: await claude().session.id() } }), (text) => {
      const event = parseEvent(text);
      if (event.type === "done")
        shouldRecord = false;
      if (event.type === "failed")
        failed = event.message;
    });
    if (!shouldRecord) {
      runtime?.toaster.toast.dismiss(recordId);
      return programs?.refresh();
    }
    if (failed !== undefined)
      return void toastFailure({ id: recordId, message: failed, retry: record, isCritical: true });
    throw new Error(`cmod setup ${formatExit(code, lastError)}`);
  };
  const isInstalledCopy = async () => {
    await recording;
    if (plugin === undefined || plugin.name === cmodPluginName)
      return true;
    const recorded = await readRecord((path) => claude().fs.read(path).catch(ifMissing(undefined)), plugin.store, plugin.name);
    return recorded === undefined || recorded.root === plugin.root;
  };
  const record = () => {
    recording ??= recordThroughCmod().catch((error) => claude().ui.warn("record", `${definition.name} has no cmod record yet: ${messageOf(error)}`)).finally(() => {
      recording = undefined;
    });
  };
  const saveOption = async (key, text) => {
    const option = definition.options?.[key];
    if (option === undefined || plugin === undefined)
      return `${definition.name} has no option ${key}.`;
    const value = option.type === "number" ? Number(text) : option.type === "toggle" ? text.trim() === "true" : option.type === "list" ? text.split(",").map((item) => item.trim()).filter((item) => item !== "") : text;
    const misfit = option.type === "toggle" && !["true", "false"].includes(text.trim()) ? "takes true or false" : fitsOption(option, value);
    if (misfit !== undefined)
      return `${option.title} ${misfit}.`;
    const saved = await claude().process.run(["cmod", "options", "set", plugin.name, key, Array.isArray(value) ? value.join(",") : String(value)]);
    return saved.exitCode === 0 ? undefined : cmodError(saved.stderr, "options") || `cmod options set ${formatExit(saved.exitCode, "")}.`;
  };
  const askOptions = async (missing) => {
    if (!asksPerson || plugin === undefined || (await claude().session.surfaces()).length === 0)
      return false;
    const declared = definition.options ?? {};
    const asked = missing.keys.flatMap((key) => {
      const option = declared[key];
      return option === undefined ? [] : [[key, option]];
    });
    if (!await installer.options(asked, saveOption))
      return false;
    const prefix = `${plugin.name}.`;
    const rows = await claude().config.list();
    pluginOptions = { ...pluginOptions, ...Object.fromEntries(rows.filter((row) => row.key.startsWith(prefix)).map((row) => [row.key.slice(prefix.length), row.value])) };
    return true;
  };
  const isStepDone = async (active, step) => {
    try {
      return await step.isDone(active);
    } catch (error) {
      toastFailure({ id: `step:${step.title}`, message: `The ${step.title} step's isDone failed`, error });
      return;
    }
  };
  const pendingSteps = async (active) => {
    const pending = [];
    for (const step of definition.installer ?? [])
      if (await isStepDone(active, step) !== true)
        pending.push(step.title);
    return pending;
  };
  const runSteps = async (active) => {
    const steps = asksPerson ? definition.installer ?? [] : [];
    try {
      for (const [index, step] of steps.entries()) {
        const isDone = await isStepDone(active, step);
        if (isDone === undefined)
          break;
        if (isDone)
          continue;
        const isAnswered = (await claude().session.surfaces()).length > 0 && await installer.step(active, step, index + 1, steps.length);
        if (!isAnswered) {
          runtime?.toaster.toast.warning(steps.length - index === 1 ? "Needs one more step" : `Needs ${steps.length - index} more steps`, {
            id: "cmod:steps",
            description: `Starting with ${step.title}.`,
            duration: Infinity,
            action: { label: "Finish", onClick: () => runSteps(active) }
          });
          break;
        }
      }
    } finally {
      await installer.close();
    }
  };
  const activate = async () => {
    if (runtime === undefined || plugin === undefined)
      return;
    const activeRouter = createRouter();
    startingRouter = activeRouter;
    const active = await createMod(definition, { ...runtime, router: activeRouter, dataFolder: dataFolder(plugin.store, plugin.name), store: plugin.store, permissionRoutes, options: pluginOptions, nextDraw, installer, serveCmodPlugin, isInstalledCopy }).catch(async (error) => {
      if (error instanceof MissingOptions && await askOptions(error))
        return;
      await installer.close();
      fail(messageOf(error), error instanceof MissingOptions ? `Retry asks for ${error.keys.length === 1 ? "it" : "them"}.` : undefined, begin, error);
      throw error;
    }).finally(() => {
      startingRouter = undefined;
    });
    if (active === undefined)
      return activate();
    const { added } = active;
    mod = active.mod;
    imports = active.imports;
    raise = active.raise;
    settingsLoaded = active.settingsLoaded;
    told = active.area.told;
    markdownIn = active.area.markdownIn;
    router = activeRouter;
    phase = "active";
    stopWatchingRecord();
    const held = [...heldListens.values()];
    heldListens.clear();
    for (const call of held) {
      const failed = (error) => void toastFailure({ id: `listens:${String(call.caller)}`, message: `${String(call.caller)} hears nothing from this session`, error });
      activeRouter.dispatch("cmod.call", call, async () => ({ deny: noMethod(definition.name, call.method) })).then((answer) => ("deny" in answer) ? failed(new Error(answer.deny)) : undefined, failed);
    }
    runtime.claude.ui.invalidate("ui.render");
    runSteps(active.mod).catch((error) => toastFailure({ id: "cmod:steps", message: "Its installer stopped", error, isCritical: true }));
    const missed = missedSessionStart;
    missedSessionStart = undefined;
    if (missed !== undefined)
      replaySessionStart(missed);
    announce(runtime, plugin, added).catch((error) => toastFailure({ id: installId, message: "Could not say what it installed", error }));
  };
  const announce = async ({ claude: engine, toaster }, installed, added) => {
    if (await engine.store.get(announcedKey) !== undefined)
      return toaster.toast.dismiss(installId);
    await engine.store.set(announcedKey, { version: installed.version ?? "" });
    const { message, ...options } = await announcementOf(engine, installed, added, openSettings);
    toaster.toast.success(message, { id: installId, duration: announcementMs, ...options });
  };
  const replaySessionStart = async (e) => {
    hasHeardSessionStart = true;
    const answer = await router.dispatch("classic.SessionStart", e, async () => ({})).catch((error) => {
      toastFailure({ id: "classic.SessionStart", message: "The SessionStart hook failed", error });
      return {};
    });
    const { additionalContext, ...unread } = answer;
    for (const text of additionalContext ?? []) {
      const added = await claude().session.append({ message: { type: "user", content: [{ type: "text", text }] } });
      if (added.deny !== undefined)
        claude().ui.warn("session-start:note", `${definition.name}: Claude Code refused its SessionStart note: ${added.deny}`);
    }
    if (Object.keys(unread).length > 0) {
      claude().ui.warn("session-start:late", `${definition.name} started after Claude Code's SessionStart, so Claude Code did not read ${Object.keys(unread).join(", ")} from its SessionStart hooks.`);
    }
  };
  const install = async (isQuiet = false) => {
    if (plugin === undefined)
      return;
    phase = "installing";
    if (plugin.name === cmodPluginName) {
      download(plugin.root);
      return finish();
    }
    const found = await newestCmodVersion(claude());
    if (!fits(found))
      return waitForcmod(found);
    if (!isQuiet)
      installing();
    let outcome;
    let retries;
    const { code, lastError } = await readLines(claude().process.spawn({ argv: ["cmod", "setup", plugin.root, "--events"], env: { CLAUDE_CODE_SESSION_ID: await claude().session.id() } }), (text) => {
      const event = parseEvent(text);
      if (event.type === "progress" && !isQuiet)
        installing(progressOf(event));
      if (event.type === "retries")
        retries = event.when;
      if (event.type === "done" || event.type === "failed")
        outcome = event;
    });
    if (outcome?.type === "done") {
      stopRetrying();
      return finish();
    }
    return failInstall(outcome?.type === "failed" ? outcome.message : `cmod setup ${formatExit(code, lastError)}`, retries);
  };
  const fits = (found) => found !== undefined && isAtLeast(found, oldestCmodVersion);
  const waitForcmod = (found) => {
    phase = "waiting";
    installing("Waiting for cmod");
    let latest = found;
    let check;
    const stop = () => {
      timer.cancel();
      longWait.cancel();
    };
    const poll = (ms) => claude().clock.every(ms, () => {
      check ??= newestCmodVersion(claude()).then((version) => {
        check = undefined;
        latest = version;
        if (!fits(version))
          return;
        stop();
        return install();
      }).catch((error) => {
        stop();
        report(error);
      });
    });
    let timer = poll(cmodCheckMs);
    const longWait = claude().clock.after(cmodWaitMs, () => {
      timer.cancel();
      timer = poll(cmodSlowCheckMs);
      if (latest === undefined)
        return installing("Still waiting for cmod to download cmod. See cmod's own line.");
      const found = latest;
      const tried = `${found} to ${oldestCmodVersion}`;
      return claude().store.get(cmodUpdatedKey).then(async (updated) => {
        if (updated === tried) {
          stop();
          return fail(`${definition.name} needs cmod ${oldestCmodVersion} or later, and the newest cmod is ${found}.`, undefined, updateAgain);
        }
        await claude().store.set(cmodUpdatedKey, tried);
        installing(`${definition.name} needs cmod ${oldestCmodVersion} or later, and this computer has cmod ${found}, so cmod is updating itself.`);
        const { code, lastError } = await readLines(claude().process.spawn({ argv: ["cmod", "update", "cmod"] }), () => {
          return;
        });
        if (code === 0)
          return;
        stop();
        fail(`${definition.name} needs cmod ${oldestCmodVersion} or later, and updating cmod ${found} ${formatExit(code, lastError)}`, undefined, updateAgain);
      }).catch(report);
    });
  };
  const download = (root) => {
    const downloading = (description) => runtime?.toaster.toast.loading("Downloading the cmod program", { id: downloadId, ...description === undefined ? {} : { description } });
    downloading();
    const downloaded = readLines(claude().process.spawn({ argv: ["sh", "-c", "./setup/bootstrap.sh"], cwd: root }), (text) => {
      const event = parseEvent(text);
      if (event.type === "progress")
        downloading(progressOf(event));
    }).then(({ code, lastError }) => {
      if (code !== 0)
        throw new Error(`bootstrap ${formatExit(code, lastError)}`);
    });
    programs?.waitFor(downloaded);
    downloaded.then(() => runtime?.toaster.toast.dismiss(downloadId), (error) => toastFailure({ id: downloadId, message: messageOf(error), retry: async () => download(root), isCritical: true }));
  };
  const begin = async () => {
    if (readStarted === undefined)
      return;
    const started = await readStarted(claude());
    plugin = started;
    recordMs = await stampOf(recordPath(started.store, started.name));
    if (started.isInstalled) {
      shouldRecord = started.shouldRecord;
      if (shouldRecord)
        record();
      activation = undefined;
      return activate();
    }
    if (started.version === undefined)
      return fail("no version to install", 'Its author adds "version" to .claude-plugin/plugin.json.');
    install().catch(report);
  };
  const report = (error) => {
    failure = error;
    if (phase !== "failed")
      fail(messageOf(error), undefined, begin, error);
  };
  const stampOf = async (path) => {
    const stat = await claude().fs.stat(path).catch(ifMissing(undefined));
    return stat?.kind === "file" ? stat.mtimeMs : 0;
  };
  let recordMs = 0;
  let readStarted;
  const isNewlyInstalled = async () => {
    if (plugin === undefined || readStarted === undefined)
      return false;
    const modifiedMs = await stampOf(recordPath(plugin.store, plugin.name));
    if (modifiedMs === recordMs)
      return false;
    recordMs = modifiedMs;
    const current = await readStarted(claude());
    if (!current.isInstalled)
      return false;
    plugin = current;
    return true;
  };
  const recover = async () => {
    if (phase !== "failed" || !await isNewlyInstalled())
      return false;
    failure = undefined;
    activation = undefined;
    await finish();
    return true;
  };
  let recordCheck;
  let checking;
  let startingSession;
  const watchRecord = () => {
    recordCheck ??= claude().clock.every(recordCheckMs, () => {
      checking ??= recover().then(() => {
        return;
      }).catch((error) => claude().ui.warn("record:watch", `${definition.name} could not read whether another cmod installed it: ${messageOf(error)}`)).finally(() => {
        checking = undefined;
      });
    });
  };
  const stopWatchingRecord = () => {
    recordCheck?.cancel();
    recordCheck = undefined;
  };
  const whenActive = async () => {
    if (phase === "ready")
      activation ??= activate().catch(report);
    if (activation !== undefined && phase !== "active")
      await activation;
  };
  const held = (work, signal) => runtime === undefined ? work.then(() => false) : new Promise((resolve) => {
    const limit = claude().clock.after(startHoldMs, () => resolve(true));
    if (signal?.aborted === true)
      resolve(false);
    signal?.addEventListener("abort", () => resolve(false), { once: true });
    work.then(() => {
      limit.cancel();
      resolve(false);
    });
  });
  const hasRuntime = () => runtime !== undefined;
  const startWith = async (claudeCalls, read) => {
    const open = (href, press) => void openLink(claudeCalls, href, press.surface).then((done) => done === "copied" && runtime?.toaster.toast.success("Copied the link", { description: "Paste it in your browser." }), (error) => toastFailure({ id: "open-link", message: "Could not open the link", error, isCritical: true }));
    const drawnFacts = followDrawnIn(claudeCalls, definition.name);
    const naming = {
      ...claudeCalls,
      ui: {
        ...claudeCalls.ui,
        warn: (id, text) => runtime === undefined ? claudeCalls.ui.warn(id, text) : runtime.toaster.warn(id, text),
        resolve: (e) => {
          drawnFacts.drawn();
          return forClaudeCode(claudeCalls.ui.resolve(e), e.surface, open, drawnFacts.facts());
        }
      },
      session: { ...claudeCalls.session, id: async () => startingSession ?? claudeCalls.session.id() }
    };
    programs = locatingPrograms(naming);
    const callingCmod = {
      ...naming,
      cmod: {
        async call(input) {
          if (input.to === definition.name)
            await holdUntilStarted();
          return answeringOwnCalls(claudeCalls, router).cmod.call(input);
        }
      }
    };
    runtime = { claude: programs.claude, toaster: createToaster(callingCmod, definition.name, () => plugin?.version), drawnIn: drawnFacts.facts };
    readStarted = read;
    drawCount = await claudeCalls.clock.now() * drawsPerMs;
    await Promise.all([drawnFacts.read(), programs.refresh().then(() => begin().catch(report))]);
  };
  const holdUntilStarted = (signal) => held(startSettled.then(whenActive), signal);
  const holdUntilInstalled = (signal) => held(startSettled.then(whenInstalled).then(whenActive), signal);
  const holdUntilActive = (signal) => {
    const activating = whenActive();
    return activation !== undefined && phase !== "active" ? held(activating, signal) : activating.then(() => false);
  };
  const routed = async (event, e, next, signal) => {
    if (imports !== undefined)
      bind(imports);
    const asked = e;
    if (event === "cmod.call" && asked.to === definition.name && asked.caller === cmodPluginName) {
      if (asked.method === partMethods.shown)
        installer.hear(asked.input);
      const answered = installer.answer(asked.method, asked.input);
      if (answered !== undefined)
        return await answered.catch((error) => ({ deny: `${definition.name}: ${messageOf(error)}` }));
      if (asked.method === partMethods.shown && phase !== "active")
        return { value: null };
    }
    if (event === "classic.SessionStart") {
      missedSessionStart = undefined;
      hasHeardSessionStart = true;
    }
    if (event === "classic.SessionStart" && runtime === undefined) {
      missedSessionStart = e;
      return next(e);
    }
    if (shouldRecord && event === "classic.UserPromptSubmit")
      record();
    if (event === "classic.UserPromptSubmit" || event === "classic.SessionStart")
      await recover().catch((error) => claude().ui.warn("recover", `${definition.name} stays stopped: ${messageOf(error)}`));
    const tool = e.tool;
    const isCallToThisMod = event === "cmod.call" && e.to === definition.name || event === "tool.call" && typeof tool === "string" && tool.startsWith(`mcp__${definition.name}__`);
    if (event === "cmod.call" && !isCallToThisMod)
      return next(e);
    const isListen = isCallToThisMod && event === "cmod.call" && listenMethods.includes(asked.method);
    if (isListen && phase !== "active") {
      heldListens.set(`${asked.caller}
${asked.method}
${String(asked.input.session)}`, asked);
      startSettled.then(whenInstalled).then(whenActive);
      return { value: null };
    }
    const waitsForInstall = isCallToThisMod && !(event === "cmod.call" && answeredAtOnce.includes(asked.method));
    const isLate = await (waitsForInstall ? holdUntilInstalled(signal) : event === "classic.SessionStart" || event === "session.append" || isCallToThisMod ? holdUntilStarted(signal) : holdUntilActive(signal));
    if (event === "classic.SessionStart" && phase !== "active") {
      missedSessionStart = e;
      return next(e);
    }
    if (isCallToThisMod && phase !== "active")
      return { deny: phase === "failed" ? notSetUp() : stillInstalling(definition.name) };
    if (isLate && phase !== "active")
      return (startingRouter ?? router).dispatchFailure(event, e, new Error(`it was still starting after ${startHoldMs / 1000} s`), next, false);
    const call = e;
    if (event === "cmod.call" && call.to === definition.name && mod !== undefined) {
      if (call.method === pendingStepsMethod)
        return { value: await pendingSteps(mod) };
      if (call.method === finishStepsMethod) {
        const active = mod;
        const opened = await installer.collect(() => Promise.race([runSteps(active).catch((error) => void toastFailure({ id: "cmod:steps", message: "Could not finish the setup", error, isCritical: true })), installer.shown()]));
        return { value: opened };
      }
    }
    if (event === "classic.UserPromptSubmit" && phase === "active" && !hasHeardSessionStart) {
      const { session_id, transcript_path, cwd } = e;
      if (session_id === await claude().session.id())
        await replaySessionStart({ session_id, transcript_path, cwd, hook_event_name: "SessionStart", source: "resume" });
    }
    const answer = router.dispatch(event, e, next, signal);
    const render = e;
    if (event !== "ui.render" || render.component !== "AbovePrompt" || runtime === undefined)
      return answer;
    const table = runtime.claude.ui.resolve(render);
    return runtime.toaster.draw(await answer, table, render.props, render.requestId, markdownIn?.(table, styledAt(render, render.props.bodyColumns)));
  };
  return {
    get phase() {
      return phase;
    },
    get mod() {
      return mod;
    },
    get failure() {
      return failure;
    },
    get toasts() {
      return runtime?.toaster.shown ?? [];
    },
    async raise(method, payload) {
      if (raise === undefined || imports === undefined)
        throw new Error(`${definition.name} has not started, so ${method} has no listener yet.`);
      bind(imports);
      return raise(method, payload, unaborted);
    },
    async settingsLoaded() {
      await settingsLoaded?.();
    },
    async told() {
      await told?.();
    },
    async start(claudeCalls, read) {
      if (runtime !== undefined)
        return;
      try {
        await startWith(claudeCalls, read);
      } catch (error) {
        if (!hasRuntime()) {
          phase = "failed";
          failure ??= new Error(`${definition.name}: did not start: ${messageOf(error)}`, { cause: error });
        }
        throw error;
      } finally {
        settleStart();
      }
    },
    async route(event, e, next, signal) {
      if (event !== "classic.SessionStart")
        return settledAfterAbort(routed(event, e, next, signal), signal);
      const started = e.session_id;
      startingSession = started;
      try {
        return await settledAfterAbort(routed(event, e, next, signal), signal);
      } finally {
        if (startingSession === started)
          startingSession = undefined;
      }
    },
    async caught(event, e, next, { error: { kind, message }, called }) {
      const call = e;
      const isAsk = event === "cmod.call" && call.to === definition.name && beforeAskOf(call) !== undefined;
      const reasons = { timeout: overranHook, throw: message ?? "it threw" };
      const reason = reasons[kind];
      if (reason === undefined)
        return isAsk ? { value: null } : next(e);
      const error = new Error(reason);
      const failedBeneath = called && kind === "throw" ? await next(e).then(() => {
        return;
      }, messageOf) : undefined;
      if (failedBeneath === undefined || failedBeneath !== message)
        toastFailure({ id: `stopped:${event}`, message: `Claude Code stopped its ${event.replace(/^classic\./, "")} hook`, error });
      return (startingRouter ?? router).dispatchFailure(event, e, error, next, called);
    }
  };
}
function afterPress(claude, leavePress) {
  if (claude.plugin.name === cmodPluginName)
    return claude;
  const call = async (input) => {
    if (input.to === cmodPluginName)
      await leavePress();
    return claude.cmod.call(input);
  };
  return { ...claude, cmod: { call } };
}
async function createMod(definition, runtime) {
  const { router, toaster } = runtime;
  const report = (failure) => void toaster.fail(failure);
  let leavePress = async () => {};
  const claude = afterPress(answeringOwnCalls(withBareRefusals(runtime.claude), router), () => leavePress());
  const added = [];
  const announce = (feature) => {
    added.push(feature);
  };
  const [session, root, startCwd, home, configHome, cacheHome] = await Promise.all([claude.session.id().then(SessionId.parse), claude.session.root(), claude.session.cwd(), claude.env.home(), claude.env.configHome(), claude.env.cacheHome()]);
  const configRoot = configHome ?? (home === undefined ? undefined : `${home}/.claude`);
  const places = { home, configRoot, projectRoot: () => modState.root };
  let cwd = startCwd;
  let loadedCwd = startCwd;
  let staleCwd;
  let forkedFrom;
  let parentAsked;
  let hasEarlierPrompts = true;
  let agentType;
  let parts;
  const borrowed = (styler, cached, input, scope) => {
    const name = `The markdown style of ${styler}`;
    parts?.fill(styler, cached, input, name)?.then(() => claude.ui.invalidate("ui.render"));
    const drawn = parts?.element(styler, cached, `${styler}/markdown:${scope}:`, name, `markdown:${styler}`);
    if (drawn !== undefined)
      return drawn ?? undefined;
    return parts?.emptyReason(styler, cached).kind === "waiting" ? Box({}) : undefined;
  };
  const provided = createProviders({
    name: definition.name,
    call: (to, method, input) => new Promise((resolve) => claude.clock.after(0, () => resolve(claude.cmod.call({ to, method, input })))),
    changed: () => area.relisted(),
    after: (ms, run) => claude.clock.after(ms, run),
    report: (error) => report({ id: "interfaces", message: "A provider listener failed", error })
  });
  const area = createUi({ name: definition.name, claude, router, report, announce, mod: () => mod, borrowed, nextDraw: runtime.nextDraw, provided: () => provided.provided(), drawnIn: runtime.drawnIn });
  leavePress = area.leavePress;
  const files = createModFiles({ name: definition.name, served: () => provided.serveProvider(filesInterface), places, report });
  const askParent = async () => {
    if (definition.name === cmodPluginName)
      return;
    const givesUpAt = await claude.clock.now() + parentAskMs;
    for (;; ) {
      try {
        const parent = await claude.cmod.call({ to: cmodPluginName, method: "forkParent", input: null });
        return SessionId.is(parent) ? parent : undefined;
      } catch (error) {
        if (isStillInstalling(cmodPluginName, error) && await claude.clock.now() < givesUpAt) {
          await new Promise((resolve) => claude.clock.after(parentRetryMs, resolve));
          continue;
        }
        claude.ui.warn("fork:values", `${definition.name} starts without the session values of the conversation it was forked from: ${messageOf(error)}`);
        return;
      }
    }
  };
  const forkParent = () => parentAsked ??= askParent().then((parent) => {
    forkedFrom = parent;
    return parent;
  });
  const stateChanged = (key) => {
    area.changed(key);
    runtime.installer.changed();
  };
  const modState = createState({ name: definition.name, initial: definition.state ?? {}, session, root, claude, report, changed: stateChanged, forkParent });
  const modOptions = createOptions({ name: definition.name, declared: definition.options ?? {}, fromClaude: runtime.options, claude, report, changed: modState.changed });
  const hookOn = (hook, listener, failed) => router.add(`classic.${hook}`, classicHook(hook, listener, report), failed === undefined ? undefined : classicFailure(failed));
  const expand = (path) => homePrefix.test(path) ? resolvedPath(path, places) : path;
  const settingsFile = (source) => ({
    read: () => claude.settings.read({ source }),
    async update(values) {
      await claude.cmod.call({ to: cmodPluginName, method: "updateSettings", input: { mod: definition.name, source, project: modState.root, values } });
    }
  });
  const client = createSessionsClient({
    name: definition.name,
    claude,
    report: (id, message, error) => report({ id, message, error }),
    hearChanges: (session, provider, heard) => provided.serveProvider(sessionsInterface, provider).onChange({ session }, heard),
    hookOn: (hook, listener, failed) => hookOn(hook, listener, failed),
    routeOn: (event, hook, failed) => router.add(event, hook, failed),
    permissionRoutes: runtime.permissionRoutes
  });
  let followed;
  const watches = createWatches(() => provided.serveProvider(filesInterface), report);
  const listing = createListing({
    claude,
    files,
    places,
    watches,
    run: (listener) => {
      bind(imports);
      return listener();
    },
    report
  });
  router.add("tool.list", (e, next) => {
    listing.changed();
    return next(e);
  });
  const followFolders = (project, folder) => {
    if (followed === undefined)
      return;
    followed = { ...followed, project, cwd: folder };
    client.follow(followed);
  };
  let device;
  const settingsChangeOf = ({ source, file_path }) => ({ source: source.replace("_settings", ""), ...file_path === undefined ? {} : { path: file_path } });
  const matchedListener = (matcherOrListener, maybeListener) => (change) => (maybeListener === undefined || matches(change, matcherOrListener)) && (maybeListener ?? matcherOrListener)(change);
  const settingsListeners = new Set;
  const loadingSettings = [];
  const settingsLoaded = async () => {
    if (loadingSettings.length === 0)
      return;
    bind(imports);
    await Promise.all(loadingSettings.splice(0).flatMap((change) => [...settingsListeners].map(async (listener) => {
      try {
        await listener(change);
      } catch (error) {
        report({ id: "settings:onChange", message: "The settings.onChange listener failed", error });
      }
    })));
  };
  router.add("classic.ConfigChange", async (e, next) => {
    const below = await next(e);
    if (below.block === undefined && e.source === "skills")
      listing.changed();
    if (below.block === undefined && settingsListeners.size > 0) {
      loadingSettings.push(settingsChangeOf(e));
      claude.clock.after(settingsLoadMs, () => void settingsLoaded());
    }
    return below;
  });
  const imports = {
    sessions: client.sessions,
    commands: {
      list: async () => (await claude.command.list()).map(({ name, description, source, plugin }) => ({ name, description, source, ...plugin === undefined ? {} : { plugin } })),
      run: async (command, args) => {
        const { text, context } = await claude.command.run({ command, ...args === undefined ? {} : { args } });
        return { ...text === undefined ? {} : { text }, ...context === undefined || context.length === 0 ? {} : { note: context.join(`
`) } };
      },
      beforeRun: (...args) => client.listen("beforeRun", args),
      onRun: (...args) => client.listen("onRun", args)
    },
    tools: listing.tools,
    agents: listing.agents,
    skills: listing.skills,
    config: {
      list: async () => (await claude.config.list()).map(({ key, label, description, kind, value, options, provider, isLocked }) => ({
        key,
        label,
        kind,
        value,
        isLocked,
        ...description === undefined ? {} : { description },
        ...options === undefined ? {} : { options },
        ...provider.plugin === "engine" ? {} : { plugin: provider.plugin }
      }))
    },
    settings: {
      user: settingsFile("user"),
      project: settingsFile("project"),
      local: settingsFile("local"),
      beforeChange: (matcherOrListener, maybeListener) => {
        const listener = matchedListener(matcherOrListener, maybeListener);
        return hookOn("ConfigChange", async (input) => {
          const refuse = (await listener(settingsChangeOf(input)))?.refuse;
          return typeof refuse === "string" ? { block: refuse } : undefined;
        });
      },
      onChange: (matcherOrListener, maybeListener) => {
        const listener = matchedListener(matcherOrListener, maybeListener);
        settingsListeners.add(listener);
        return { remove: () => void settingsListeners.delete(listener) };
      }
    },
    model: { complete: (completion, options) => claude.model.complete(completion, options) },
    fs: {
      read: (path) => claude.fs.read(expand(path)),
      write: (path, text) => claude.fs.write(expand(path), text),
      exists: (path) => claude.fs.exists(expand(path)),
      find: (glob) => files.find(glob),
      list: async (path) => (await claude.fs.list(path === undefined ? undefined : expand(path))).map(({ name, kind, size, mtimeMs, isLink }) => ({ name, isFile: kind === "file", isFolder: kind === "dir", isLink, size, modifiedAt: mtimeMs })),
      async stat(path, options) {
        const { kind, size, mtimeMs, isLink, realPath } = await claude.fs.stat(expand(path), options);
        return { isFile: kind === "file", isFolder: kind === "dir", isLink, size, modifiedAt: mtimeMs, ...realPath === undefined ? {} : { realPath } };
      },
      onChange: ({ path }, listener) => watches.add([path].flat().map((each) => resolvedPath(each, places)), (change) => {
        bind(imports);
        return listener(change);
      })
    },
    metadata: {
      read: (path) => files.read(path),
      update: (path, change) => files.update(path, change)
    },
    process: {
      run: (argv, init) => claude.process.run(argv, init),
      spawn: (argv, init) => claude.process.spawn({ ...init, argv })
    },
    http: { fetch: (url, init) => claude.http.fetch(url, init) },
    device: {
      read: () => device ??= claude.device.read().catch((error) => {
        device = undefined;
        throw error;
      })
    },
    clipboard: {
      async write(text) {
        await toaster.copy(text);
      }
    },
    board: createModBoard({ served: () => provided.serveProvider(boardInterface), session: () => claude.session.id(), isPersonActing: () => area.isPersonActing() }),
    mods: {
      isLoaded: async (name) => await claude.cmod.call({ to: cmodPluginName, method: loadedMethod, input: { name } }) === true
    },
    provide: (name, methods) => provided.provide(name, methods),
    providers: (name) => provided.providers(name)
  };
  const timer = (ms, subject, repeats, listener) => {
    let isFiring = false;
    let isRunning = true;
    let firedAt = 0;
    let isStallTold = false;
    const tellStall = async () => {
      const ranMs = await claude.clock.now() - firedAt;
      if (isStallTold || ranMs < Math.max(checked * stallTicks, stallMs))
        return;
      isStallTold = true;
      claude.ui.warn(`${subject}:${ms}:stalled`, `${definition.name}: one run of its ${subject} ${ms} ms timer has gone on for ${Math.round(ranMs / 1000)} s, so the timer skipped every tick since. Give what the listener awaits a deadline.`);
    };
    const fire = () => {
      if (!repeats)
        isRunning = false;
      if (isFiring) {
        tellStall();
        return;
      }
      isFiring = true;
      isStallTold = false;
      Promise.resolve().then(async () => {
        firedAt = await claude.clock.now();
        bind(imports);
        return listener();
      }).catch((error) => report({ id: `${subject}:${ms}`, message: `The ${subject} ${ms} ms timer failed`, error })).finally(() => {
        isFiring = false;
      });
    };
    const checked = checkedMs(definition.name, `mod.${subject}`, ms);
    const started = repeats ? claude.clock.every(checked, fire) : claude.clock.after(checked, fire);
    return {
      get isRunning() {
        return isRunning;
      },
      stop() {
        isRunning = false;
        started.cancel();
      }
    };
  };
  const hotkeys = await createHotkeys({ name: definition.name, declared: definition.hotkeys ?? {}, configRoot, claude, router, answerInput: area.answerInput, report });
  const secret = async (action, key, value) => {
    const { exitCode, stdout, stderr } = await claude.process.run(["cmod", "secrets", action, definition.name, key], value === undefined ? undefined : { stdin: value });
    if (exitCode !== 0)
      throw new Error(`${definition.name}: mod.secrets.${action}: ${cmodError(stderr, "secrets") || `cmod secrets ${formatExit(exitCode, "")}.`}`);
    return stdout;
  };
  const mod = {
    name: definition.name,
    folder: claude.plugin.root,
    dataFolder: runtime.dataFolder,
    cacheFolder: cacheFolder({ HOME: home, XDG_CACHE_HOME: cacheHome }, claude.plugin.name),
    secrets: {
      get: async (key) => await secret("get", key) || undefined,
      store: async (key, value) => void await secret("store", key, value),
      delete: async (key) => void await secret("delete", key)
    },
    state: modState.state,
    get options() {
      return modOptions.values;
    },
    hotkeys,
    every: (ms, listener) => timer(ms, "every", true, listener),
    after: (ms, listener) => timer(ms, "after", false, listener),
    use: (job) => job({ mod, announce, reserveName }),
    log: (text, options) => {
      if (options?.level === "error")
        report({ id: `log:${text}`, message: text });
      else if (options?.level === "warning")
        claude.ui.warn(`log:${text}`, `${definition.name}: ${text}`);
      else
        claude.ui.log(`${definition.name}: ${text}`, { to: options?.to ?? "debug" });
    },
    panes: area.panes,
    views: area.views,
    pages: area.pages,
    settings: area.settings,
    widgets: area.widgets,
    styles: area.styles,
    toast: toaster.toast,
    ask: (question, options) => claude.ui.ask(question, options),
    dependencies: dependencyCalls(claude, (call, task) => beforeDeadline(claude.clock, callDeadline, call, () => task))
  };
  bind(imports);
  const followSession = async (isAfterCd = false) => {
    try {
      const [nextRoot, reportedCwd] = await Promise.all([claude.session.root(), claude.session.cwd()]);
      const oldCwd = cwd;
      const hasMovedRoot = nextRoot !== modState.root;
      if (isAfterCd && hasMovedRoot && relativePath(nextRoot, reportedCwd) === undefined)
        staleCwd = reportedCwd;
      if (reportedCwd !== staleCwd)
        staleCwd = undefined;
      const nextCwd = staleCwd === undefined ? reportedCwd : nextRoot;
      if (!hasMovedRoot && nextCwd === oldCwd)
        return;
      cwd = nextCwd;
      followFolders(nextRoot, nextCwd);
      await modState.moveTo(nextRoot).catch((error) => {
        if (cwd === nextCwd)
          cwd = loadedCwd;
        followFolders(modState.root, cwd);
        throw error;
      });
      if (hasMovedRoot)
        await modOptions.load(nextRoot);
      loadedCwd = nextCwd;
      if (!hasMovedRoot)
        area.changed();
      if (nextCwd === oldCwd)
        return;
      const moved = { session_id: await claude.session.id(), cwd: nextCwd, hook_event_name: "CwdChanged", old_cwd: oldCwd, new_cwd: nextCwd };
      await router.dispatch("classic.CwdChanged", moved, async () => ({}));
    } catch (error) {
      report({ id: "cmod:follow", message: `Keeps the state of ${modState.root} until the next prompt or folder move`, error });
    }
  };
  const isHeadlessIn = async (id) => followed?.id === id ? followed.isHeadless : !await claude.session.isInteractive();
  const followCurrent = async (id, title) => {
    const [model, usage, isHeadless] = await Promise.all([claude.session.model(), claude.session.usage(), isHeadlessIn(id)]);
    followed = { id, title: title ?? "", project: modState.root, cwd, model, harness: claudeCodeHarness, isHeadless, metadata: {}, startedAt: new Date(usage.startedAt).toISOString(), ...forkedFrom === undefined ? {} : { forkedFrom }, ...agentType === undefined ? {} : { agentType } };
    client.follow(followed);
  };
  router.add("classic.SessionStart", async (e, next) => {
    agentType = e.agent_id === undefined ? e.agent_type ?? agentType : agentType;
    const previous = followed?.id;
    if (e.source === "fork" && previous !== undefined && previous !== e.session_id)
      forkedFrom = SessionId.parse(previous);
    else if (e.session_id !== previous) {
      forkedFrom = undefined;
      parentAsked = undefined;
    }
    hasEarlierPrompts = e.source !== "startup" && e.source !== "clear";
    await followCurrent(SessionId.parse(e.session_id), e.session_title).catch((error) => report({ id: "cmod:current", message: "Kept the details of the session from before", error }));
    await modState.switchSession(e.session_id, e.source, e.transcript_path).catch((error) => {
      report({ id: "cmod:session", message: `Kept its session values from before the ${e.source}`, error });
    });
    return next(e);
  });
  router.add("classic.SessionEnd", async (e, next) => {
    await modState.end();
    return next(e);
  });
  router.add("classic.UserPromptSubmit", async (e, next) => {
    staleCwd = undefined;
    await followSession();
    if (e.session_id !== await claude.session.id())
      return next(e);
    const isPerson = e.source === undefined || e.source === "user" || e.source === "sdk";
    await followCurrent(SessionId.parse(e.session_id), e.session_title || (isPerson && !hasEarlierPrompts && client.sessions.current.title === "" ? firstLine(e.prompt) : undefined)).catch((error) => report({ id: "cmod:current", message: "Kept the details of the session from before", error }));
    return next(e);
  });
  for (const event of ["classic.PostToolUse", "classic.PostToolUseFailure"]) {
    router.add(event, async (e, next) => {
      if (shellTools.includes(e.tool_name))
        await followSession();
      return next(e);
    });
  }
  router.add("command.run", async (e, next) => {
    const answer = await next(e);
    if (e.command === "cd") {
      await followSession(true);
      conversations?.moved();
    }
    return answer;
  });
  router.add("skill.prompt", userSkillHook(claude));
  router.add("ui.press", (e, next) => area.asked(() => next(e)));
  let api = {};
  let servedParts;
  const reportPart = (id, message, error) => report({ id, message, error });
  const tellRefusedPress = (to, error) => {
    if (messageOf(error).includes(stalePress))
      toaster.toast.warning(`The ${to} button was from an older drawing, so nothing ran`, { id: `press:${to}`, description: "Press the button it shows now." });
    else
      report({ id: `press:${to}`, message: `${to} did not take the press`, error, isCritical: true });
  };
  const pressElsewhere = (to, input) => void claude.cmod.call({ to, method: partMethods.press, input }).catch((error) => {
    parts?.forget(to);
    claude.ui.invalidate("ui.render");
    tellRefusedPress(to, error);
  });
  parts = drawnParts({ claude, report: reportPart, press: (to, input) => servedParts === undefined ? pressElsewhere(to, input) : servedParts.press(to, input) });
  const served = runtime.serveCmodPlugin?.({ claude, router, store: runtime.store, project: () => modState.root, report: reportPart, clear: (id) => toaster.toast.dismiss(id), tellRefusedPress, parts, markdownIn: area.markdownIn, markdownDrawing: area.markdownDrawing, tellStylers: area.restyled });
  const conversations = served?.conversations;
  const widgets = served?.widgets;
  servedParts = served?.parts;
  const tellColor = (to, told) => {
    if (told.session === "" || to === cmodPluginName)
      return;
    claude.clock.after(0, () => void claude.cmod.call({ to, method: conversationMethods.sessionColor, input: told }).catch((error) => {
      if (!isStillInstalling(to, error) && !isNoMethod(to, conversationMethods.sessionColor, error))
        claude.ui.warn("color:tell", `cmod: ${to} did not hear the session's color: ${messageOf(error)}`);
    }));
  };
  conversations?.onColor((told) => {
    client.recolor(told);
    for (const { mod: to } of servedParts?.declared() ?? [])
      tellColor(to, told);
  });
  const tellMetadata = (to, told) => {
    if (told === undefined || to === cmodPluginName)
      return;
    claude.clock.after(0, () => void claude.cmod.call({ to, method: conversationMethods.sessionMetadata, input: told }).catch((error) => {
      if (!isStillInstalling(to, error) && !isNoMethod(to, conversationMethods.sessionMetadata, error))
        claude.ui.warn("metadata:tell", `cmod: ${to} did not hear the session's metadata: ${messageOf(error)}`);
    }));
  };
  conversations?.onMetadata((told) => {
    client.redescribe(told);
    for (const { mod: to } of servedParts?.declared() ?? [])
      tellMetadata(to, told);
  });
  const asking = new Map;
  const replyToAsk = async (ask, replyTo) => {
    const cancel = new AbortController;
    asking.set(replyTo, cancel);
    await new Promise((resolve) => claude.clock.after(0, resolve));
    const reply = await client.answerBefore(ask.session, ask.event, ask.change, cancel.signal, ask.process).then((value) => ({ replyTo, value: value ?? null }), (error) => {
      const refusal = client.failedBefore(ask.session, ask.event, ask.change, error instanceof Error ? error : new Error(messageOf(error)));
      return refusal === undefined ? { replyTo, error: messageOf(error) } : { replyTo, value: refusal };
    });
    asking.delete(replyTo);
    if (!cancel.signal.aborted)
      await claude.cmod.call({ to: cmodPluginName, method: conversationMethods.reply, input: reply }).catch((error) => report({ id: "cmod:reply", message: "Could not send the cmod plugin the answer of a listener", error }));
  };
  router.add("cmod.call", async (e, next) => {
    if (e.to !== definition.name)
      return next(e);
    const call = e;
    if (e.method === conversationMethods.changed && call.caller === cmodPluginName) {
      const { session: changedSession, change } = e.input;
      client.changed(changedSession, change, next.signal);
      return { value: null };
    }
    if (e.method === conversationMethods.sessionColor && call.caller === cmodPluginName) {
      client.recolor(e.input);
      return { value: null };
    }
    if (e.method === conversationMethods.currentSession && definition.name === cmodPluginName && conversations !== undefined)
      return { value: { color: conversations.color(), metadata: await conversations.describedMetadata() ?? null } };
    if (e.method === conversationMethods.sessionMetadata && call.caller === cmodPluginName) {
      client.redescribe(e.input);
      return { value: null };
    }
    if (e.method === conversationMethods.cancel && call.caller === cmodPluginName) {
      const { replyTo } = e.input;
      asking.get(replyTo)?.abort(new Error(`${definition.name}: the cmod plugin cancelled this listener.`));
      provided.cancel(replyTo);
      return { value: null };
    }
    const forProvider = call.caller === undefined ? undefined : provided.answer(e.method, e.input ?? {}, call.caller, next.signal);
    if (forProvider !== undefined)
      return { value: await forProvider };
    const ask = beforeAskOf(call);
    if (ask?.replyTo !== undefined) {
      replyToAsk(ask, ask.replyTo);
      return { value: { isReplying: true } };
    }
    if (ask !== undefined)
      return { value: await client.answerBefore(ask.session, ask.event, ask.change, next.signal, ask.process) ?? null };
    if (e.method === partMethods.changed && call.caller !== undefined && servedParts !== undefined) {
      const update = e.input;
      if (update.parts !== undefined && conversations !== undefined) {
        tellColor(call.caller, conversations.color());
        tellMetadata(call.caller, conversations.metadata());
      }
      return { value: { isHeld: servedParts.update(call.caller, update), stylers: servedParts.stylers() } };
    }
    if (call.caller !== undefined) {
      const turn = e.method === partMethods.draw ? e.input.turn : undefined;
      const answered = area.answer(e.method, turn === undefined ? e.input : { ...e.input, turn: client.turn(turn) }, call.caller);
      if (answered !== undefined)
        return answered.catch((error) => ({ deny: `${definition.name}: ${messageOf(error)}` }));
    }
    const served = await conversations?.answer(call);
    return served ?? answerCall(definition.name, api, e);
  }, (e, error) => {
    if (e.to !== definition.name)
      return;
    const ask = beforeAskOf(e);
    return ask === undefined ? { deny: `${definition.name}: ${error.message}` } : { value: client.failedBefore(ask.session, ask.event, ask.change, error) ?? null };
  });
  const agents = toolCalls(claude, router);
  keepEngine(mod, {
    claude,
    router,
    toolCalls: agents,
    report,
    hasPermissionCheck: () => runtime.permissionRoutes() !== undefined,
    answerInput: area.answerInput,
    markdownIn: area.markdownIn,
    spawnCmod: (args, env) => spawnCmod(claude, args, session, env),
    isInstalledCopy: runtime.isInstalledCopy,
    watches,
    interfaces: provided,
    ...widgets === undefined ? {} : { widgets },
    onServeUnreached: (listener) => conversations?.onUnreached(listener),
    onStoreChange: (listener) => conversations?.onStoreChange(listener),
    storeChanged: (part) => conversations?.tellStore(part),
    onReloadPlugins: (reload) => conversations?.onReloadPlugins(reload),
    holdMailUntil: (started) => conversations?.holdMailUntil(started),
    ...servedParts === undefined ? {} : { parts: servedParts }
  });
  const heardSession = async () => {
    const held = await whileCmodInstalls(() => claude.cmod.call({ to: cmodPluginName, method: conversationMethods.currentSession, input: null }), claude.clock.after, callDeadline.ms).catch((error) => {
      if (!isNoMethod(cmodPluginName, conversationMethods.currentSession, error))
        claude.ui.warn("session:held", `${definition.name} starts before it heard its session's metadata: ${messageOf(error)}`);
      return null;
    });
    if (!isObject(held))
      return;
    if (isObject(held["color"]))
      client.recolor(held["color"]);
    if (isObject(held["metadata"]))
      client.redescribe(held["metadata"]);
  };
  const names = new Set;
  const reserveName = (type, name, taken) => {
    const key = `${type}:${name}`;
    if (names.has(key))
      throw new Error(taken);
    names.add(key);
    return { remove: () => void names.delete(key) };
  };
  const removeUndeclaredServices = async () => {
    if (!await runtime.isInstalledCopy())
      return;
    for (const { name } of await claude.fs.list(serviceFolder(runtime.store, definition.name)).catch(ifMissing([]))) {
      const program = name.endsWith(".json") ? name.slice(0, -".json".length) : undefined;
      if (program !== undefined && !names.has(`service:${program}`))
        await runCmod(claude, ["program", definition.name, "--remove-service", "--", program], session);
    }
  };
  await failsAs("its state did not load", () => modState.load());
  await failsAs("its options did not load", () => modOptions.load(root));
  const missing = modOptions.missing;
  if (missing.length > 0)
    throw new MissingOptions(missing, missing.map((key) => definition.options?.[key]?.title ?? key));
  agentType = await failsAs("its session info did not load", async () => (await claude.session.info()).agentType);
  await failsAs("the details of its session did not load", () => followCurrent(session, undefined));
  if (definition.name !== cmodPluginName)
    await heardSession();
  bind(imports);
  const returned = await failsAs("its setup function threw", () => definition.setup(mod));
  conversations?.ready();
  api = apiOf(definition.name, returned);
  await failsAs("its open panes did not load", () => area.restorePanes());
  await client.subscribed();
  area.started();
  removeUndeclaredServices().catch((error) => report({ id: "program:services", message: "Could not stop a service it no longer runs", error }));
  return { mod, added, imports, raise: client.raise, settingsLoaded, area };
}
function apiOf(name, returned) {
  if (returned === undefined || returned === null)
    return {};
  if (typeof returned !== "object" || !Object.values(returned).every((method) => typeof method === "function"))
    throw new Error(`${name}: setup returns its API, an object of methods other mods call, or nothing. It returned ${typeof returned === "object" ? "an object with values that are not methods" : typeof returned}.`);
  return returned;
}
var longestTimerMs = 2147483647;
function checkedMs(name, subject, ms) {
  if (!Number.isInteger(ms) || ms <= 0 || ms > longestTimerMs)
    throw new Error(`${name}: ${subject} is ${ms}. Give a whole number of milliseconds above 0 and at most ${longestTimerMs}.`);
  return ms;
}
function beforeAskOf(call) {
  return call.method === conversationMethods.before && call.caller === cmodPluginName ? call.input : undefined;
}
async function failsAs(subject, step) {
  try {
    return await step();
  } catch (error) {
    throw new Error(`${subject}: ${messageOf(error)}`, { cause: error });
  }
}
function progressOf({ done, total, label }) {
  return Box({ gap: 2, children: [Progress({ value: total > 0 ? done / total * 100 : 0 }), Text({ dimColor: true, wrap: "truncate-end", children: label })] });
}

// node_modules/@cmodjs/core/register.js
var lifecycle;
var permissionCheck;
var registered;
var lockedRetryMs = [100, 300, 600];
var timers2 = globalThis;
async function whenUnlocked(write) {
  for (const waitMs of lockedRetryMs) {
    try {
      return await write();
    } catch (error) {
      if (!messageOf(error).includes(heldLock))
        throw error;
      await new Promise((resolve) => void timers2.setTimeout(resolve, waitMs));
    }
  }
  return write();
}
async function startMod($, eventInput, passOn) {
  const claude = {
    plugin: { name: $.plugin.name, root: $.plugin.root },
    ui: {
      log: (text, options) => $.ui.log(text, options),
      warn: (_id, text) => $.ui.log(text, { to: "debug" }),
      notice: (toolUseId, text) => $.ui.notice(toolUseId, text),
      toast: (text, options) => $.ui.toast(text, options),
      invalidate: (event, loop) => loop === undefined ? $.ui.invalidate(event) : $.ui.invalidate(event, loop),
      ask: (question, options) => $.ui.ask(question, options),
      open: (pane) => $.ui.open(pane),
      close: (pane) => $.ui.close(pane),
      panes: () => $.ui.panes(),
      scroll: (args) => $.ui.scroll(args),
      copy: (args) => $.ui.copy(args),
      focus: (args) => $.ui.focus(args),
      resolve: (render) => $.ui.resolve(render)
    },
    process: {
      run: (argv, init) => $.process.run(argv, init),
      spawn: (request) => $.process.spawn(request),
      hookEnv: () => $.process.hookEnv()
    },
    fs: {
      read: (path) => $.fs.read(path),
      write: (path, text) => $.fs.write(path, text),
      list: (path) => $.fs.list(path),
      exists: (path) => $.fs.exists(path),
      stat: (path, options) => $.fs.stat(path, options)
    },
    http: { fetch: (url, init) => $.http.fetch(url, init) },
    settings: { read: (args) => $.settings.read(args) },
    config: { list: () => $.config.list() },
    store: {
      get: (key) => $.store.get(key),
      set: (key, value) => whenUnlocked(() => $.store.set(key, value)),
      delete: (key) => whenUnlocked(() => $.store.delete(key)),
      keys: () => $.store.keys()
    },
    clock: {
      now: () => $.clock.now(),
      after: (ms, fn) => $.clock.after(ms, fn),
      every: (ms, fn) => $.clock.every(ms, fn)
    },
    session: {
      id: () => $.session.id(),
      root: () => $.session.root(),
      cwd: () => $.session.cwd(),
      model: () => $.session.model(),
      usage: (args) => $.session.usage(args),
      surfaces: () => $.session.surfaces(),
      isInteractive: async () => eventInput.isInteractive,
      version: async () => (await $.session.version()).version,
      info: () => $.session.info(),
      messages: (args) => args === undefined ? $.session.messages() : $.session.messages(args),
      append: (args) => $.session.append(args),
      send: (args) => $.session.send(args)
    },
    prompt: { submit: (args) => $.prompt.submit(args), read: () => $.prompt.read(), fill: (args) => $.prompt.fill(args) },
    turn: { abort: (args) => $.turn.abort(args) },
    model: { complete: (request, options) => $.model.complete(request, options) },
    command: { register: (command) => $.command.register(command), list: () => $.command.list(), run: (args) => $.command.run(args) },
    tool: { register: (tool) => $.tool.register(tool), list: () => $.tool.list(), call: (input) => $.tool.call(input) },
    agent: {
      list: () => $.agent.list(),
      spawn: (args) => $.agent.spawn(args),
      call: (args, options) => $.agent.call(args, options)
    },
    env: {
      home: () => $.env.get("HOME"),
      dataHome: () => $.env.get("XDG_DATA_HOME"),
      cacheHome: () => $.env.get("XDG_CACHE_HOME"),
      configHome: () => $.env.get("CLAUDE_CONFIG_DIR"),
      browser: () => $.env.get("BROWSER"),
      sshConnection: () => $.env.get("SSH_CONNECTION"),
      display: () => $.env.get("DISPLAY"),
      waylandDisplay: () => $.env.get("WAYLAND_DISPLAY"),
      terminal: async () => ({ program: await $.env.get("TERM_PROGRAM"), ghostty: await $.env.get("GHOSTTY_RESOURCES_DIR"), wezterm: await $.env.get("WEZTERM_EXECUTABLE"), kitty: await $.env.get("KITTY_WINDOW_ID") })
    },
    device: { read: async () => readDevice(claude, await cmodStore(claude)) },
    cmod: { call: (input) => $.cmod.call(input) }
  };
  const [, answer] = await settledAfterAbort(Promise.all([lifecycle.start(claude, readPlugin), passOn(eventInput)]), passOn.signal);
  return answer;
}
function routeToMod(_$, eventInput, passOn) {
  return lifecycle.route(passOn.event, eventInput, (passed) => passOn(passed), passOn.signal);
}
function routeFailure(_$, eventInput, passOn) {
  return lifecycle.caught(passOn.event, eventInput, (passed) => passOn(passed), passOn);
}
var withCaller = (eventInput, next) => ({ ...eventInput, caller: next.origin.plugin });
var withoutCaller = (next) => (passed) => next(Object.fromEntries(Object.entries(passed).filter(([key]) => key !== "caller")));
async function hideHotkey(_$, eventInput, passOn) {
  return { ...await passOn(eventInput), isHidden: true };
}
function routeCallToMod(_$, eventInput, passOn) {
  return lifecycle.route("cmod.call", withCaller(eventInput, passOn), withoutCaller(passOn), passOn.signal);
}
function routeCallFailure(_$, eventInput, passOn) {
  return lifecycle.caught("cmod.call", withCaller(eventInput, passOn), withoutCaller(passOn), passOn);
}
function registerMod(addHook, definition, options) {
  registerHooks(addHook, definition, options);
  addHook("ui.render", { component: modComponents }, routeToMod).catch(routeFailure);
}
function registerHooks(addHook, definition, options, serve) {
  permissionCheck = undefined;
  registered = definition;
  lifecycle = createLifecycle(definition, () => permissionCheck, options, true, serve);
  addHook("session.start", startMod);
  addHook("classic.Setup", routeToMod).catch(routeFailure);
  addHook("classic.SessionStart", routeToMod).catch(routeFailure);
  addHook("classic.SessionEnd", routeToMod).catch(routeFailure);
  addHook("classic.UserPromptSubmit", routeToMod).catch(routeFailure);
  addHook("classic.UserPromptExpansion", routeToMod).catch(routeFailure);
  addHook("classic.InstructionsLoaded", routeToMod).catch(routeFailure);
  addHook("classic.ConfigChange", routeToMod).catch(routeFailure);
  addHook("classic.DirectoryAdded", routeToMod).catch(routeFailure);
  addHook("classic.PreModelSwitch", routeToMod).catch(routeFailure);
  addHook("classic.PostModelSwitch", routeToMod).catch(routeFailure);
  addHook("classic.PermissionDenied", routeToMod).catch(routeFailure);
  addHook("classic.PostToolUse", routeToMod).catch(routeFailure);
  addHook("classic.PostToolUseFailure", routeToMod).catch(routeFailure);
  addHook("classic.PostToolBatch", routeToMod).catch(routeFailure);
  addHook("classic.MessageDisplay", routeToMod).catch(routeFailure);
  addHook("classic.SubagentStart", routeToMod).catch(routeFailure);
  addHook("classic.SubagentStop", routeToMod).catch(routeFailure);
  addHook("classic.TaskCreated", routeToMod).catch(routeFailure);
  addHook("classic.TaskCompleted", routeToMod).catch(routeFailure);
  addHook("classic.TeammateIdle", routeToMod).catch(routeFailure);
  addHook("classic.Elicitation", routeToMod).catch(routeFailure);
  addHook("classic.ElicitationResult", routeToMod).catch(routeFailure);
  addHook("classic.Notification", routeToMod).catch(routeFailure);
  addHook("classic.PreCompact", routeToMod).catch(routeFailure);
  addHook("classic.PostCompact", routeToMod).catch(routeFailure);
  addHook("classic.Stop", routeToMod).catch(routeFailure);
  addHook("classic.StopFailure", routeToMod).catch(routeFailure);
  addHook("classic.WorktreeCreate", routeToMod).catch(routeFailure);
  addHook("classic.WorktreeRemove", routeToMod).catch(routeFailure);
  addHook("tool.call", routeToMod).catch(routeFailure);
  addHook("tool.list", routeToMod).catch(routeFailure);
  addHook("prompt.submit", routeToMod).catch(routeFailure);
  addHook("prompt.context", routeToMod).catch(routeFailure);
  addHook("command.run", routeToMod).catch(routeFailure);
  addHook("session.measure", routeToMod).catch(routeFailure);
  addHook("skill.prompt", routeToMod).catch(routeFailure);
  addHook("ui.press", routeToMod).catch(routeFailure);
  addHook("ui.scroll", routeToMod).catch(routeFailure);
  addHook("ui.close", routeToMod).catch(routeFailure);
  addHook("cmod.call", { to: definition.name }, routeCallToMod).catch(routeCallFailure);
  addHook("session.compact", routeToMod).catch(routeFailure);
  const hotkeyCommands = Object.keys(definition.hotkeys ?? {}).map((hotkey) => hotkeyCommand(definition.name, hotkey));
  if (hotkeyCommands.length > 0) {
    addHook("command.describe", { command: hotkeyCommands }, hideHotkey).catch(hideHotkey);
  }
}

// node_modules/@cmodjs/core/installer.js
var stepId = /^[A-Za-z0-9_-]{1,64}$/;
function checkSteps(name, steps) {
  const seen = new Set;
  for (const step of steps) {
    if (!stepId.test(step.id))
      throw new Error(`${name}: the install step "${step.id}" has no valid id. Use 1 to 64 letters, digits, "_", or "-".`);
    if (step.title.trim() === "")
      throw new Error(`${name}: the install step "${step.id}" needs a title, the line the installer shows above it.`);
    if (seen.has(step.id))
      throw new Error(`${name}: two install steps have the id "${step.id}". Give each step its own id.`);
    seen.add(step.id);
  }
}

// node_modules/@cmodjs/core/mod.js
var sessions = {
  get current() {
    return bound().sessions.current;
  },
  list: (options) => bound().sessions.list(options),
  harnesses: () => bound().sessions.harnesses(),
  start: (start) => bound().sessions.start(start),
  get: (id) => bound().sessions.get(id),
  search: (text, matcher, options) => bound().sessions.search(text, matcher, options)
};
var fs = {
  read: (path) => bound().fs.read(path),
  write: (path, text) => bound().fs.write(path, text),
  exists: (path) => bound().fs.exists(path),
  find: (glob) => bound().fs.find(glob),
  list: (path) => bound().fs.list(path),
  stat: (path, options) => bound().fs.stat(path, options),
  onChange: (matcher, listener) => bound().fs.onChange(matcher, listener)
};
var board = {
  upload: (file) => bound().board.upload(file),
  download: (id) => bound().board.download(id),
  post: (channel, input) => bound().board.post(channel, input),
  reply: (id, input) => bound().board.reply(id, input),
  edit: (id, text, options) => bound().board.edit(id, text, options),
  label: (id, change) => bound().board.label(id, change),
  react: (id, emoji, options) => bound().board.react(id, emoji, options),
  schedule: (target, input) => bound().board.schedule(target, input),
  schedules: (query) => bound().board.schedules(query),
  cancelSchedule: (id) => bound().board.cancelSchedule(id),
  pauseSchedule: (id) => bound().board.pauseSchedule(id),
  resumeSchedule: (id) => bound().board.resumeSchedule(id),
  thread: (id, range) => bound().board.thread(id, range),
  threads: (query) => bound().board.threads(query),
  tasks: {
    create: (target, input) => bound().board.tasks.create(target, input),
    list: (query) => bound().board.tasks.list(query),
    claim: (target, options) => bound().board.tasks.claim(target, options),
    renew: (claim, lease) => bound().board.tasks.renew(claim, lease),
    complete: (claim, result) => bound().board.tasks.complete(claim, result),
    fail: (claim, reason) => bound().board.tasks.fail(claim, reason),
    block: (target, reason, options) => bound().board.tasks.block(target, reason, options),
    unblock: (id) => bound().board.tasks.unblock(id),
    cancel: (id, reason) => bound().board.tasks.cancel(id, reason),
    assign: (id, actor) => bound().board.tasks.assign(id, actor)
  },
  inbox: {
    items: (query) => bound().board.inbox.items(query),
    mark: (id, options) => bound().board.inbox.mark(id, options),
    snooze: (id, until) => bound().board.inbox.snooze(id, until),
    follow: (target) => bound().board.inbox.follow(target)
  },
  poll: (query) => bound().board.poll(query),
  onEvent: (...args) => bound().board.onEvent(...args),
  beforePost: (...args) => bound().board.beforePost(...args)
};
var process = {
  run: (argv, options) => bound().process.run(argv, options),
  spawn: (argv, options) => bound().process.spawn(argv, options)
};
var http = {
  fetch: (url, options) => bound().http.fetch(url, options)
};
var device = {
  read: () => bound().device.read()
};
var providers = (name) => bound().providers(name);
function defineMod(definition) {
  if (definition.name.trim() === "")
    throw new Error("defineMod: the mod needs a name, such as the name in .claude-plugin/plugin.json.");
  if (definition.options !== undefined)
    checkOptions(definition.name, definition.options);
  if (definition.hotkeys !== undefined)
    checkHotkeys(definition.name, definition.hotkeys);
  if (definition.installer !== undefined)
    checkSteps(definition.name, definition.installer);
  return definition;
}

// node_modules/@cmodjs/core/jobs/program.js
import { basename as basename3 } from "./cmod-vendor.js";
var backoffSeconds = [1, 2, 4, 8, 16];
var leaseCheckMs = 60000;
var staleMs = 15000;
var retryWithinMs = 1000;
var provideWithinMs = 60000;
function program(options) {
  const { command, environment, singleInstance = false, isService = false, isWebApp = false, processType, socket } = options;
  return ({ mod, announce, reserveName }) => {
    const { claude, report, spawnCmod, isInstalledCopy, interfaces } = engineOf(mod);
    const [executable] = command;
    if (executable === undefined)
      throw new Error(`${mod.name}: the program has no command. Name the program on PATH and its arguments, such as ['preview-server', '--port', '0'].`);
    if (isService)
      for (const type of ["program", "service"])
        reserveName(type, basename3(executable), `${mod.name}: the service ${executable} is already added. Give each isService program its own executable.`);
    else if (singleInstance)
      reserveName("program", basename3(executable), `${mod.name}: the single instance of ${executable} is already added. Give each singleInstance program its own executable.`);
    const isElected = singleInstance || isService;
    if (isWebApp && !isElected)
      throw new Error(`${mod.name}: the web app ${executable} runs a copy per session, and your tailnet reaches one copy per computer. Add singleInstance: true or isService: true.`);
    if (processType !== undefined && !processTypes.includes(processType))
      throw new Error(`${mod.name}: ${executable}'s processType is ${String(processType)}. Give ${processTypes.join(" or ")}.`);
    if (processType !== undefined && !isService)
      throw new Error(`${mod.name}: ${executable}'s processType names the launchd class of a service. Add isService: true.`);
    if (socket !== undefined && !isService)
      throw new Error(`${mod.name}: ${executable}'s socket is held by a service manager. Add isService: true.`);
    const holderFlags = isWebApp ? ["--web-app"] : [];
    const serviceClass = [...processType === undefined ? [] : ["--process-type", processType], ...socket === undefined ? [] : ["--socket", socket]];
    const request = { argv: command, env: { CMOD_DATA: mod.dataFolder, CMOD_CACHE: mod.cacheFolder, ...environment } };
    let state = "stopped";
    let address;
    let failure;
    let exits = 0;
    const waiting = [];
    const failing = new Set;
    let isFollowing = false;
    let isWatching = false;
    let instance;
    let leaseCheck;
    let development;
    const isSharedProcess = isService && mod.name === cmodPluginName;
    const developmentSession = () => development ??= (async () => {
      if (isSharedProcess)
        return;
      const session = await claude.session.id();
      const listed = await claude.fs.read(developmentPath(await cmodStore(claude), session)).catch(ifMissing(undefined));
      if (listed === undefined)
        return;
      const { pluginDirs } = JSON.parse(listed);
      const root = (await claude.fs.stat(claude.plugin.root, { resolve: true })).realPath;
      return Array.isArray(pluginDirs) && pluginDirs.includes(root) ? session : undefined;
    })();
    const developmentBuild = async (session) => {
      if (session === undefined)
        return;
      const build = developmentProgramPath(await cmodStore(claude), session, basename3(executable));
      return (await claude.fs.stat(build).catch(ifMissing(undefined)))?.kind === "file" ? build : undefined;
    };
    const spawn = async (isOwnService, session) => {
      if (isOwnService)
        return spawnCmod(["program", mod.name, ...holderFlags, "--service", ...serviceClass, ...Object.keys(environment ?? {}).flatMap((name) => ["--env", name]), "--", ...command], environment);
      const developing = session === undefined ? [] : ["--development", session];
      if (isElected)
        return spawnCmod(["program", mod.name, ...holderFlags, ...developing, "--no-wait", "--", ...command], environment);
      const build = await developmentBuild(session);
      return claude.process.spawn(build === undefined ? request : { ...request, argv: [build, ...command.slice(1)] });
    };
    const instanceFile = () => instance ??= Promise.all([cmodStore(claude), isElected ? developmentSession() : undefined]).then(([store, session]) => instancePath(store, mod.name, basename3(executable), session));
    const following = (run) => void run.catch((error) => report({ id: `program:${executable}:follow`, message: `Could not follow the ${executable} program`, error }));
    const stop = (reason) => {
      address = undefined;
      state = "fatal";
      failure = new Error(`${mod.name}: the ${executable} program stopped: ${reason}`);
      const retry = () => {
        exits = 0;
        failure = undefined;
        start();
      };
      report({ id: `program:${executable}`, message: `The ${executable} program stopped`, description: reason, retry });
      for (const waiter of waiting.splice(0))
        waiter.reject(failure);
      for (const fail of failing)
        fail(failure);
      failing.clear();
    };
    const ownProvider = async (name) => {
      const session = await developmentSession();
      const found = await claude.cmod.call({ to: cmodPluginName, method: interfaceMethods.provider, input: { interface: name, mod: mod.name, program: basename3(executable), ...session === undefined ? {} : { session } } });
      if (found === null)
        return;
      return (await interfaces.providers(name)).find((each) => each["mod"] === found.mod && each["program"] === found.program && each["session"] === found.session && each["device"]?.id === found.device?.id);
    };
    const providedHere = async (name) => {
      const deadline = await claude.clock.now() + provideWithinMs;
      while (state !== "fatal") {
        const asked = await claude.clock.now();
        const own = await ownProvider(name).catch((error) => {
          if (isUnanswered(error))
            return;
          throw error;
        });
        if (own !== undefined)
          return own;
        const waited = await claude.clock.now() - asked;
        if (waited < providerHoldMs)
          await new Promise((resolve) => claude.clock.after(providerHoldMs - waited, resolve));
        if (await claude.clock.now() >= deadline)
          throw new Error(`${mod.name}: the ${executable} program did not provide ${name} within ${provideWithinMs / 1000} s, and it is ${state}.`);
      }
      throw failure;
    };
    const recordedInstance = async (file) => {
      const recorded = await claude.fs.read(file).catch(ifMissing(undefined));
      if (recorded === undefined)
        return;
      const instance = JSON.parse(recorded);
      const next = typeof instance.address === "string" ? addressOf(instance.address.trim()) : undefined;
      if (next === undefined)
        return {};
      return { address: typeof instance.tailnetUrl === "string" ? { ...next, tailnetUrl: instance.tailnetUrl } : next };
    };
    const show = (next) => {
      address = next;
      state = "running";
      exits = 0;
      for (const waiter of waiting.splice(0))
        waiter.resolve(next);
    };
    const noAddress = () => new Error(`${mod.name}: the ${executable} program printed no address, because it only provides interfaces. Reach them through provider(name).`);
    const started = () => {
      if (state !== "starting")
        return;
      state = "running";
      exits = 0;
      for (const waiter of waiting.splice(0))
        waiter.reject(noAddress());
    };
    const checkLease = (file) => leaseCheck ??= (async () => {
      if (!isFollowing || await isHeld(claude, `${file}.lock`, staleMs))
        return;
      isFollowing = false;
      start();
    })().finally(() => {
      leaseCheck = undefined;
    });
    const track = async (file) => {
      if (!isFollowing)
        return;
      const instance = await recordedInstance(file);
      if (instance?.address !== undefined)
        return show(instance.address);
      if (instance !== undefined)
        return started();
      address = undefined;
      state = "starting";
      claude.clock.after(Math.random() * retryWithinMs, () => following(checkLease(file)));
    };
    let trackedMs;
    const trackChanged = async (file) => {
      const changedMs = (await claude.fs.stat(file).catch(ifMissing(undefined)))?.mtimeMs;
      if (changedMs === undefined || changedMs === trackedMs)
        return;
      trackedMs = changedMs;
      await track(file);
    };
    const follow = async (file) => {
      isFollowing = true;
      if (!isWatching) {
        isWatching = true;
        const programs = interfaces.serveProvider(programsInterface);
        programs.onChange({ mod: mod.name, program: basename3(executable) }, () => following(track(file)));
        claude.clock.every(leaseCheckMs, () => following(checkLease(file).then(() => isFollowing && state === "starting" ? trackChanged(file) : undefined)));
      }
      await track(file);
    };
    const start = async () => {
      isFollowing = false;
      address = undefined;
      state = "starting";
      let pending = "";
      let lastError = "";
      let isShown = false;
      try {
        const session = await developmentSession();
        const isOwnService = isService && session === undefined && await isInstalledCopy();
        if (isElected && !isOwnService) {
          const file = await instanceFile();
          if (await isHeld(claude, `${file}.lock`, staleMs))
            return await follow(file);
        }
        for await (const piece of await spawn(isOwnService, session)) {
          if (piece.stream === "stderr") {
            lastError = piece.text.trim().split(`
`).at(-1) ?? lastError;
            continue;
          }
          if (isShown)
            continue;
          const lines = `${pending}${piece.text}`.split(`
`);
          pending = lines.pop() ?? "";
          for (const line of lines.slice(0, 1)) {
            if (isElected && line.trim() === "held")
              return await follow(await instanceFile());
            isShown = true;
            const next = addressOf(line.trim());
            if (isElected && line.trim() === "provided")
              started();
            else if (next === undefined) {
              stop(`its first line is "${line.trim()}". Write 127.0.0.1:<port> or unix:<socket path> as the first line on standard output.`);
              return;
            } else
              show(isWebApp ? (await recordedInstance(await instanceFile()))?.address ?? next : next);
          }
        }
      } catch (error) {
        lastError = messageOf(error);
      }
      address = undefined;
      exits += 1;
      const wait = backoffSeconds[exits - 1];
      if (wait === undefined) {
        stop(`it did not start again after ${backoffSeconds.length} tries: ${lastError === "" ? "no standard error" : lastError}.`);
        return;
      }
      state = "backoff";
      claude.clock.after(wait * 1000, () => void start());
    };
    const answer = () => {
      if (state === "running")
        return address === undefined ? Promise.reject(noAddress()) : Promise.resolve(address);
      if (state === "fatal")
        return Promise.reject(failure);
      if (state === "stopped")
        start();
      return new Promise((resolve, reject) => waiting.push({ resolve, reject }));
    };
    announce(`the ${executable} program`);
    claude.session.surfaces().then((surfaces) => {
      if (surfaces.length > 0 && state === "stopped")
        start();
    });
    return {
      get state() {
        return state;
      },
      ready() {
        return state === "running" && isFollowing ? instanceFile().then(track).then(answer) : answer();
      },
      provider(name) {
        if (!isElected)
          return Promise.reject(new Error(`${mod.name}: provider(${name}) needs the ${executable} program to run as singleInstance or isService, because only one copy of a program can provide an interface.`));
        if (state === "fatal")
          return Promise.reject(failure);
        if (state === "stopped")
          start();
        return new Promise((resolve, reject) => {
          failing.add(reject);
          providedHere(name).then((own) => resolve(own), reject).finally(() => failing.delete(reject));
        });
      }
    };
  };
}
function addressOf(line) {
  const tcp = /^127\.0\.0\.1:(\d{1,5})$/.exec(line);
  if (tcp !== null)
    return { url: `http://127.0.0.1:${tcp[1]}` };
  const unix = /^unix:(\/.+)$/.exec(line);
  if (unix?.[1] !== undefined)
    return { url: "http://localhost", socketPath: unix[1] };
  return;
}

// node_modules/@cmodjs/core/jobs/slash-command.js
import { parse as parse2 } from "./cmod-vendor.js";

// node_modules/@cmodjs/core/runtime/command-replies.js
var keptReplies = 200;
async function hashOf(text) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(new TextEncoder().encode(text))));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function repliesIn(row) {
  return row.split(": ").map((_part, index, parts) => parts.slice(index).join(": "));
}
function serveCommandReplies({ claude, router, name, command, registered, isImmediate, toast, markdownIn }) {
  const held = new Map;
  const toastId = `command:${command}`;
  let isTurnRunning = false;
  let toasted;
  const dismiss = () => {
    if (toasted === undefined)
      return;
    toasted = undefined;
    toast.dismiss(toastId);
  };
  const storeKey = async () => sessionKeyOf(name, "commandReplies", await claude.session.id());
  const kept = async (row) => {
    const replies = repliesIn(row);
    const reply = replies.find((each) => held.has(each));
    if (reply !== undefined)
      return held.get(reply);
    const stored = await claude.store.get(await storeKey());
    if (!isObject(stored))
      return;
    for (const each of replies) {
      const data = stored[await hashOf(each)];
      if (data !== undefined)
        return data;
    }
    return;
  };
  router.add("classic.UserPromptSubmit", async (e, next) => {
    isTurnRunning = true;
    return next(e);
  });
  router.add("classic.Stop", async (e, next) => {
    isTurnRunning = false;
    dismiss();
    return next(e);
  });
  router.add("ui.render", async (e, next) => {
    if (e.component !== "CommandOutput" || e.props.command !== registered())
      return next(e);
    if (toasted !== undefined && repliesIn(e.props.text).includes(toasted))
      dismiss();
    const data = await kept(e.props.text);
    if (data === undefined)
      return next(e);
    const table = claude.ui.resolve(e);
    return drawWith(table, () => elementOf(data, `${name}/command:`, () => {
      return;
    }), markdownIn(table, styledAt(e)));
  });
  return {
    async answered(text, element) {
      if (isImmediate && isTurnRunning) {
        toasted = text;
        toast(`/${command}`, { id: toastId, description: element ?? Markdown({ text }), duration: Infinity });
      }
      if (element === undefined)
        return;
      const data = elementData(element, () => -1);
      held.set(text, data);
      const key = await storeKey();
      const stored = await claude.store.get(key);
      const hash = await hashOf(text);
      const others = Object.entries(isObject(stored) ? stored : {}).filter(([each]) => each !== hash);
      await claude.store.set(key, Object.fromEntries([...others, [hash, data]].slice(-keptReplies)));
    }
  };
}

// node_modules/@cmodjs/core/jobs/permissions/find-project-scope.js
import { basename as basename4, dirname as dirname2, resolve as resolve6 } from "./cmod-vendor.js";

// node_modules/@cmodjs/core/utils/matches-glob.js
import { picomatch as picomatch2 } from "./cmod-vendor.js";

// node_modules/@cmodjs/core/jobs/permissions/match-target.js
import { basename as basename5 } from "./cmod-vendor.js";

// node_modules/@cmodjs/core/jobs/context.js
function withinDeadline(mod, deadline, subject, run) {
  return beforeDeadline(engineOf(mod).claude.clock, deadline, subject, () => Promise.resolve().then(run));
}

// node_modules/@cmodjs/core/jobs/slash-command.js
var deadline = { ms: 30000, job: "slashCommand" };
var commandName = /^[A-Za-z0-9_-]{1,64}$/;
function slashCommand(options) {
  const { name, description, argumentHint, immediate, reply } = options;
  return (job) => {
    const { mod, announce, reserveName } = job;
    const { claude, router, report, answerInput, markdownIn } = engineOf(mod);
    if (!commandName.test(name))
      throw new Error(`${mod.name}: "${name}" is not a slash command name. Use 1 to 64 letters, digits, "_", or "-", without the slash.`);
    const reserved = reserveName("slashCommand", name, `${mod.name}: the slash command /${name} is already added. Give each slashCommand its own name.`);
    let registered;
    claude.command.register({ name, description, ...argumentHint === undefined ? {} : { argumentHint }, ...immediate === undefined ? {} : { immediate } }).then(({ command }) => {
      registered = command;
    }, (error) => {
      report({ id: `command:${name}`, message: `/${name} is not added`, error });
    });
    announce(`/${name}`);
    const replies = serveCommandReplies({ claude, router, name: mod.name, command: name, registered: () => registered, isImmediate: immediate === true, toast: mod.toast, markdownIn });
    const answering = router.add("command.run", async (e, next) => {
      if (e.command !== registered)
        return next(e);
      try {
        return await answerInput(async () => {
          const answered = await withinDeadline(mod, deadline, `/${name}`, () => reply({ args: e.args, positionals: splitWords(e.args) }, mod));
          const text = typeof answered === "string" ? answered : answered?.text;
          if (text !== undefined)
            await replies.answered(text, answered !== undefined && typeof answered !== "string" && "element" in answered ? answered.element : undefined);
          return answerOf(mod.name, answered);
        }, () => next(e));
      } catch (error) {
        return { text: `/${name} failed: ${oneLine(error)}` };
      }
    });
    return {
      name,
      remove() {
        answering.remove();
        reserved.remove();
      }
    };
  };
}
function answerOf(name, reply) {
  if (reply === undefined)
    return {};
  if (typeof reply === "string")
    return { text: reply };
  return { ...reply.text === undefined ? {} : { text: reply.text }, ...reply.note === undefined ? {} : { context: [modNote(name, reply.note)] } };
}
function splitWords(args) {
  return parse2(args, (key) => `$${key}`).flatMap((entry) => {
    if (typeof entry === "string")
      return [entry];
    if ("comment" in entry)
      return [];
    if (entry.op === "glob")
      return [entry.pattern];
    return [entry.op];
  });
}
function oneLine(error) {
  return messageOf(error).replace(/\s*\n\s*/g, " ");
}

// node_modules/@cmodjs/core/ui/markdown.js
import { fromMarkdown, gfm, gfmFromMarkdown, toString } from "./cmod-vendor-markdown.js";
function blockKind(name, markdown) {
  return { name, markdown, createReader };
}
var Heading = blockKind("Heading", "heading");
var Paragraph = blockKind("Paragraph", "paragraph");
var CodeBlock = blockKind("CodeBlock", "code");
var BlockQuote = blockKind("BlockQuote", "blockquote");
var List2 = blockKind("List", "list");
var Table = blockKind("Table", "table");
var ThematicBreak = blockKind("ThematicBreak", "thematicBreak");
var HtmlBlock = blockKind("HtmlBlock", "html");
var Details = blockKind("Details", "details");
var Attachment = blockKind("Attachment", "attachment");
var keptReplies2 = 64;
var keptChars = 2000000;
var extensions = [gfm()];
var mdastExtensions = [gfmFromMarkdown()];
var lineByLine = new Set(["list", "listItem", "blockquote", "table", "tableRow"]);
var definitions = new Set(["definition", "footnoteDefinition"]);
var blankLine = /\n[^\S\n]*\n/;
var fence = /^ {0,3}(`{3}|~{3})/;
var detailsOpen = /^<details\b([^>]*)>/i;
var detailsTags = /<(\/?)details\b/gi;
var detailsSummary = /^\s*<summary\b[^>]*>([\s\S]*?)<\/summary\s*>/i;
var detailsEnd = /<\/details\s*>\s*$/i;
function createReader() {
  const byText = new Map;
  const growing = new Map;
  let chars = 0;
  const remember = (text, blocks) => {
    byText.set(text, blocks);
    chars += text.length;
    for (const [kept] of byText) {
      if (chars <= keptChars)
        break;
      byText.delete(kept);
      chars -= kept.length;
    }
  };
  const grew = (replyId, reply) => {
    growing.delete(replyId);
    growing.set(replyId, reply);
    if (growing.size > keptReplies2)
      growing.delete(growing.keys().next().value);
  };
  const blocksOf = (text, replyId) => {
    const known = byText.get(text);
    if (known !== undefined) {
      byText.delete(text);
      byText.set(text, known);
      return { blocks: known, isGrowing: false };
    }
    const earlier = replyId === undefined ? undefined : growing.get(replyId);
    const isGrowing = earlier !== undefined && text.startsWith(earlier.text);
    const blocks = isGrowing ? grown(earlier, text) : parsed(text, 0);
    remember(text, blocks);
    if (replyId !== undefined && (earlier === undefined || isGrowing))
      grew(replyId, { text, blocks });
    return { blocks, isGrowing };
  };
  return (text, renderOf, replyId) => {
    const { blocks, isGrowing } = blocksOf(text, replyId);
    const extendable = isGrowing ? firstExtendable(blocks, text) : blocks.length;
    const pieces = [];
    let run;
    const endRun = () => {
      if (run !== undefined)
        pieces.push({ text: text.slice(run.start, run.end), start: run.start, end: run.end });
      run = undefined;
    };
    blocks.forEach((block, index) => {
      const render = index < extendable ? renderOf(block.type) : undefined;
      if (render !== undefined) {
        endRun();
        pieces.push({ render, props: block.props, start: block.start, end: block.end });
        return;
      }
      run = { start: run?.start ?? block.start, end: block.end };
    });
    endRun();
    return pieces;
  };
}
function grown(earlier, text) {
  if (earlier.blocks.some((block) => block.hasDefinition))
    return parsed(text, 0);
  const extendable = firstExtendable(earlier.blocks, earlier.text);
  const from = text.lastIndexOf(`
`, (earlier.blocks[extendable]?.start ?? 0) - 1) + 1;
  const blocks = [...earlier.blocks.slice(0, extendable), ...parsed(text.slice(from), from)];
  return blocks.some((block) => block.hasDefinition) ? parsed(text, 0) : blocks;
}
function firstExtendable(blocks, text) {
  return blocks.findLastIndex((block, index) => isFinished(block, blocks[index + 1], text)) + 1;
}
function isFinished(block, below, text) {
  if (below === undefined)
    return false;
  if (block.isClosed)
    return true;
  if (!blankLine.test(text.slice(block.end, below.start)))
    return false;
  return !block.canSpanBlankLines || text.includes(`
`, below.start);
}
function parsed(text, offset) {
  const nodes = fromMarkdown(text, { extensions, mdastExtensions }).children;
  const blocks = [];
  for (let index = 0;index < nodes.length; index++) {
    const node = nodes[index];
    const closing = detailsClosing(nodes, index);
    const last = nodes[closing ?? nodes.length - 1];
    const isDetails = closing !== undefined || isDetailsOpening(node);
    const start = node.position?.start.offset ?? 0;
    const end = isDetails ? last.position?.end.offset ?? text.length : node.position?.end.offset ?? text.length;
    const source = text.slice(start, end);
    if (isDetails) {
      blocks.push({ type: "details", start: offset + start, end: offset + end, isClosed: closing !== undefined, canSpanBlankLines: false, hasDefinition: nodes.slice(index, (closing ?? nodes.length - 1) + 1).some(containsDefinition), props: detailsProps(source) });
      index = closing ?? nodes.length;
      continue;
    }
    const attached = attachmentOf(node);
    if (attached !== undefined) {
      blocks.push({ type: "attachment", start: offset + start, end: offset + end, isClosed: false, canSpanBlankLines: false, hasDefinition: false, props: { text: plainText(node), source, ...attached } });
      continue;
    }
    const isFenced = node.type === "code" && fence.test(source);
    blocks.push({
      type: node.type,
      start: offset + start,
      end: offset + end,
      isClosed: node.type === "heading" || node.type === "thematicBreak" || isFenced,
      canSpanBlankLines: node.type === "list" || node.type === "code" && !isFenced,
      hasDefinition: containsDefinition(node),
      props: propsOf(node, source)
    });
  }
  return blocks;
}
function isDetailsOpening(node) {
  return node.type === "html" && detailsOpen.test(node.value);
}
function detailsClosing(nodes, from) {
  if (!isDetailsOpening(nodes[from]))
    return;
  let depth = 0;
  for (let index = from;index < nodes.length; index++) {
    const node = nodes[index];
    if (node.type !== "html")
      continue;
    for (const tag of node.value.matchAll(detailsTags))
      depth += tag[1] === "/" ? -1 : 1;
    if (depth <= 0)
      return index;
  }
  return;
}
function detailsProps(source) {
  const [open = "", attributes = ""] = detailsOpen.exec(source) ?? [];
  const rest = source.slice(open.length);
  const summary = detailsSummary.exec(rest);
  const body = rest.slice(summary?.[0].length ?? 0).replace(detailsEnd, "").trim();
  return { text: body, source, summary: summary?.[1]?.trim() ?? "", body, isOpen: /\bopen\b/i.test(attributes) };
}
function containsDefinition(node) {
  return definitions.has(node.type) || "children" in node && node.children.some(containsDefinition);
}
function propsOf(node, source) {
  const block = { text: plainText(node), source };
  if (node.type === "heading")
    return { ...block, depth: node.depth };
  if (node.type === "code")
    return { ...block, lang: node.lang ?? undefined, meta: node.meta ?? undefined, value: node.value };
  if (node.type === "list")
    return { ...block, ordered: node.ordered === true, start: node.start ?? undefined, spread: node.spread === true };
  if (node.type === "table")
    return { ...block, align: node.align ?? [] };
  if (node.type === "html")
    return { ...block, value: node.value };
  return block;
}
var attachmentLink = "attachment:";
function attachmentOf(node) {
  if (node.type !== "paragraph")
    return;
  const [only, ...more] = node.children.filter((child) => child.type !== "text" || child.value.trim() !== "");
  if (only === undefined || more.length > 0 || only.type !== "image" && only.type !== "link" || !only.url.startsWith(attachmentLink))
    return;
  const attachment = only.url.slice(attachmentLink.length);
  if (attachment === "")
    return;
  return { attachment, label: only.type === "image" ? only.alt ?? "" : toString(only), isImage: only.type === "image" };
}
function plainText(node) {
  if (!("children" in node) || !lineByLine.has(node.type))
    return toString(node);
  return node.children.map(plainText).join(node.type === "tableRow" ? "\t" : `
`);
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/vendor/json-schema/deep-compare-strict.js
function deepCompareStrict(a, b) {
  const typeofa = typeof a;
  if (typeofa !== typeof b) {
    return false;
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) {
      return false;
    }
    const length = a.length;
    if (length !== b.length) {
      return false;
    }
    for (let i = 0;i < length; i++) {
      if (!deepCompareStrict(a[i], b[i])) {
        return false;
      }
    }
    return true;
  }
  if (typeofa === "object") {
    if (!a || !b) {
      return a === b;
    }
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    const length = aKeys.length;
    if (length !== bKeys.length) {
      return false;
    }
    for (const k of aKeys) {
      if (!deepCompareStrict(a[k], b[k])) {
        return false;
      }
    }
    return true;
  }
  return a === b;
}
// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/vendor/json-schema/pointer.js
function encodePointer(p) {
  return encodeURI(escapePointer(p));
}
function escapePointer(p) {
  return p.replace(/~/g, "~0").replace(/\//g, "~1");
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/vendor/json-schema/dereference.js
var schemaArrayKeyword = {
  prefixItems: true,
  items: true,
  allOf: true,
  anyOf: true,
  oneOf: true
};
var schemaMapKeyword = {
  $defs: true,
  definitions: true,
  properties: true,
  patternProperties: true,
  dependentSchemas: true
};
var ignoredKeyword = {
  id: true,
  $id: true,
  $ref: true,
  $schema: true,
  $anchor: true,
  $vocabulary: true,
  $comment: true,
  default: true,
  enum: true,
  const: true,
  required: true,
  type: true,
  maximum: true,
  minimum: true,
  exclusiveMaximum: true,
  exclusiveMinimum: true,
  multipleOf: true,
  maxLength: true,
  minLength: true,
  pattern: true,
  format: true,
  maxItems: true,
  minItems: true,
  uniqueItems: true,
  maxProperties: true,
  minProperties: true
};
var initialBaseURI = typeof self !== "undefined" && self.location && self.location.origin !== "null" ? new URL(self.location.origin + self.location.pathname + location.search) : new URL("https://github.com/cfworker");
function dereference(schema, lookup = Object.create(null), baseURI = initialBaseURI, basePointer = "") {
  if (schema && typeof schema === "object" && !Array.isArray(schema)) {
    const id = schema.$id || schema.id;
    if (id) {
      const url = new URL(id, baseURI.href);
      if (url.hash.length > 1) {
        lookup[url.href] = schema;
      } else {
        url.hash = "";
        if (basePointer === "") {
          baseURI = url;
        } else {
          dereference(schema, lookup, baseURI);
        }
      }
    }
  } else if (schema !== true && schema !== false) {
    return lookup;
  }
  const schemaURI = baseURI.href + (basePointer ? "#" + basePointer : "");
  if (lookup[schemaURI] !== undefined) {
    throw new Error(`Duplicate schema URI "${schemaURI}".`);
  }
  lookup[schemaURI] = schema;
  if (schema === true || schema === false) {
    return lookup;
  }
  if (schema.__absolute_uri__ === undefined) {
    Object.defineProperty(schema, "__absolute_uri__", {
      enumerable: false,
      value: schemaURI
    });
  }
  if (schema.$ref && schema.__absolute_ref__ === undefined) {
    const url = new URL(schema.$ref, baseURI.href);
    url.hash = url.hash;
    Object.defineProperty(schema, "__absolute_ref__", {
      enumerable: false,
      value: url.href
    });
  }
  if (schema.$recursiveRef && schema.__absolute_recursive_ref__ === undefined) {
    const url = new URL(schema.$recursiveRef, baseURI.href);
    url.hash = url.hash;
    Object.defineProperty(schema, "__absolute_recursive_ref__", {
      enumerable: false,
      value: url.href
    });
  }
  if (schema.$anchor) {
    const url = new URL("#" + schema.$anchor, baseURI.href);
    lookup[url.href] = schema;
  }
  for (let key in schema) {
    if (ignoredKeyword[key]) {
      continue;
    }
    const keyBase = `${basePointer}/${encodePointer(key)}`;
    const subSchema = schema[key];
    if (Array.isArray(subSchema)) {
      if (schemaArrayKeyword[key]) {
        const length = subSchema.length;
        for (let i = 0;i < length; i++) {
          dereference(subSchema[i], lookup, baseURI, `${keyBase}/${i}`);
        }
      }
    } else if (schemaMapKeyword[key]) {
      for (let subKey in subSchema) {
        dereference(subSchema[subKey], lookup, baseURI, `${keyBase}/${encodePointer(subKey)}`);
      }
    } else {
      dereference(subSchema, lookup, baseURI, keyBase);
    }
  }
  return lookup;
}
// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/vendor/json-schema/format.js
var DATE = /^(\d\d\d\d)-(\d\d)-(\d\d)$/;
var DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
var TIME = /^(\d\d):(\d\d):(\d\d)(\.\d+)?(z|[+-]\d\d(?::?\d\d)?)?$/i;
var HOSTNAME = /^(?=.{1,253}\.?$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[-0-9a-z]{0,61}[0-9a-z])?)*\.?$/i;
var URIREF = /^(?:[a-z][a-z0-9+\-.]*:)?(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'"()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?(?:\?(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
var URITEMPLATE = /^(?:(?:[^\x00-\x20"'<>%\\^`{|}]|%[0-9a-f]{2})|\{[+#./;?&=,!@|]?(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?(?:,(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?)*\})*$/i;
var URL_ = /^(?:(?:https?|ftp):\/\/)(?:\S+(?::\S*)?@)?(?:(?!10(?:\.\d{1,3}){3})(?!127(?:\.\d{1,3}){3})(?!169\.254(?:\.\d{1,3}){2})(?!192\.168(?:\.\d{1,3}){2})(?!172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}(?:\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4]))|(?:(?:[a-z\u{00a1}-\u{ffff}0-9]+-?)*[a-z\u{00a1}-\u{ffff}0-9]+)(?:\.(?:[a-z\u{00a1}-\u{ffff}0-9]+-?)*[a-z\u{00a1}-\u{ffff}0-9]+)*(?:\.(?:[a-z\u{00a1}-\u{ffff}]{2,})))(?::\d{2,5})?(?:\/[^\s]*)?$/iu;
var UUID = /^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
var JSON_POINTER = /^(?:\/(?:[^~/]|~0|~1)*)*$/;
var JSON_POINTER_URI_FRAGMENT = /^#(?:\/(?:[a-z0-9_\-.!$&'()*+,;:=@]|%[0-9a-f]{2}|~0|~1)*)*$/i;
var RELATIVE_JSON_POINTER = /^(?:0|[1-9][0-9]*)(?:#|(?:\/(?:[^~/]|~0|~1)*)*)$/;
var EMAIL = (input) => {
  if (input[0] === '"')
    return false;
  const [name, host, ...rest] = input.split("@");
  if (!name || !host || rest.length !== 0 || name.length > 64 || host.length > 253)
    return false;
  if (name[0] === "." || name.endsWith(".") || name.includes(".."))
    return false;
  if (!/^[a-z0-9.-]+$/i.test(host) || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(name))
    return false;
  return host.split(".").every((part) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(part));
};
var IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/;
var IPV6 = /^((([0-9a-f]{1,4}:){7}([0-9a-f]{1,4}|:))|(([0-9a-f]{1,4}:){6}(:[0-9a-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){5}(((:[0-9a-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){4}(((:[0-9a-f]{1,4}){1,3})|((:[0-9a-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){3}(((:[0-9a-f]{1,4}){1,4})|((:[0-9a-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){2}(((:[0-9a-f]{1,4}){1,5})|((:[0-9a-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){1}(((:[0-9a-f]{1,4}){1,6})|((:[0-9a-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9a-f]{1,4}){1,7})|((:[0-9a-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))$/i;
var DURATION = (input) => input.length > 1 && input.length < 80 && (/^P\d+([.,]\d+)?W$/.test(input) || /^P[\dYMDTHS]*(\d[.,]\d+)?[YMDHS]$/.test(input) && /^P([.,\d]+Y)?([.,\d]+M)?([.,\d]+D)?(T([.,\d]+H)?([.,\d]+M)?([.,\d]+S)?)?$/.test(input));
function bind2(r) {
  return r.test.bind(r);
}
var format = {
  date,
  time: time.bind(undefined, false),
  "date-time": date_time,
  duration: DURATION,
  uri,
  "uri-reference": bind2(URIREF),
  "uri-template": bind2(URITEMPLATE),
  url: bind2(URL_),
  email: EMAIL,
  hostname: bind2(HOSTNAME),
  ipv4: bind2(IPV4),
  ipv6: bind2(IPV6),
  regex,
  uuid: bind2(UUID),
  "json-pointer": bind2(JSON_POINTER),
  "json-pointer-uri-fragment": bind2(JSON_POINTER_URI_FRAGMENT),
  "relative-json-pointer": bind2(RELATIVE_JSON_POINTER)
};
function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}
function date(str) {
  const matches = str.match(DATE);
  if (!matches)
    return false;
  const year = +matches[1];
  const month = +matches[2];
  const day = +matches[3];
  return month >= 1 && month <= 12 && day >= 1 && day <= (month == 2 && isLeapYear(year) ? 29 : DAYS[month]);
}
function time(full, str) {
  const matches = str.match(TIME);
  if (!matches)
    return false;
  const hour = +matches[1];
  const minute = +matches[2];
  const second = +matches[3];
  const timeZone = !!matches[5];
  return (hour <= 23 && minute <= 59 && second <= 59 || hour == 23 && minute == 59 && second == 60) && (!full || timeZone);
}
var DATE_TIME_SEPARATOR = /t|\s/i;
function date_time(str) {
  const dateTime = str.split(DATE_TIME_SEPARATOR);
  return dateTime.length == 2 && date(dateTime[0]) && time(true, dateTime[1]);
}
var NOT_URI_FRAGMENT = /\/|:/;
var URI_PATTERN = /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
function uri(str) {
  return NOT_URI_FRAGMENT.test(str) && URI_PATTERN.test(str);
}
var Z_ANCHOR = /[^\\]\\Z/;
function regex(str) {
  if (Z_ANCHOR.test(str))
    return false;
  try {
    new RegExp(str, "u");
    return true;
  } catch (e) {
    return false;
  }
}
// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/vendor/json-schema/types.js
var OutputFormat;
(function(OutputFormat) {
  OutputFormat[OutputFormat["Flag"] = 1] = "Flag";
  OutputFormat[OutputFormat["Basic"] = 2] = "Basic";
  OutputFormat[OutputFormat["Detailed"] = 4] = "Detailed";
})(OutputFormat || (OutputFormat = {}));
// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/vendor/json-schema/ucs2-length.js
function ucs2length(s) {
  let result = 0;
  let length = s.length;
  let index = 0;
  let charCode;
  while (index < length) {
    result++;
    charCode = s.charCodeAt(index++);
    if (charCode >= 55296 && charCode <= 56319 && index < length) {
      charCode = s.charCodeAt(index);
      if ((charCode & 64512) == 56320) {
        index++;
      }
    }
  }
  return result;
}
// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/vendor/json-schema/validate.js
function validate(instance, schema, draft = "2019-09", lookup = dereference(schema), shortCircuit = true, recursiveAnchor = null, instanceLocation = "#", schemaLocation = "#", evaluated = Object.create(null)) {
  if (schema === true) {
    return { valid: true, errors: [] };
  }
  if (schema === false) {
    return {
      valid: false,
      errors: [
        {
          instanceLocation,
          keyword: "false",
          keywordLocation: instanceLocation,
          error: "False boolean schema."
        }
      ]
    };
  }
  const rawInstanceType = typeof instance;
  let instanceType;
  switch (rawInstanceType) {
    case "boolean":
    case "number":
    case "string":
      instanceType = rawInstanceType;
      break;
    case "object":
      if (instance === null) {
        instanceType = "null";
      } else if (Array.isArray(instance)) {
        instanceType = "array";
      } else {
        instanceType = "object";
      }
      break;
    default:
      throw new Error(`Instances of "${rawInstanceType}" type are not supported.`);
  }
  const { $ref, $recursiveRef, $recursiveAnchor, type: $type, const: $const, enum: $enum, required: $required, not: $not, anyOf: $anyOf, allOf: $allOf, oneOf: $oneOf, if: $if, then: $then, else: $else, format: $format, properties: $properties, patternProperties: $patternProperties, additionalProperties: $additionalProperties, unevaluatedProperties: $unevaluatedProperties, minProperties: $minProperties, maxProperties: $maxProperties, propertyNames: $propertyNames, dependentRequired: $dependentRequired, dependentSchemas: $dependentSchemas, dependencies: $dependencies, prefixItems: $prefixItems, items: $items, additionalItems: $additionalItems, unevaluatedItems: $unevaluatedItems, contains: $contains, minContains: $minContains, maxContains: $maxContains, minItems: $minItems, maxItems: $maxItems, uniqueItems: $uniqueItems, minimum: $minimum, maximum: $maximum, exclusiveMinimum: $exclusiveMinimum, exclusiveMaximum: $exclusiveMaximum, multipleOf: $multipleOf, minLength: $minLength, maxLength: $maxLength, pattern: $pattern, __absolute_ref__, __absolute_recursive_ref__ } = schema;
  const errors = [];
  if ($recursiveAnchor === true && recursiveAnchor === null) {
    recursiveAnchor = schema;
  }
  if ($recursiveRef === "#") {
    const refSchema = recursiveAnchor === null ? lookup[__absolute_recursive_ref__] : recursiveAnchor;
    const keywordLocation = `${schemaLocation}/$recursiveRef`;
    const result = validate(instance, recursiveAnchor === null ? schema : recursiveAnchor, draft, lookup, shortCircuit, refSchema, instanceLocation, keywordLocation, evaluated);
    if (!result.valid) {
      errors.push({
        instanceLocation,
        keyword: "$recursiveRef",
        keywordLocation,
        error: "A subschema had errors."
      }, ...result.errors);
    }
  }
  if ($ref !== undefined) {
    const uri = __absolute_ref__ || $ref;
    const refSchema = lookup[uri];
    if (refSchema === undefined) {
      let message = `Unresolved $ref "${$ref}".`;
      if (__absolute_ref__ && __absolute_ref__ !== $ref) {
        message += `  Absolute URI "${__absolute_ref__}".`;
      }
      message += `
Known schemas:
- ${Object.keys(lookup).join(`
- `)}`;
      throw new Error(message);
    }
    const keywordLocation = `${schemaLocation}/$ref`;
    const result = validate(instance, refSchema, draft, lookup, shortCircuit, recursiveAnchor, instanceLocation, keywordLocation, evaluated);
    if (!result.valid) {
      errors.push({
        instanceLocation,
        keyword: "$ref",
        keywordLocation,
        error: "A subschema had errors."
      }, ...result.errors);
    }
    if (draft === "4" || draft === "7") {
      return { valid: errors.length === 0, errors };
    }
  }
  if (Array.isArray($type)) {
    let length = $type.length;
    let valid = false;
    for (let i = 0;i < length; i++) {
      if (instanceType === $type[i] || $type[i] === "integer" && instanceType === "number" && instance % 1 === 0 && instance === instance) {
        valid = true;
        break;
      }
    }
    if (!valid) {
      errors.push({
        instanceLocation,
        keyword: "type",
        keywordLocation: `${schemaLocation}/type`,
        error: `Instance type "${instanceType}" is invalid. Expected "${$type.join('", "')}".`
      });
    }
  } else if ($type === "integer") {
    if (instanceType !== "number" || instance % 1 || instance !== instance) {
      errors.push({
        instanceLocation,
        keyword: "type",
        keywordLocation: `${schemaLocation}/type`,
        error: `Instance type "${instanceType}" is invalid. Expected "${$type}".`
      });
    }
  } else if ($type !== undefined && instanceType !== $type) {
    errors.push({
      instanceLocation,
      keyword: "type",
      keywordLocation: `${schemaLocation}/type`,
      error: `Instance type "${instanceType}" is invalid. Expected "${$type}".`
    });
  }
  if ($const !== undefined) {
    if (instanceType === "object" || instanceType === "array") {
      if (!deepCompareStrict(instance, $const)) {
        errors.push({
          instanceLocation,
          keyword: "const",
          keywordLocation: `${schemaLocation}/const`,
          error: `Instance does not match ${JSON.stringify($const)}.`
        });
      }
    } else if (instance !== $const) {
      errors.push({
        instanceLocation,
        keyword: "const",
        keywordLocation: `${schemaLocation}/const`,
        error: `Instance does not match ${JSON.stringify($const)}.`
      });
    }
  }
  if ($enum !== undefined) {
    if (instanceType === "object" || instanceType === "array") {
      if (!$enum.some((value) => deepCompareStrict(instance, value))) {
        errors.push({
          instanceLocation,
          keyword: "enum",
          keywordLocation: `${schemaLocation}/enum`,
          error: `Instance does not match any of ${JSON.stringify($enum)}.`
        });
      }
    } else if (!$enum.some((value) => instance === value)) {
      errors.push({
        instanceLocation,
        keyword: "enum",
        keywordLocation: `${schemaLocation}/enum`,
        error: `Instance does not match any of ${JSON.stringify($enum)}.`
      });
    }
  }
  if ($not !== undefined) {
    const keywordLocation = `${schemaLocation}/not`;
    const result = validate(instance, $not, draft, lookup, shortCircuit, recursiveAnchor, instanceLocation, keywordLocation);
    if (result.valid) {
      errors.push({
        instanceLocation,
        keyword: "not",
        keywordLocation,
        error: 'Instance matched "not" schema.'
      });
    }
  }
  let subEvaluateds = [];
  if ($anyOf !== undefined) {
    const keywordLocation = `${schemaLocation}/anyOf`;
    const errorsLength = errors.length;
    let anyValid = false;
    for (let i = 0;i < $anyOf.length; i++) {
      const subSchema = $anyOf[i];
      const subEvaluated = Object.create(evaluated);
      const result = validate(instance, subSchema, draft, lookup, shortCircuit, $recursiveAnchor === true ? recursiveAnchor : null, instanceLocation, `${keywordLocation}/${i}`, subEvaluated);
      errors.push(...result.errors);
      anyValid = anyValid || result.valid;
      if (result.valid) {
        subEvaluateds.push(subEvaluated);
      }
    }
    if (anyValid) {
      errors.length = errorsLength;
    } else {
      errors.splice(errorsLength, 0, {
        instanceLocation,
        keyword: "anyOf",
        keywordLocation,
        error: "Instance does not match any subschemas."
      });
    }
  }
  if ($allOf !== undefined) {
    const keywordLocation = `${schemaLocation}/allOf`;
    const errorsLength = errors.length;
    let allValid = true;
    for (let i = 0;i < $allOf.length; i++) {
      const subSchema = $allOf[i];
      const subEvaluated = Object.create(evaluated);
      const result = validate(instance, subSchema, draft, lookup, shortCircuit, $recursiveAnchor === true ? recursiveAnchor : null, instanceLocation, `${keywordLocation}/${i}`, subEvaluated);
      errors.push(...result.errors);
      allValid = allValid && result.valid;
      if (result.valid) {
        subEvaluateds.push(subEvaluated);
      }
    }
    if (allValid) {
      errors.length = errorsLength;
    } else {
      errors.splice(errorsLength, 0, {
        instanceLocation,
        keyword: "allOf",
        keywordLocation,
        error: `Instance does not match every subschema.`
      });
    }
  }
  if ($oneOf !== undefined) {
    const keywordLocation = `${schemaLocation}/oneOf`;
    const errorsLength = errors.length;
    const matches = $oneOf.filter((subSchema, i) => {
      const subEvaluated = Object.create(evaluated);
      const result = validate(instance, subSchema, draft, lookup, shortCircuit, $recursiveAnchor === true ? recursiveAnchor : null, instanceLocation, `${keywordLocation}/${i}`, subEvaluated);
      errors.push(...result.errors);
      if (result.valid) {
        subEvaluateds.push(subEvaluated);
      }
      return result.valid;
    }).length;
    if (matches === 1) {
      errors.length = errorsLength;
    } else {
      errors.splice(errorsLength, 0, {
        instanceLocation,
        keyword: "oneOf",
        keywordLocation,
        error: `Instance does not match exactly one subschema (${matches} matches).`
      });
    }
  }
  if (instanceType === "object" || instanceType === "array") {
    Object.assign(evaluated, ...subEvaluateds);
  }
  if ($if !== undefined) {
    const keywordLocation = `${schemaLocation}/if`;
    const conditionResult = validate(instance, $if, draft, lookup, shortCircuit, recursiveAnchor, instanceLocation, keywordLocation, evaluated).valid;
    if (conditionResult) {
      if ($then !== undefined) {
        const thenResult = validate(instance, $then, draft, lookup, shortCircuit, recursiveAnchor, instanceLocation, `${schemaLocation}/then`, evaluated);
        if (!thenResult.valid) {
          errors.push({
            instanceLocation,
            keyword: "if",
            keywordLocation,
            error: `Instance does not match "then" schema.`
          }, ...thenResult.errors);
        }
      }
    } else if ($else !== undefined) {
      const elseResult = validate(instance, $else, draft, lookup, shortCircuit, recursiveAnchor, instanceLocation, `${schemaLocation}/else`, evaluated);
      if (!elseResult.valid) {
        errors.push({
          instanceLocation,
          keyword: "if",
          keywordLocation,
          error: `Instance does not match "else" schema.`
        }, ...elseResult.errors);
      }
    }
  }
  if (instanceType === "object") {
    if ($required !== undefined) {
      for (const key of $required) {
        if (!(key in instance)) {
          errors.push({
            instanceLocation,
            keyword: "required",
            keywordLocation: `${schemaLocation}/required`,
            error: `Instance does not have required property "${key}".`
          });
        }
      }
    }
    const keys = Object.keys(instance);
    if ($minProperties !== undefined && keys.length < $minProperties) {
      errors.push({
        instanceLocation,
        keyword: "minProperties",
        keywordLocation: `${schemaLocation}/minProperties`,
        error: `Instance does not have at least ${$minProperties} properties.`
      });
    }
    if ($maxProperties !== undefined && keys.length > $maxProperties) {
      errors.push({
        instanceLocation,
        keyword: "maxProperties",
        keywordLocation: `${schemaLocation}/maxProperties`,
        error: `Instance does not have at least ${$maxProperties} properties.`
      });
    }
    if ($propertyNames !== undefined) {
      const keywordLocation = `${schemaLocation}/propertyNames`;
      for (const key in instance) {
        const subInstancePointer = `${instanceLocation}/${encodePointer(key)}`;
        const result = validate(key, $propertyNames, draft, lookup, shortCircuit, recursiveAnchor, subInstancePointer, keywordLocation);
        if (!result.valid) {
          errors.push({
            instanceLocation,
            keyword: "propertyNames",
            keywordLocation,
            error: `Property name "${key}" does not match schema.`
          }, ...result.errors);
        }
      }
    }
    if ($dependentRequired !== undefined) {
      const keywordLocation = `${schemaLocation}/dependantRequired`;
      for (const key in $dependentRequired) {
        if (key in instance) {
          const required = $dependentRequired[key];
          for (const dependantKey of required) {
            if (!(dependantKey in instance)) {
              errors.push({
                instanceLocation,
                keyword: "dependentRequired",
                keywordLocation,
                error: `Instance has "${key}" but does not have "${dependantKey}".`
              });
            }
          }
        }
      }
    }
    if ($dependentSchemas !== undefined) {
      for (const key in $dependentSchemas) {
        const keywordLocation = `${schemaLocation}/dependentSchemas`;
        if (key in instance) {
          const result = validate(instance, $dependentSchemas[key], draft, lookup, shortCircuit, recursiveAnchor, instanceLocation, `${keywordLocation}/${encodePointer(key)}`, evaluated);
          if (!result.valid) {
            errors.push({
              instanceLocation,
              keyword: "dependentSchemas",
              keywordLocation,
              error: `Instance has "${key}" but does not match dependant schema.`
            }, ...result.errors);
          }
        }
      }
    }
    if ($dependencies !== undefined) {
      const keywordLocation = `${schemaLocation}/dependencies`;
      for (const key in $dependencies) {
        if (key in instance) {
          const propsOrSchema = $dependencies[key];
          if (Array.isArray(propsOrSchema)) {
            for (const dependantKey of propsOrSchema) {
              if (!(dependantKey in instance)) {
                errors.push({
                  instanceLocation,
                  keyword: "dependencies",
                  keywordLocation,
                  error: `Instance has "${key}" but does not have "${dependantKey}".`
                });
              }
            }
          } else {
            const result = validate(instance, propsOrSchema, draft, lookup, shortCircuit, recursiveAnchor, instanceLocation, `${keywordLocation}/${encodePointer(key)}`);
            if (!result.valid) {
              errors.push({
                instanceLocation,
                keyword: "dependencies",
                keywordLocation,
                error: `Instance has "${key}" but does not match dependant schema.`
              }, ...result.errors);
            }
          }
        }
      }
    }
    const thisEvaluated = Object.create(null);
    let stop = false;
    if ($properties !== undefined) {
      const keywordLocation = `${schemaLocation}/properties`;
      for (const key in $properties) {
        if (!(key in instance)) {
          continue;
        }
        const subInstancePointer = `${instanceLocation}/${encodePointer(key)}`;
        const result = validate(instance[key], $properties[key], draft, lookup, shortCircuit, recursiveAnchor, subInstancePointer, `${keywordLocation}/${encodePointer(key)}`);
        if (result.valid) {
          evaluated[key] = thisEvaluated[key] = true;
        } else {
          stop = shortCircuit;
          errors.push({
            instanceLocation,
            keyword: "properties",
            keywordLocation,
            error: `Property "${key}" does not match schema.`
          }, ...result.errors);
          if (stop)
            break;
        }
      }
    }
    if (!stop && $patternProperties !== undefined) {
      const keywordLocation = `${schemaLocation}/patternProperties`;
      for (const pattern in $patternProperties) {
        const regex = new RegExp(pattern, "u");
        const subSchema = $patternProperties[pattern];
        for (const key in instance) {
          if (!regex.test(key)) {
            continue;
          }
          const subInstancePointer = `${instanceLocation}/${encodePointer(key)}`;
          const result = validate(instance[key], subSchema, draft, lookup, shortCircuit, recursiveAnchor, subInstancePointer, `${keywordLocation}/${encodePointer(pattern)}`);
          if (result.valid) {
            evaluated[key] = thisEvaluated[key] = true;
          } else {
            stop = shortCircuit;
            errors.push({
              instanceLocation,
              keyword: "patternProperties",
              keywordLocation,
              error: `Property "${key}" matches pattern "${pattern}" but does not match associated schema.`
            }, ...result.errors);
          }
        }
      }
    }
    if (!stop && $additionalProperties !== undefined) {
      const keywordLocation = `${schemaLocation}/additionalProperties`;
      for (const key in instance) {
        if (thisEvaluated[key]) {
          continue;
        }
        const subInstancePointer = `${instanceLocation}/${encodePointer(key)}`;
        const result = validate(instance[key], $additionalProperties, draft, lookup, shortCircuit, recursiveAnchor, subInstancePointer, keywordLocation);
        if (result.valid) {
          evaluated[key] = true;
        } else {
          stop = shortCircuit;
          errors.push({
            instanceLocation,
            keyword: "additionalProperties",
            keywordLocation,
            error: `Property "${key}" does not match additional properties schema.`
          }, ...result.errors);
        }
      }
    } else if (!stop && $unevaluatedProperties !== undefined) {
      const keywordLocation = `${schemaLocation}/unevaluatedProperties`;
      for (const key in instance) {
        if (!evaluated[key]) {
          const subInstancePointer = `${instanceLocation}/${encodePointer(key)}`;
          const result = validate(instance[key], $unevaluatedProperties, draft, lookup, shortCircuit, recursiveAnchor, subInstancePointer, keywordLocation);
          if (result.valid) {
            evaluated[key] = true;
          } else {
            errors.push({
              instanceLocation,
              keyword: "unevaluatedProperties",
              keywordLocation,
              error: `Property "${key}" does not match unevaluated properties schema.`
            }, ...result.errors);
          }
        }
      }
    }
  } else if (instanceType === "array") {
    if ($maxItems !== undefined && instance.length > $maxItems) {
      errors.push({
        instanceLocation,
        keyword: "maxItems",
        keywordLocation: `${schemaLocation}/maxItems`,
        error: `Array has too many items (${instance.length} > ${$maxItems}).`
      });
    }
    if ($minItems !== undefined && instance.length < $minItems) {
      errors.push({
        instanceLocation,
        keyword: "minItems",
        keywordLocation: `${schemaLocation}/minItems`,
        error: `Array has too few items (${instance.length} < ${$minItems}).`
      });
    }
    const length = instance.length;
    let i = 0;
    let stop = false;
    if ($prefixItems !== undefined) {
      const keywordLocation = `${schemaLocation}/prefixItems`;
      const length2 = Math.min($prefixItems.length, length);
      for (;i < length2; i++) {
        const result = validate(instance[i], $prefixItems[i], draft, lookup, shortCircuit, recursiveAnchor, `${instanceLocation}/${i}`, `${keywordLocation}/${i}`);
        evaluated[i] = true;
        if (!result.valid) {
          stop = shortCircuit;
          errors.push({
            instanceLocation,
            keyword: "prefixItems",
            keywordLocation,
            error: `Items did not match schema.`
          }, ...result.errors);
          if (stop)
            break;
        }
      }
    }
    if ($items !== undefined) {
      const keywordLocation = `${schemaLocation}/items`;
      if (Array.isArray($items)) {
        const length2 = Math.min($items.length, length);
        for (;i < length2; i++) {
          const result = validate(instance[i], $items[i], draft, lookup, shortCircuit, recursiveAnchor, `${instanceLocation}/${i}`, `${keywordLocation}/${i}`);
          evaluated[i] = true;
          if (!result.valid) {
            stop = shortCircuit;
            errors.push({
              instanceLocation,
              keyword: "items",
              keywordLocation,
              error: `Items did not match schema.`
            }, ...result.errors);
            if (stop)
              break;
          }
        }
      } else {
        for (;i < length; i++) {
          const result = validate(instance[i], $items, draft, lookup, shortCircuit, recursiveAnchor, `${instanceLocation}/${i}`, keywordLocation);
          evaluated[i] = true;
          if (!result.valid) {
            stop = shortCircuit;
            errors.push({
              instanceLocation,
              keyword: "items",
              keywordLocation,
              error: `Items did not match schema.`
            }, ...result.errors);
            if (stop)
              break;
          }
        }
      }
      if (!stop && $additionalItems !== undefined) {
        const keywordLocation = `${schemaLocation}/additionalItems`;
        for (;i < length; i++) {
          const result = validate(instance[i], $additionalItems, draft, lookup, shortCircuit, recursiveAnchor, `${instanceLocation}/${i}`, keywordLocation);
          evaluated[i] = true;
          if (!result.valid) {
            stop = shortCircuit;
            errors.push({
              instanceLocation,
              keyword: "additionalItems",
              keywordLocation,
              error: `Items did not match additional items schema.`
            }, ...result.errors);
          }
        }
      }
    }
    if ($contains !== undefined) {
      if (length === 0 && $minContains === undefined) {
        errors.push({
          instanceLocation,
          keyword: "contains",
          keywordLocation: `${schemaLocation}/contains`,
          error: `Array is empty. It must contain at least one item matching the schema.`
        });
      } else if ($minContains !== undefined && length < $minContains) {
        errors.push({
          instanceLocation,
          keyword: "minContains",
          keywordLocation: `${schemaLocation}/minContains`,
          error: `Array has less items (${length}) than minContains (${$minContains}).`
        });
      } else {
        const keywordLocation = `${schemaLocation}/contains`;
        const errorsLength = errors.length;
        let contained = 0;
        for (let j = 0;j < length; j++) {
          const result = validate(instance[j], $contains, draft, lookup, shortCircuit, recursiveAnchor, `${instanceLocation}/${j}`, keywordLocation);
          if (result.valid) {
            evaluated[j] = true;
            contained++;
          } else {
            errors.push(...result.errors);
          }
        }
        if (contained >= ($minContains || 0)) {
          errors.length = errorsLength;
        }
        if ($minContains === undefined && $maxContains === undefined && contained === 0) {
          errors.splice(errorsLength, 0, {
            instanceLocation,
            keyword: "contains",
            keywordLocation,
            error: `Array does not contain item matching schema.`
          });
        } else if ($minContains !== undefined && contained < $minContains) {
          errors.push({
            instanceLocation,
            keyword: "minContains",
            keywordLocation: `${schemaLocation}/minContains`,
            error: `Array must contain at least ${$minContains} items matching schema. Only ${contained} items were found.`
          });
        } else if ($maxContains !== undefined && contained > $maxContains) {
          errors.push({
            instanceLocation,
            keyword: "maxContains",
            keywordLocation: `${schemaLocation}/maxContains`,
            error: `Array may contain at most ${$maxContains} items matching schema. ${contained} items were found.`
          });
        }
      }
    }
    if (!stop && $unevaluatedItems !== undefined) {
      const keywordLocation = `${schemaLocation}/unevaluatedItems`;
      for (i;i < length; i++) {
        if (evaluated[i]) {
          continue;
        }
        const result = validate(instance[i], $unevaluatedItems, draft, lookup, shortCircuit, recursiveAnchor, `${instanceLocation}/${i}`, keywordLocation);
        evaluated[i] = true;
        if (!result.valid) {
          errors.push({
            instanceLocation,
            keyword: "unevaluatedItems",
            keywordLocation,
            error: `Items did not match unevaluated items schema.`
          }, ...result.errors);
        }
      }
    }
    if ($uniqueItems) {
      for (let j = 0;j < length; j++) {
        const a = instance[j];
        const ao = typeof a === "object" && a !== null;
        for (let k = 0;k < length; k++) {
          if (j === k) {
            continue;
          }
          const b = instance[k];
          const bo = typeof b === "object" && b !== null;
          if (a === b || ao && bo && deepCompareStrict(a, b)) {
            errors.push({
              instanceLocation,
              keyword: "uniqueItems",
              keywordLocation: `${schemaLocation}/uniqueItems`,
              error: `Duplicate items at indexes ${j} and ${k}.`
            });
            j = Number.MAX_SAFE_INTEGER;
            k = Number.MAX_SAFE_INTEGER;
          }
        }
      }
    }
  } else if (instanceType === "number") {
    if (draft === "4") {
      if ($minimum !== undefined && ($exclusiveMinimum === true && instance <= $minimum || instance < $minimum)) {
        errors.push({
          instanceLocation,
          keyword: "minimum",
          keywordLocation: `${schemaLocation}/minimum`,
          error: `${instance} is less than ${$exclusiveMinimum ? "or equal to " : ""} ${$minimum}.`
        });
      }
      if ($maximum !== undefined && ($exclusiveMaximum === true && instance >= $maximum || instance > $maximum)) {
        errors.push({
          instanceLocation,
          keyword: "maximum",
          keywordLocation: `${schemaLocation}/maximum`,
          error: `${instance} is greater than ${$exclusiveMaximum ? "or equal to " : ""} ${$maximum}.`
        });
      }
    } else {
      if ($minimum !== undefined && instance < $minimum) {
        errors.push({
          instanceLocation,
          keyword: "minimum",
          keywordLocation: `${schemaLocation}/minimum`,
          error: `${instance} is less than ${$minimum}.`
        });
      }
      if ($maximum !== undefined && instance > $maximum) {
        errors.push({
          instanceLocation,
          keyword: "maximum",
          keywordLocation: `${schemaLocation}/maximum`,
          error: `${instance} is greater than ${$maximum}.`
        });
      }
      if ($exclusiveMinimum !== undefined && instance <= $exclusiveMinimum) {
        errors.push({
          instanceLocation,
          keyword: "exclusiveMinimum",
          keywordLocation: `${schemaLocation}/exclusiveMinimum`,
          error: `${instance} is less than ${$exclusiveMinimum}.`
        });
      }
      if ($exclusiveMaximum !== undefined && instance >= $exclusiveMaximum) {
        errors.push({
          instanceLocation,
          keyword: "exclusiveMaximum",
          keywordLocation: `${schemaLocation}/exclusiveMaximum`,
          error: `${instance} is greater than or equal to ${$exclusiveMaximum}.`
        });
      }
    }
    if ($multipleOf !== undefined) {
      const remainder = instance % $multipleOf;
      if (Math.abs(0 - remainder) >= 0.00000011920929 && Math.abs($multipleOf - remainder) >= 0.00000011920929) {
        errors.push({
          instanceLocation,
          keyword: "multipleOf",
          keywordLocation: `${schemaLocation}/multipleOf`,
          error: `${instance} is not a multiple of ${$multipleOf}.`
        });
      }
    }
  } else if (instanceType === "string") {
    const length = $minLength === undefined && $maxLength === undefined ? 0 : ucs2length(instance);
    if ($minLength !== undefined && length < $minLength) {
      errors.push({
        instanceLocation,
        keyword: "minLength",
        keywordLocation: `${schemaLocation}/minLength`,
        error: `String is too short (${length} < ${$minLength}).`
      });
    }
    if ($maxLength !== undefined && length > $maxLength) {
      errors.push({
        instanceLocation,
        keyword: "maxLength",
        keywordLocation: `${schemaLocation}/maxLength`,
        error: `String is too long (${length} > ${$maxLength}).`
      });
    }
    if ($pattern !== undefined && !new RegExp($pattern, "u").test(instance)) {
      errors.push({
        instanceLocation,
        keyword: "pattern",
        keywordLocation: `${schemaLocation}/pattern`,
        error: `String does not match pattern.`
      });
    }
    if ($format !== undefined && format[$format] && !format[$format](instance)) {
      errors.push({
        instanceLocation,
        keyword: "format",
        keywordLocation: `${schemaLocation}/format`,
        error: `String does not match format "${$format}".`
      });
    }
  }
  return { valid: errors.length === 0, errors };
}
// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/vendor/json-schema/validator.js
class Validator {
  schema;
  draft;
  shortCircuit;
  lookup;
  constructor(schema, draft = "2019-09", shortCircuit = true) {
    this.schema = schema;
    this.draft = draft;
    this.shortCircuit = shortCircuit;
    this.lookup = dereference(schema);
  }
  validate(instance) {
    return validate(instance, this.schema, this.draft, this.lookup, this.shortCircuit);
  }
  addSchema(schema, id) {
    if (id) {
      schema = { ...schema, $id: id };
    }
    dereference(schema, this.lookup);
  }
}
// node_modules/beautiful-mermaid/src/text-metrics.ts
var NARROW_CHARS = new Set(["i", "l", "t", "f", "j", "I", "1", "!", "|", ".", ",", ":", ";", "'"]);
var WIDE_CHARS = new Set(["W", "M", "w", "m", "@", "%"]);
var VERY_WIDE_CHARS = new Set(["W", "M"]);
var SEMI_NARROW_PUNCT = new Set(["(", ")", "[", "]", "{", "}", "/", "\\", "-", '"', "`"]);

// node_modules/beautiful-mermaid/src/multiline-utils.ts
function normalizeBrTags(label) {
  const unquoted = label.startsWith('"') && label.endsWith('"') ? label.slice(1, -1) : label;
  return unquoted.replace(/<br\s*\/?>/gi, `
`).replace(/\\n/g, `
`).replace(/<\/?(?:sub|sup|small|mark)\s*>/gi, "").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(?<!\*)\*([^\s*](?:[^*]*[^\s*])?)\*(?!\*)/g, "<i>$1</i>").replace(/~~(.+?)~~/g, "<s>$1</s>");
}

// node_modules/beautiful-mermaid/src/parser.ts
function parseMermaid(text) {
  const lines = text.split(`
`).map((l) => l.trim()).filter((l) => l.length > 0 && !l.startsWith("%%"));
  if (lines.length === 0) {
    throw new Error("Empty mermaid diagram");
  }
  const header = lines[0];
  if (/^stateDiagram(-v2)?\s*$/i.test(header)) {
    return parseStateDiagram(lines);
  }
  return parseFlowchart(lines);
}
function parseFlowchart(lines) {
  const headerMatch = lines[0].match(/^(?:graph|flowchart)\s+(TD|TB|LR|BT|RL)\s*$/i);
  if (!headerMatch) {
    throw new Error(`Invalid mermaid header: "${lines[0]}". Expected "graph TD", "flowchart LR", "stateDiagram-v2", etc.`);
  }
  const direction = headerMatch[1].toUpperCase();
  const graph = {
    direction,
    nodes: new Map,
    edges: [],
    subgraphs: [],
    classDefs: new Map,
    classAssignments: new Map,
    nodeStyles: new Map,
    linkStyles: new Map
  };
  const subgraphStack = [];
  for (let i = 1;i < lines.length; i++) {
    const line = lines[i];
    const classDefMatch = line.match(/^classDef\s+(\w+)\s+(.+)$/);
    if (classDefMatch) {
      const name = classDefMatch[1];
      const propsStr = classDefMatch[2];
      const props = parseStyleProps(propsStr);
      graph.classDefs.set(name, props);
      continue;
    }
    const classAssignMatch = line.match(/^class\s+([\w,-]+)\s+(\w+)$/);
    if (classAssignMatch) {
      const nodeIds = classAssignMatch[1].split(",").map((s) => s.trim());
      const className = classAssignMatch[2];
      for (const id of nodeIds) {
        graph.classAssignments.set(id, className);
      }
      continue;
    }
    const styleMatch = line.match(/^style\s+([\w,-]+)\s+(.+)$/);
    if (styleMatch) {
      const nodeIds = styleMatch[1].split(",").map((s) => s.trim());
      const props = parseStyleProps(styleMatch[2]);
      for (const id of nodeIds) {
        graph.nodeStyles.set(id, { ...graph.nodeStyles.get(id), ...props });
      }
      continue;
    }
    const linkStyleMatch = line.match(/^linkStyle\s+(default|[\d,\s]+)\s+(.+)$/);
    if (linkStyleMatch) {
      const target = linkStyleMatch[1].trim();
      const props = parseStyleProps(linkStyleMatch[2]);
      if (target === "default") {
        graph.linkStyles.set("default", { ...graph.linkStyles.get("default"), ...props });
      } else {
        const indices = target.split(",").map((s) => parseInt(s.trim(), 10));
        for (const idx of indices) {
          if (!isNaN(idx)) {
            graph.linkStyles.set(idx, { ...graph.linkStyles.get(idx), ...props });
          }
        }
      }
      continue;
    }
    const dirMatch = line.match(/^direction\s+(TD|TB|LR|BT|RL)\s*$/i);
    if (dirMatch && subgraphStack.length > 0) {
      subgraphStack[subgraphStack.length - 1].direction = dirMatch[1].toUpperCase();
      continue;
    }
    const subgraphMatch = line.match(/^subgraph\s+(.+)$/);
    if (subgraphMatch) {
      const rest = subgraphMatch[1].trim();
      const bracketMatch = rest.match(/^([\w-]+)\s*\[(.+)\]$/);
      let id;
      let label;
      if (bracketMatch) {
        id = bracketMatch[1];
        label = normalizeBrTags(bracketMatch[2]);
      } else {
        label = normalizeBrTags(rest);
        id = rest.replace(/\s+/g, "_").replace(/[^\w]/g, "");
      }
      const sg = { id, label, nodeIds: [], children: [] };
      subgraphStack.push(sg);
      continue;
    }
    if (line === "end") {
      const completed = subgraphStack.pop();
      if (completed) {
        if (subgraphStack.length > 0) {
          subgraphStack[subgraphStack.length - 1].children.push(completed);
        } else {
          graph.subgraphs.push(completed);
        }
      }
      continue;
    }
    parseEdgeLine(line, graph, subgraphStack);
  }
  return graph;
}
function parseStateDiagram(lines) {
  const graph = {
    direction: "TD",
    nodes: new Map,
    edges: [],
    subgraphs: [],
    classDefs: new Map,
    classAssignments: new Map,
    nodeStyles: new Map,
    linkStyles: new Map
  };
  const compositeStack = [];
  const compositeStateIds = new Set;
  let startCount = 0;
  let endCount = 0;
  for (let i = 1;i < lines.length; i++) {
    const line = lines[i];
    const dirMatch = line.match(/^direction\s+(TD|TB|LR|BT|RL)\s*$/i);
    if (dirMatch) {
      if (compositeStack.length > 0) {
        compositeStack[compositeStack.length - 1].direction = dirMatch[1].toUpperCase();
      } else {
        graph.direction = dirMatch[1].toUpperCase();
      }
      continue;
    }
    const linkStyleMatch = line.match(/^linkStyle\s+(default|[\d,\s]+)\s+(.+)$/);
    if (linkStyleMatch) {
      const target = linkStyleMatch[1].trim();
      const props = parseStyleProps(linkStyleMatch[2]);
      if (target === "default") {
        graph.linkStyles.set("default", { ...graph.linkStyles.get("default"), ...props });
      } else {
        const indices = target.split(",").map((s) => parseInt(s.trim(), 10));
        for (const idx of indices) {
          if (!isNaN(idx)) {
            graph.linkStyles.set(idx, { ...graph.linkStyles.get(idx), ...props });
          }
        }
      }
      continue;
    }
    const compositeMatch = line.match(/^state\s+(?:"([^"]+)"\s+as\s+)?([\w\p{L}]+)\s*\{$/u);
    if (compositeMatch) {
      const label = compositeMatch[1] ?? compositeMatch[2];
      const id = compositeMatch[2];
      const sg = { id, label, nodeIds: [], children: [] };
      compositeStack.push(sg);
      compositeStateIds.add(id);
      graph.nodes.delete(id);
      continue;
    }
    if (line === "}") {
      const completed = compositeStack.pop();
      if (completed) {
        if (compositeStack.length > 0) {
          compositeStack[compositeStack.length - 1].children.push(completed);
        } else {
          graph.subgraphs.push(completed);
        }
      }
      continue;
    }
    const stateAliasMatch = line.match(/^state\s+"([^"]+)"\s+as\s+([\w\p{L}]+)\s*$/u);
    if (stateAliasMatch) {
      const label = normalizeBrTags(stateAliasMatch[1]);
      const id = stateAliasMatch[2];
      registerStateNode(graph, compositeStack, { id, label, shape: "rounded" });
      continue;
    }
    const transitionMatch = line.match(/^(\[\*\]|[\w\p{L}-]+)\s*(-->)\s*(\[\*\]|[\w\p{L}-]+)(?:\s*:\s*(.+))?$/u);
    if (transitionMatch) {
      let sourceId = transitionMatch[1];
      let targetId = transitionMatch[3];
      const rawTransitionLabel = transitionMatch[4]?.trim();
      const edgeLabel = rawTransitionLabel ? normalizeBrTags(rawTransitionLabel) : undefined;
      if (sourceId === "[*]") {
        startCount++;
        sourceId = `_start${startCount > 1 ? startCount : ""}`;
        registerStateNode(graph, compositeStack, { id: sourceId, label: "", shape: "state-start" });
      } else if (!compositeStateIds.has(sourceId)) {
        ensureStateNode(graph, compositeStack, sourceId);
      }
      if (targetId === "[*]") {
        endCount++;
        targetId = `_end${endCount > 1 ? endCount : ""}`;
        registerStateNode(graph, compositeStack, { id: targetId, label: "", shape: "state-end" });
      } else if (!compositeStateIds.has(targetId)) {
        ensureStateNode(graph, compositeStack, targetId);
      }
      graph.edges.push({
        source: sourceId,
        target: targetId,
        label: edgeLabel,
        style: "solid",
        hasArrowStart: false,
        hasArrowEnd: true
      });
      continue;
    }
    const stateDescMatch = line.match(/^([\w\p{L}-]+)\s*:\s*(.+)$/u);
    if (stateDescMatch) {
      const id = stateDescMatch[1];
      const label = normalizeBrTags(stateDescMatch[2].trim());
      registerStateNode(graph, compositeStack, { id, label, shape: "rounded" });
      continue;
    }
  }
  return graph;
}
function registerStateNode(graph, compositeStack, node) {
  const isNew = !graph.nodes.has(node.id);
  if (isNew) {
    graph.nodes.set(node.id, node);
  }
  if (compositeStack.length > 0) {
    const current = compositeStack[compositeStack.length - 1];
    if (!current.nodeIds.includes(node.id)) {
      current.nodeIds.push(node.id);
    }
  }
}
function ensureStateNode(graph, compositeStack, id) {
  if (!graph.nodes.has(id)) {
    registerStateNode(graph, compositeStack, { id, label: id, shape: "rounded" });
  } else {
    if (compositeStack.length > 0) {
      const current = compositeStack[compositeStack.length - 1];
      if (!current.nodeIds.includes(id)) {
        current.nodeIds.push(id);
      }
    }
  }
}
function parseStyleProps(propsStr) {
  const cleaned = propsStr.replace(/;\s*$/, "");
  const props = {};
  for (const pair of cleaned.split(",")) {
    const colonIdx = pair.indexOf(":");
    if (colonIdx > 0) {
      const key = pair.slice(0, colonIdx).trim();
      const val = pair.slice(colonIdx + 1).trim();
      if (key && val) {
        props[key] = val;
      }
    }
  }
  return props;
}
var ARROW_REGEX = /^(<)?(-->|-.->|==>|---|-\.-|===)(?:\|([^|]*)\|)?/;
var TEXT_ARROW_REGEX = /^(<)?(--|-\.|==)\s+(.+?)\s+(-->|---|\.\->|-\.\-|==>|===)/;
var NODE_PATTERNS = [
  { regex: /^([\w-]+)\(\(\((.+?)\)\)\)/, shape: "doublecircle" },
  { regex: /^([\w-]+)\(\[(.+?)\]\)/, shape: "stadium" },
  { regex: /^([\w-]+)\(\((.+?)\)\)/, shape: "circle" },
  { regex: /^([\w-]+)\[\[(.+?)\]\]/, shape: "subroutine" },
  { regex: /^([\w-]+)\[\((.+?)\)\]/, shape: "cylinder" },
  { regex: /^([\w-]+)\[\/(.+?)\\\]/, shape: "trapezoid" },
  { regex: /^([\w-]+)\[\\(.+?)\/\]/, shape: "trapezoid-alt" },
  { regex: /^([\w-]+)>(.+?)\]/, shape: "asymmetric" },
  { regex: /^([\w-]+)\{\{(.+?)\}\}/, shape: "hexagon" },
  { regex: /^([\w-]+)\[(.+?)\]/, shape: "rectangle" },
  { regex: /^([\w-]+)\((.+?)\)/, shape: "rounded" },
  { regex: /^([\w-]+)\{(.+?)\}/, shape: "diamond" }
];
var BARE_NODE_REGEX = /^([\w-]+)/;
var CLASS_SHORTHAND_REGEX = /^:::([\w][\w-]*)/;
function parseEdgeLine(line, graph, subgraphStack) {
  let remaining = line.trim();
  const firstGroup = consumeNodeGroup(remaining, graph, subgraphStack);
  if (!firstGroup || firstGroup.ids.length === 0)
    return;
  remaining = firstGroup.remaining.trim();
  let prevGroupIds = firstGroup.ids;
  while (remaining.length > 0) {
    let hasArrowStart;
    let style;
    let hasArrowEnd;
    let edgeLabel;
    const arrowMatch = remaining.match(ARROW_REGEX);
    if (arrowMatch) {
      hasArrowStart = Boolean(arrowMatch[1]);
      const arrowOp = arrowMatch[2];
      const rawEdgeLabel = arrowMatch[3]?.trim();
      edgeLabel = rawEdgeLabel ? normalizeBrTags(rawEdgeLabel) : undefined;
      remaining = remaining.slice(arrowMatch[0].length).trim();
      style = arrowStyleFromOp(arrowOp);
      hasArrowEnd = arrowOp.endsWith(">");
    } else {
      const textMatch = remaining.match(TEXT_ARROW_REGEX);
      if (!textMatch)
        break;
      hasArrowStart = Boolean(textMatch[1]);
      const rawLabel = textMatch[3].trim();
      edgeLabel = rawLabel ? normalizeBrTags(rawLabel) : undefined;
      const openOp = textMatch[2];
      const closeOp = textMatch[4];
      remaining = remaining.slice(textMatch[0].length).trim();
      style = textArrowStyleFromOps(openOp, closeOp);
      hasArrowEnd = closeOp.endsWith(">");
    }
    const nextGroup = consumeNodeGroup(remaining, graph, subgraphStack);
    if (!nextGroup || nextGroup.ids.length === 0)
      break;
    remaining = nextGroup.remaining.trim();
    for (const sourceId of prevGroupIds) {
      for (const targetId of nextGroup.ids) {
        graph.edges.push({
          source: sourceId,
          target: targetId,
          label: edgeLabel,
          style,
          hasArrowStart,
          hasArrowEnd
        });
      }
    }
    prevGroupIds = nextGroup.ids;
  }
}
function consumeNodeGroup(text, graph, subgraphStack) {
  const first = consumeNode(text, graph, subgraphStack);
  if (!first)
    return null;
  const ids = [first.id];
  let remaining = first.remaining.trim();
  while (remaining.startsWith("&")) {
    remaining = remaining.slice(1).trim();
    const next = consumeNode(remaining, graph, subgraphStack);
    if (!next)
      break;
    ids.push(next.id);
    remaining = next.remaining.trim();
  }
  return { ids, remaining };
}
function consumeNode(text, graph, subgraphStack) {
  let id = null;
  let remaining = text;
  for (const { regex, shape } of NODE_PATTERNS) {
    const match = text.match(regex);
    if (match) {
      id = match[1];
      const label = normalizeBrTags(match[2]);
      registerNode(graph, subgraphStack, { id, label, shape });
      remaining = text.slice(match[0].length);
      break;
    }
  }
  if (id === null) {
    const bareMatch = text.match(BARE_NODE_REGEX);
    if (bareMatch) {
      id = bareMatch[1];
      if (!graph.nodes.has(id)) {
        registerNode(graph, subgraphStack, { id, label: id, shape: "rectangle" });
      }
      remaining = text.slice(bareMatch[0].length);
    }
  }
  if (id === null)
    return null;
  const classMatch = remaining.match(CLASS_SHORTHAND_REGEX);
  if (classMatch) {
    graph.classAssignments.set(id, classMatch[1]);
    remaining = remaining.slice(classMatch[0].length);
  }
  return { id, remaining };
}
function registerNode(graph, subgraphStack, node) {
  const isNew = !graph.nodes.has(node.id);
  if (isNew) {
    graph.nodes.set(node.id, node);
  }
  trackInSubgraph(subgraphStack, node.id);
}
function trackInSubgraph(subgraphStack, nodeId) {
  if (subgraphStack.length > 0) {
    const current = subgraphStack[subgraphStack.length - 1];
    if (!current.nodeIds.includes(nodeId)) {
      current.nodeIds.push(nodeId);
    }
  }
}
function arrowStyleFromOp(op) {
  if (op === "-.->")
    return "dotted";
  if (op === "-.-")
    return "dotted";
  if (op === "==>")
    return "thick";
  if (op === "===")
    return "thick";
  return "solid";
}
function textArrowStyleFromOps(openOp, closeOp) {
  if (openOp === "-." || closeOp === ".->" || closeOp === "-.-")
    return "dotted";
  if (openOp === "==" || closeOp === "==>" || closeOp === "===")
    return "thick";
  return "solid";
}

// node_modules/beautiful-mermaid/src/ascii/types.ts
var Up = { x: 1, y: 0 };
var Down = { x: 1, y: 2 };
var Left = { x: 0, y: 1 };
var Right = { x: 2, y: 1 };
var UpperRight = { x: 2, y: 0 };
var UpperLeft = { x: 0, y: 0 };
var LowerRight = { x: 2, y: 2 };
var LowerLeft = { x: 0, y: 2 };
var Middle = { x: 1, y: 1 };
function gridCoordEquals(a, b) {
  return a.x === b.x && a.y === b.y;
}
function drawingCoordEquals(a, b) {
  return a.x === b.x && a.y === b.y;
}
function gridCoordDirection(c, dir) {
  return { x: c.x + dir.x, y: c.y + dir.y };
}
function gridKey(c) {
  return `${c.x},${c.y}`;
}
var EMPTY_STYLE = { name: "", styles: {} };

// node_modules/beautiful-mermaid/src/ascii/ansi.ts
var DEFAULT_ASCII_THEME = {
  fg: "#27272a",
  border: "#a1a1aa",
  line: "#71717a",
  arrow: "#52525b",
  corner: "#71717a",
  junction: "#a1a1aa"
};
function detectColorMode() {
  const proc = globalThis.process;
  if (proc) {
    if (!proc.stdout?.isTTY) {
      return "none";
    }
    const colorTerm = proc.env?.COLORTERM?.toLowerCase() ?? "";
    const term = proc.env?.TERM?.toLowerCase() ?? "";
    if (colorTerm === "truecolor" || colorTerm === "24bit") {
      return "truecolor";
    }
    if (term.includes("256color") || term.includes("256")) {
      return "ansi256";
    }
    if (term && term !== "dumb") {
      return "ansi16";
    }
    return "none";
  }
  if (typeof document !== "undefined") {
    return "html";
  }
  return "none";
}
function parseHex(hex) {
  const h2 = hex.replace("#", "");
  if (h2.length === 3) {
    return {
      r: parseInt(h2[0] + h2[0], 16),
      g: parseInt(h2[1] + h2[1], 16),
      b: parseInt(h2[2] + h2[2], 16)
    };
  }
  return {
    r: parseInt(h2.substring(0, 2), 16),
    g: parseInt(h2.substring(2, 4), 16),
    b: parseInt(h2.substring(4, 6), 16)
  };
}
var ESC = "\x1B[";
var RESET = `${ESC}0m`;
function truecolorFg(hex) {
  const { r, g, b } = parseHex(hex);
  return `${ESC}38;2;${r};${g};${b}m`;
}
function rgbTo256(r, g, b) {
  const avg = (r + g + b) / 3;
  const maxDiff = Math.max(Math.abs(r - avg), Math.abs(g - avg), Math.abs(b - avg));
  if (maxDiff < 10) {
    const gray = Math.round(avg / 255 * 23);
    return 232 + Math.min(23, Math.max(0, gray));
  }
  const toIndex = (v) => {
    if (v < 48)
      return 0;
    if (v < 115)
      return 1;
    return Math.min(5, Math.floor((v - 35) / 40));
  };
  const ri = toIndex(r);
  const gi = toIndex(g);
  const bi = toIndex(b);
  return 16 + 36 * ri + 6 * gi + bi;
}
function ansi256Fg(hex) {
  const { r, g, b } = parseHex(hex);
  const index = rgbTo256(r, g, b);
  return `${ESC}38;5;${index}m`;
}
function ansi16Fg(hex) {
  const { r, g, b } = parseHex(hex);
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  const bright = luma > 100 ? 0 : 60;
  let code;
  if (r > 180 && g < 100 && b < 100)
    code = 31;
  else if (g > 180 && r < 100 && b < 100)
    code = 32;
  else if (r > 150 && g > 150 && b < 100)
    code = 33;
  else if (b > 180 && r < 100 && g < 100)
    code = 34;
  else if (r > 150 && b > 150 && g < 100)
    code = 35;
  else if (g > 150 && b > 150 && r < 100)
    code = 36;
  else if (luma > 200)
    code = 37;
  else if (luma < 50)
    code = 30;
  else
    code = 37;
  return `${ESC}${code + bright}m`;
}
function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function htmlSpan(hex, text) {
  return `<span style="color:${hex}">${escapeHtml(text)}</span>`;
}
function getRoleColor(role, theme) {
  switch (role) {
    case "text":
      return theme.fg;
    case "border":
      return theme.border;
    case "line":
      return theme.line;
    case "arrow":
      return theme.arrow;
    case "corner":
      return theme.corner ?? theme.line;
    case "junction":
      return theme.junction ?? theme.border;
    default:
      return theme.fg;
  }
}
function getAnsiColor(role, theme, mode) {
  if (mode === "none")
    return "";
  const hex = getRoleColor(role, theme);
  switch (mode) {
    case "truecolor":
      return truecolorFg(hex);
    case "ansi256":
      return ansi256Fg(hex);
    case "ansi16":
      return ansi16Fg(hex);
    default:
      return "";
  }
}
function colorizeLine(chars, roles, theme, mode) {
  if (mode === "none") {
    return chars.join("");
  }
  if (mode === "html") {
    return colorizeLineHtml(chars, roles, theme);
  }
  let result = "";
  let currentRole = null;
  let buffer = "";
  for (let i = 0;i < chars.length; i++) {
    const char = chars[i];
    const role = roles[i] ?? null;
    if (char === " ") {
      if (buffer.length > 0) {
        if (currentRole !== null) {
          result += getAnsiColor(currentRole, theme, mode) + buffer + RESET;
        } else {
          result += buffer;
        }
        buffer = "";
        currentRole = null;
      }
      result += char;
      continue;
    }
    if (role === currentRole) {
      buffer += char;
      continue;
    }
    if (buffer.length > 0) {
      if (currentRole !== null) {
        result += getAnsiColor(currentRole, theme, mode) + buffer + RESET;
      } else {
        result += buffer;
      }
    }
    buffer = char;
    currentRole = role;
  }
  if (buffer.length > 0 && currentRole !== null) {
    result += getAnsiColor(currentRole, theme, mode) + buffer + RESET;
  } else if (buffer.length > 0) {
    result += buffer;
  }
  return result;
}
function colorizeLineHtml(chars, roles, theme) {
  let result = "";
  let currentRole = null;
  let buffer = "";
  const flush = () => {
    if (buffer.length === 0)
      return;
    if (currentRole !== null) {
      result += htmlSpan(getRoleColor(currentRole, theme), buffer);
    } else {
      result += escapeHtml(buffer);
    }
    buffer = "";
    currentRole = null;
  };
  for (let i = 0;i < chars.length; i++) {
    const char = chars[i];
    const role = roles[i] ?? null;
    if (char === " ") {
      flush();
      result += " ";
      continue;
    }
    if (role === currentRole) {
      buffer += char;
      continue;
    }
    flush();
    buffer = char;
    currentRole = role;
  }
  flush();
  return result;
}
function colorizeText(text, hex, mode) {
  if (mode === "none" || text.length === 0)
    return text;
  if (mode === "html")
    return htmlSpan(hex, text);
  let code;
  switch (mode) {
    case "truecolor":
      code = truecolorFg(hex);
      break;
    case "ansi256":
      code = ansi256Fg(hex);
      break;
    case "ansi16":
      code = ansi16Fg(hex);
      break;
    default:
      return text;
  }
  return `${code}${text}${RESET}`;
}

// node_modules/beautiful-mermaid/src/ascii/canvas.ts
function mkCanvas(x, y) {
  const canvas = [];
  for (let i = 0;i <= x; i++) {
    const col = [];
    for (let j = 0;j <= y; j++) {
      col.push(" ");
    }
    canvas.push(col);
  }
  return canvas;
}
function copyCanvas(source) {
  const [maxX, maxY] = getCanvasSize(source);
  return mkCanvas(maxX, maxY);
}
function mkRoleCanvas(x, y) {
  const roleCanvas = [];
  for (let i = 0;i <= x; i++) {
    const col = [];
    for (let j = 0;j <= y; j++) {
      col.push(null);
    }
    roleCanvas.push(col);
  }
  return roleCanvas;
}
function increaseRoleCanvasSize(roleCanvas, newX, newY) {
  const currX = roleCanvas.length - 1;
  const currY = (roleCanvas[0]?.length ?? 1) - 1;
  const targetX = Math.max(newX, currX);
  const targetY = Math.max(newY, currY);
  const grown = mkRoleCanvas(targetX, targetY);
  for (let x = 0;x < grown.length; x++) {
    for (let y = 0;y < grown[0].length; y++) {
      if (x < roleCanvas.length && y < roleCanvas[0].length) {
        grown[x][y] = roleCanvas[x][y];
      }
    }
  }
  roleCanvas.length = 0;
  roleCanvas.push(...grown);
  return roleCanvas;
}
function setRole(roleCanvas, x, y, role) {
  if (x >= roleCanvas.length || y >= (roleCanvas[0]?.length ?? 0)) {
    increaseRoleCanvasSize(roleCanvas, x, y);
  }
  roleCanvas[x][y] = role;
}
function getCanvasSize(canvas) {
  return [canvas.length - 1, (canvas[0]?.length ?? 1) - 1];
}
function increaseSize(canvas, newX, newY) {
  const [currX, currY] = getCanvasSize(canvas);
  const targetX = Math.max(newX, currX);
  const targetY = Math.max(newY, currY);
  const grown = mkCanvas(targetX, targetY);
  for (let x = 0;x < grown.length; x++) {
    for (let y = 0;y < grown[0].length; y++) {
      if (x < canvas.length && y < canvas[0].length) {
        grown[x][y] = canvas[x][y];
      }
    }
  }
  canvas.length = 0;
  canvas.push(...grown);
  return canvas;
}
var JUNCTION_CHARS = new Set([
  "─",
  "│",
  "┌",
  "┐",
  "└",
  "┘",
  "├",
  "┤",
  "┬",
  "┴",
  "┼",
  "╴",
  "╵",
  "╶",
  "╷"
]);
function isJunctionChar(c) {
  return JUNCTION_CHARS.has(c);
}
function isAlphanumeric(c) {
  return /^[a-zA-Z0-9]$/.test(c);
}
var JUNCTION_MAP = {
  "─": { "│": "┼", "┌": "┬", "┐": "┬", "└": "┴", "┘": "┴", "├": "┼", "┤": "┼", "┬": "┬", "┴": "┴" },
  "│": { "─": "┼", "┌": "├", "┐": "┤", "└": "├", "┘": "┤", "├": "├", "┤": "┤", "┬": "┼", "┴": "┼" },
  "┌": { "─": "┬", "│": "├", "┐": "┬", "└": "├", "┘": "┼", "├": "├", "┤": "┼", "┬": "┬", "┴": "┼" },
  "┐": { "─": "┬", "│": "┤", "┌": "┬", "└": "┼", "┘": "┤", "├": "┼", "┤": "┤", "┬": "┬", "┴": "┼" },
  "└": { "─": "┴", "│": "├", "┌": "├", "┐": "┼", "┘": "┴", "├": "├", "┤": "┼", "┬": "┼", "┴": "┴" },
  "┘": { "─": "┴", "│": "┤", "┌": "┼", "┐": "┤", "└": "┴", "├": "┼", "┤": "┤", "┬": "┼", "┴": "┴" },
  "├": { "─": "┼", "│": "├", "┌": "├", "┐": "┼", "└": "├", "┘": "┼", "┤": "┼", "┬": "┼", "┴": "┼" },
  "┤": { "─": "┼", "│": "┤", "┌": "┼", "┐": "┤", "└": "┼", "┘": "┤", "├": "┼", "┬": "┼", "┴": "┼" },
  "┬": { "─": "┬", "│": "┼", "┌": "┬", "┐": "┬", "└": "┼", "┘": "┼", "├": "┼", "┤": "┼", "┴": "┼" },
  "┴": { "─": "┴", "│": "┼", "┌": "┼", "┐": "┼", "└": "┴", "┘": "┴", "├": "┼", "┤": "┼", "┬": "┼" }
};
function mergeJunctions(c1, c2) {
  return JUNCTION_MAP[c1]?.[c2] ?? c1;
}
function mergeCanvases(base, offset, useAscii, ...overlays) {
  let [maxX, maxY] = getCanvasSize(base);
  for (const overlay of overlays) {
    const [oX, oY] = getCanvasSize(overlay);
    maxX = Math.max(maxX, oX + offset.x);
    maxY = Math.max(maxY, oY + offset.y);
  }
  const merged = mkCanvas(maxX, maxY);
  for (let x = 0;x <= maxX; x++) {
    for (let y = 0;y <= maxY; y++) {
      if (x < base.length && y < base[0].length) {
        merged[x][y] = base[x][y];
      }
    }
  }
  for (const overlay of overlays) {
    for (let x = 0;x < overlay.length; x++) {
      for (let y = 0;y < overlay[0].length; y++) {
        const c = overlay[x][y];
        if (c !== " ") {
          const mx = x + offset.x;
          const my = y + offset.y;
          const current = merged[mx][my];
          if (!useAscii && isJunctionChar(c) && isJunctionChar(current)) {
            merged[mx][my] = mergeJunctions(current, c);
          } else if (isAlphanumeric(current) && isAlphanumeric(c)) {} else {
            merged[mx][my] = c;
          }
        }
      }
    }
  }
  return merged;
}
function canvasToString(canvas, options) {
  const [maxX, maxY] = getCanvasSize(canvas);
  const lines = [];
  const roleCanvas = options?.roleCanvas;
  const colorMode = options?.colorMode ?? "none";
  const theme = options?.theme ?? DEFAULT_ASCII_THEME;
  for (let y = 0;y <= maxY; y++) {
    if (colorMode === "none" || !roleCanvas) {
      let line = "";
      for (let x = 0;x <= maxX; x++) {
        line += canvas[x][y];
      }
      lines.push(line);
    } else {
      const chars = [];
      const roles = [];
      for (let x = 0;x <= maxX; x++) {
        chars.push(canvas[x][y]);
        roles.push(roleCanvas[x]?.[y] ?? null);
      }
      lines.push(colorizeLine(chars, roles, theme, colorMode));
    }
  }
  return lines.join(`
`);
}
var VERTICAL_FLIP_MAP = {
  "▲": "▼",
  "▼": "▲",
  "◤": "◣",
  "◣": "◤",
  "◥": "◢",
  "◢": "◥",
  "^": "v",
  v: "^",
  "┌": "└",
  "└": "┌",
  "┐": "┘",
  "┘": "┐",
  "┬": "┴",
  "┴": "┬",
  "╵": "╷",
  "╷": "╵"
};
function flipCanvasVertically(canvas) {
  for (const col of canvas) {
    col.reverse();
  }
  for (const col of canvas) {
    for (let y = 0;y < col.length; y++) {
      const flipped = VERTICAL_FLIP_MAP[col[y]];
      if (flipped)
        col[y] = flipped;
    }
  }
  return canvas;
}
function flipRoleCanvasVertically(roleCanvas) {
  for (const col of roleCanvas) {
    col.reverse();
  }
  return roleCanvas;
}
function drawText(canvas, start, text, forceOverwrite = false) {
  increaseSize(canvas, start.x + text.length, start.y);
  for (let i = 0;i < text.length; i++) {
    const x = start.x + i;
    const current = canvas[x][start.y];
    if (forceOverwrite || current === " ") {
      canvas[x][start.y] = text[i];
    }
  }
}
function setCanvasSizeToGrid(canvas, columnWidth, rowHeight) {
  let maxX = 0;
  let maxY = 0;
  for (const w of columnWidth.values())
    maxX += w;
  for (const h2 of rowHeight.values())
    maxY += h2;
  increaseSize(canvas, maxX - 1, maxY - 1);
}
function setRoleCanvasSizeToGrid(roleCanvas, columnWidth, rowHeight) {
  let maxX = 0;
  let maxY = 0;
  for (const w of columnWidth.values())
    maxX += w;
  for (const h2 of rowHeight.values())
    maxY += h2;
  increaseRoleCanvasSize(roleCanvas, maxX - 1, maxY - 1);
}

// node_modules/beautiful-mermaid/src/ascii/converter.ts
function convertToAsciiGraph(parsed, config) {
  const nodeMap = new Map;
  let index = 0;
  for (const [id, mNode] of parsed.nodes) {
    const asciiNode = {
      name: id,
      displayLabel: mNode.label,
      shape: mNode.shape,
      index,
      gridCoord: null,
      drawingCoord: null,
      drawing: null,
      drawn: false,
      styleClassName: "",
      styleClass: EMPTY_STYLE
    };
    nodeMap.set(id, asciiNode);
    index++;
  }
  const nodes = [...nodeMap.values()];
  const edges = [];
  for (const mEdge of parsed.edges) {
    const from = nodeMap.get(mEdge.source);
    const to = nodeMap.get(mEdge.target);
    if (!from || !to)
      continue;
    edges.push({
      from,
      to,
      text: mEdge.label ?? "",
      path: [],
      labelLine: [],
      startDir: { x: 0, y: 0 },
      endDir: { x: 0, y: 0 },
      style: mEdge.style,
      hasArrowStart: mEdge.hasArrowStart,
      hasArrowEnd: mEdge.hasArrowEnd
    });
  }
  const subgraphs = [];
  for (const mSg of parsed.subgraphs) {
    convertSubgraph(mSg, null, nodeMap, subgraphs);
  }
  deduplicateSubgraphNodes(parsed.subgraphs, subgraphs, nodeMap, parsed);
  for (const [nodeId, className] of parsed.classAssignments) {
    const node = nodeMap.get(nodeId);
    const classDef = parsed.classDefs.get(className);
    if (node && classDef) {
      node.styleClassName = className;
      node.styleClass = { name: className, styles: classDef };
    }
  }
  return {
    nodes,
    edges,
    canvas: mkCanvas(0, 0),
    roleCanvas: mkRoleCanvas(0, 0),
    grid: new Map,
    columnWidth: new Map,
    rowHeight: new Map,
    subgraphs,
    config,
    offsetX: 0,
    offsetY: 0,
    bundles: []
  };
}
function convertSubgraph(mSg, parent, nodeMap, allSubgraphs) {
  let normalizedDirection;
  if (mSg.direction) {
    normalizedDirection = mSg.direction === "LR" || mSg.direction === "RL" ? "LR" : "TD";
  }
  const sg = {
    name: mSg.label,
    nodes: [],
    parent,
    children: [],
    minX: 0,
    minY: 0,
    maxX: 0,
    maxY: 0,
    direction: normalizedDirection
  };
  for (const nodeId of mSg.nodeIds) {
    const node = nodeMap.get(nodeId);
    if (node)
      sg.nodes.push(node);
  }
  allSubgraphs.push(sg);
  for (const childMSg of mSg.children) {
    const child = convertSubgraph(childMSg, sg, nodeMap, allSubgraphs);
    sg.children.push(child);
    for (const childNode of child.nodes) {
      if (!sg.nodes.includes(childNode)) {
        sg.nodes.push(childNode);
      }
    }
  }
  return sg;
}
function deduplicateSubgraphNodes(mermaidSubgraphs, asciiSubgraphs, nodeMap, parsed) {
  const sgMap = new Map;
  buildSgMap(mermaidSubgraphs, asciiSubgraphs, sgMap);
  const nodeOwner = new Map;
  function claimNodes(mSg) {
    const asciiSg = sgMap.get(mSg);
    if (!asciiSg)
      return;
    for (const child of mSg.children) {
      claimNodes(child);
    }
    for (const nodeId of mSg.nodeIds) {
      if (!nodeOwner.has(nodeId)) {
        nodeOwner.set(nodeId, asciiSg);
      }
    }
  }
  for (const mSg of mermaidSubgraphs) {
    claimNodes(mSg);
  }
  for (const asciiSg of asciiSubgraphs) {
    asciiSg.nodes = asciiSg.nodes.filter((node) => {
      let nodeId;
      for (const [id, n] of nodeMap) {
        if (n === node) {
          nodeId = id;
          break;
        }
      }
      if (!nodeId)
        return false;
      const owner = nodeOwner.get(nodeId);
      if (!owner)
        return true;
      return isAncestorOrSelf(asciiSg, owner);
    });
  }
}
function isAncestorOrSelf(candidate, target) {
  let current = target;
  while (current !== null) {
    if (current === candidate)
      return true;
    current = current.parent;
  }
  return false;
}
function buildSgMap(mSgs, aSgs, result) {
  const flatMermaid = [];
  function flatten(sgs) {
    for (const sg of sgs) {
      flatMermaid.push(sg);
      flatten(sg.children);
    }
  }
  flatten(mSgs);
  for (let i = 0;i < flatMermaid.length && i < aSgs.length; i++) {
    result.set(flatMermaid[i], aSgs[i]);
  }
}

// node_modules/beautiful-mermaid/src/ascii/pathfinder.ts
class MinHeap {
  items = [];
  get length() {
    return this.items.length;
  }
  push(item) {
    this.items.push(item);
    this.bubbleUp(this.items.length - 1);
  }
  pop() {
    if (this.items.length === 0)
      return;
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }
  bubbleUp(i) {
    while (i > 0) {
      const parent = i - 1 >> 1;
      if (this.items[i].priority < this.items[parent].priority) {
        [this.items[i], this.items[parent]] = [this.items[parent], this.items[i]];
        i = parent;
      } else {
        break;
      }
    }
  }
  sinkDown(i) {
    const n = this.items.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      if (left < n && this.items[left].priority < this.items[smallest].priority) {
        smallest = left;
      }
      if (right < n && this.items[right].priority < this.items[smallest].priority) {
        smallest = right;
      }
      if (smallest !== i) {
        [this.items[i], this.items[smallest]] = [this.items[smallest], this.items[i]];
        i = smallest;
      } else {
        break;
      }
    }
  }
}
function heuristic(a, b) {
  const absX = Math.abs(a.x - b.x);
  const absY = Math.abs(a.y - b.y);
  if (absX === 0 || absY === 0) {
    return absX + absY;
  }
  return absX + absY + 1;
}
var MOVE_DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 }
];
function isFreeInGrid(grid, c) {
  if (c.x < 0 || c.y < 0)
    return false;
  return !grid.has(gridKey(c));
}
function getPath(grid, from, to) {
  const pq = new MinHeap;
  pq.push({ coord: from, priority: 0 });
  const costSoFar = new Map;
  costSoFar.set(gridKey(from), 0);
  const cameFrom = new Map;
  cameFrom.set(gridKey(from), null);
  while (pq.length > 0) {
    const current = pq.pop().coord;
    if (gridCoordEquals(current, to)) {
      const path = [];
      let c = current;
      while (c !== null) {
        path.unshift(c);
        c = cameFrom.get(gridKey(c)) ?? null;
      }
      return path;
    }
    const currentCost = costSoFar.get(gridKey(current));
    for (const dir of MOVE_DIRS) {
      const next = { x: current.x + dir.x, y: current.y + dir.y };
      if (!isFreeInGrid(grid, next) && !gridCoordEquals(next, to)) {
        continue;
      }
      const newCost = currentCost + 1;
      const nextKey = gridKey(next);
      const existingCost = costSoFar.get(nextKey);
      if (existingCost === undefined || newCost < existingCost) {
        costSoFar.set(nextKey, newCost);
        const priority = newCost + heuristic(next, to);
        pq.push({ coord: next, priority });
        cameFrom.set(nextKey, current);
      }
    }
  }
  return null;
}
function mergePath(path) {
  if (path.length <= 2)
    return path;
  const toRemove = new Set;
  let step0 = path[0];
  let step1 = path[1];
  for (let idx = 2;idx < path.length; idx++) {
    const step2 = path[idx];
    const prevDx = step1.x - step0.x;
    const prevDy = step1.y - step0.y;
    const dx = step2.x - step1.x;
    const dy = step2.y - step1.y;
    if (prevDx === dx && prevDy === dy) {
      toRemove.add(idx - 1);
    }
    step0 = step1;
    step1 = step2;
  }
  return path.filter((_, i) => !toRemove.has(i));
}

// node_modules/beautiful-mermaid/src/ascii/edge-routing.ts
function getOpposite(d) {
  if (d === Up)
    return Down;
  if (d === Down)
    return Up;
  if (d === Left)
    return Right;
  if (d === Right)
    return Left;
  if (d === UpperRight)
    return LowerLeft;
  if (d === UpperLeft)
    return LowerRight;
  if (d === LowerRight)
    return UpperLeft;
  if (d === LowerLeft)
    return UpperRight;
  return Middle;
}
function dirEquals(a, b) {
  return a.x === b.x && a.y === b.y;
}
function determineDirection(from, to) {
  if (from.x === to.x) {
    return from.y < to.y ? Down : Up;
  } else if (from.y === to.y) {
    return from.x < to.x ? Right : Left;
  } else if (from.x < to.x) {
    return from.y < to.y ? LowerRight : UpperRight;
  } else {
    return from.y < to.y ? LowerLeft : UpperLeft;
  }
}
function selfReferenceDirection(graphDirection) {
  if (graphDirection === "LR")
    return [Right, Down, Down, Right];
  return [Down, Right, Right, Down];
}
function determineStartAndEndDir(edge, graphDirection) {
  if (edge.from === edge.to)
    return selfReferenceDirection(graphDirection);
  const d = determineDirection(edge.from.gridCoord, edge.to.gridCoord);
  let preferredDir;
  let preferredOppositeDir;
  let alternativeDir;
  let alternativeOppositeDir;
  const isBackwards = graphDirection === "LR" ? dirEquals(d, Left) || dirEquals(d, UpperLeft) || dirEquals(d, LowerLeft) : dirEquals(d, Up) || dirEquals(d, UpperLeft) || dirEquals(d, UpperRight);
  if (dirEquals(d, LowerRight)) {
    if (graphDirection === "LR") {
      preferredDir = Down;
      preferredOppositeDir = Left;
      alternativeDir = Right;
      alternativeOppositeDir = Up;
    } else {
      preferredDir = Right;
      preferredOppositeDir = Up;
      alternativeDir = Down;
      alternativeOppositeDir = Left;
    }
  } else if (dirEquals(d, UpperRight)) {
    if (graphDirection === "LR") {
      preferredDir = Up;
      preferredOppositeDir = Left;
      alternativeDir = Right;
      alternativeOppositeDir = Down;
    } else {
      preferredDir = Right;
      preferredOppositeDir = Down;
      alternativeDir = Up;
      alternativeOppositeDir = Left;
    }
  } else if (dirEquals(d, LowerLeft)) {
    if (graphDirection === "LR") {
      preferredDir = Down;
      preferredOppositeDir = Down;
      alternativeDir = Left;
      alternativeOppositeDir = Up;
    } else {
      preferredDir = Left;
      preferredOppositeDir = Up;
      alternativeDir = Down;
      alternativeOppositeDir = Right;
    }
  } else if (dirEquals(d, UpperLeft)) {
    if (graphDirection === "LR") {
      preferredDir = Down;
      preferredOppositeDir = Down;
      alternativeDir = Left;
      alternativeOppositeDir = Down;
    } else {
      preferredDir = Right;
      preferredOppositeDir = Right;
      alternativeDir = Up;
      alternativeOppositeDir = Right;
    }
  } else if (isBackwards) {
    if (graphDirection === "LR" && dirEquals(d, Left)) {
      preferredDir = Down;
      preferredOppositeDir = Down;
      alternativeDir = Left;
      alternativeOppositeDir = Right;
    } else if (graphDirection === "TD" && dirEquals(d, Up)) {
      preferredDir = Right;
      preferredOppositeDir = Right;
      alternativeDir = Up;
      alternativeOppositeDir = Down;
    } else {
      preferredDir = d;
      preferredOppositeDir = getOpposite(d);
      alternativeDir = d;
      alternativeOppositeDir = getOpposite(d);
    }
  } else {
    preferredDir = d;
    preferredOppositeDir = getOpposite(d);
    alternativeDir = d;
    alternativeOppositeDir = getOpposite(d);
  }
  return [preferredDir, preferredOppositeDir, alternativeDir, alternativeOppositeDir];
}
function determinePath(graph, edge) {
  const sourceSg = getNodeSubgraph(graph, edge.from);
  const targetSg = getNodeSubgraph(graph, edge.to);
  const effectiveDir = sourceSg && sourceSg === targetSg && sourceSg.direction ? sourceSg.direction : graph.config.graphDirection;
  const [preferredDir, preferredOppositeDir, alternativeDir, alternativeOppositeDir] = determineStartAndEndDir(edge, effectiveDir);
  const prefFrom = gridCoordDirection(edge.from.gridCoord, preferredDir);
  const prefTo = gridCoordDirection(edge.to.gridCoord, preferredOppositeDir);
  let preferredPath = getPath(graph.grid, prefFrom, prefTo);
  const altFrom = gridCoordDirection(edge.from.gridCoord, alternativeDir);
  const altTo = gridCoordDirection(edge.to.gridCoord, alternativeOppositeDir);
  let alternativePath = getPath(graph.grid, altFrom, altTo);
  if (preferredPath !== null && alternativePath !== null) {
    preferredPath = mergePath(preferredPath);
    alternativePath = mergePath(alternativePath);
    if (preferredPath.length <= alternativePath.length) {
      edge.startDir = preferredDir;
      edge.endDir = preferredOppositeDir;
      edge.path = preferredPath;
    } else {
      edge.startDir = alternativeDir;
      edge.endDir = alternativeOppositeDir;
      edge.path = alternativePath;
    }
    return;
  }
  if (preferredPath !== null) {
    edge.startDir = preferredDir;
    edge.endDir = preferredOppositeDir;
    edge.path = mergePath(preferredPath);
    return;
  }
  if (alternativePath !== null) {
    edge.startDir = alternativeDir;
    edge.endDir = alternativeOppositeDir;
    edge.path = mergePath(alternativePath);
    return;
  }
  edge.startDir = preferredDir;
  edge.endDir = preferredOppositeDir;
  edge.path = [prefFrom, prefTo];
}
function determineLabelLine(graph, edge) {
  if (edge.text.length === 0)
    return;
  const lenLabel = edge.text.length;
  const pathLen = edge.path.length;
  const isVerticalFlow = graph.config.graphDirection === "TD";
  const segments = [];
  for (let i = 1;i < pathLen; i++) {
    const p1 = edge.path[i - 1];
    const p2 = edge.path[i];
    const line = [p1, p2];
    const width = calculateLineWidth(graph, line);
    const isVertical = p1.x === p2.x;
    segments.push({ line, width, index: i, isVertical });
  }
  const suitableSegments = segments.filter((s) => s.width >= lenLabel && s.index > 1);
  let largestLine;
  if (suitableSegments.length > 0) {
    suitableSegments.sort((a, b) => b.index - a.index);
    largestLine = suitableSegments[0].line;
  } else {
    const fallbackSegments = segments.filter((s) => s.width >= lenLabel);
    if (fallbackSegments.length > 0) {
      fallbackSegments.sort((a, b) => b.index - a.index);
      largestLine = fallbackSegments[0].line;
    } else {
      segments.sort((a, b) => b.width - a.width);
      largestLine = segments[0]?.line ?? [edge.path[0], edge.path[1]];
    }
  }
  const minX = Math.min(largestLine[0].x, largestLine[1].x);
  const maxX = Math.max(largestLine[0].x, largestLine[1].x);
  const middleX = minX + Math.floor((maxX - minX) / 2);
  const current = graph.columnWidth.get(middleX) ?? 0;
  graph.columnWidth.set(middleX, Math.max(current, lenLabel + 2));
  edge.labelLine = [largestLine[0], largestLine[1]];
}
function calculateLineWidth(graph, line) {
  let total = 0;
  const startX = Math.min(line[0].x, line[1].x);
  const endX = Math.max(line[0].x, line[1].x);
  for (let x = startX;x <= endX; x++) {
    total += graph.columnWidth.get(x) ?? 0;
  }
  return total;
}

// node_modules/beautiful-mermaid/src/ascii/edge-bundling.ts
function analyzeEdgeBundles(graph) {
  if (graph.config.graphDirection !== "TD") {
    return [];
  }
  const bundles = [];
  const bundledEdges = new Set;
  const edgesByTarget = new Map;
  for (const edge of graph.edges) {
    if (edge.from === edge.to)
      continue;
    const existing = edgesByTarget.get(edge.to) ?? [];
    existing.push(edge);
    edgesByTarget.set(edge.to, existing);
  }
  for (const [target, edges] of edgesByTarget) {
    if (edges.length < 2)
      continue;
    if (!canBundle(edges, graph))
      continue;
    if (edges.some((e) => bundledEdges.has(e)))
      continue;
    const bundle = {
      type: "fan-in",
      edges: [...edges],
      sharedNode: target,
      otherNodes: edges.map((e) => e.from),
      junctionPoint: null,
      sharedPath: [],
      junctionDir: Middle,
      sharedNodeDir: Middle
    };
    for (const edge of edges) {
      edge.bundle = bundle;
      bundledEdges.add(edge);
    }
    bundles.push(bundle);
  }
  const edgesBySource = new Map;
  for (const edge of graph.edges) {
    if (edge.from === edge.to)
      continue;
    if (bundledEdges.has(edge))
      continue;
    const existing = edgesBySource.get(edge.from) ?? [];
    existing.push(edge);
    edgesBySource.set(edge.from, existing);
  }
  for (const [source, edges] of edgesBySource) {
    if (edges.length < 2)
      continue;
    if (!canBundle(edges, graph))
      continue;
    const bundle = {
      type: "fan-out",
      edges: [...edges],
      sharedNode: source,
      otherNodes: edges.map((e) => e.to),
      junctionPoint: null,
      sharedPath: [],
      junctionDir: Middle,
      sharedNodeDir: Middle
    };
    for (const edge of edges) {
      edge.bundle = bundle;
      bundledEdges.add(edge);
    }
    bundles.push(bundle);
  }
  return bundles;
}
function canBundle(edges, graph) {
  if (edges.length < 2)
    return false;
  const firstStyle = edges[0].style;
  const firstFromSg = getNodeSubgraph(graph, edges[0].from);
  const firstToSg = getNodeSubgraph(graph, edges[0].to);
  for (const edge of edges) {
    if (edge.style !== firstStyle)
      return false;
    if (edge.text.length > 0)
      return false;
    const fromSg = getNodeSubgraph(graph, edge.from);
    const toSg = getNodeSubgraph(graph, edge.to);
    if (fromSg !== firstFromSg || toSg !== firstToSg)
      return false;
    if (fromSg !== toSg)
      return false;
  }
  return true;
}
function calculateJunctionPoint(graph, bundle) {
  const dir = graph.config.graphDirection;
  const sharedCoord = bundle.sharedNode.gridCoord;
  const otherCoords = bundle.otherNodes.map((n) => n.gridCoord);
  if (bundle.type === "fan-in") {
    const minX = Math.min(...otherCoords.map((c) => c.x));
    const maxX = Math.max(...otherCoords.map((c) => c.x));
    const minY = Math.min(...otherCoords.map((c) => c.y));
    const maxY = Math.max(...otherCoords.map((c) => c.y));
    if (dir === "TD") {
      const junctionY = sharedCoord.y - 1;
      const centerX = Math.floor((minX + maxX) / 2) + 1;
      const junctionX = sharedCoord.x + 1;
      return { x: junctionX, y: junctionY };
    } else {
      const junctionX = sharedCoord.x - 1;
      const junctionY = sharedCoord.y + 1;
      return { x: junctionX, y: junctionY };
    }
  } else {
    const minX = Math.min(...otherCoords.map((c) => c.x));
    const maxX = Math.max(...otherCoords.map((c) => c.x));
    const minY = Math.min(...otherCoords.map((c) => c.y));
    const maxY = Math.max(...otherCoords.map((c) => c.y));
    if (dir === "TD") {
      const junctionY = sharedCoord.y + 3;
      const junctionX = sharedCoord.x + 1;
      return { x: junctionX, y: junctionY };
    } else {
      const junctionX = sharedCoord.x + 3;
      const junctionY = sharedCoord.y + 1;
      return { x: junctionX, y: junctionY };
    }
  }
}
function routeBundledEdges(graph, bundle) {
  const dir = graph.config.graphDirection;
  bundle.junctionPoint = calculateJunctionPoint(graph, bundle);
  const junction = bundle.junctionPoint;
  if (bundle.type === "fan-in") {
    bundle.junctionDir = dir === "TD" ? Up : Left;
    bundle.sharedNodeDir = dir === "TD" ? Down : Right;
    const targetCoord = bundle.sharedNode.gridCoord;
    const targetEntry = dir === "TD" ? { x: targetCoord.x + 1, y: targetCoord.y } : { x: targetCoord.x, y: targetCoord.y + 1 };
    const sharedPath = getPath(graph.grid, junction, targetEntry);
    bundle.sharedPath = sharedPath ? mergePath(sharedPath) : [junction, targetEntry];
    for (const edge of bundle.edges) {
      const sourceCoord = edge.from.gridCoord;
      const sourceExit = dir === "TD" ? { x: sourceCoord.x + 1, y: sourceCoord.y + 2 } : { x: sourceCoord.x + 2, y: sourceCoord.y + 1 };
      const pathToJunction = getPath(graph.grid, sourceExit, junction);
      edge.pathToJunction = pathToJunction ? mergePath(pathToJunction) : [sourceExit, junction];
      edge.startDir = dir === "TD" ? Down : Right;
      edge.endDir = dir === "TD" ? Up : Left;
      edge.path = [...edge.pathToJunction, ...bundle.sharedPath.slice(1)];
    }
  } else {
    bundle.junctionDir = dir === "TD" ? Down : Right;
    bundle.sharedNodeDir = dir === "TD" ? Up : Left;
    const sourceCoord = bundle.sharedNode.gridCoord;
    const sourceExit = dir === "TD" ? { x: sourceCoord.x + 1, y: sourceCoord.y + 2 } : { x: sourceCoord.x + 2, y: sourceCoord.y + 1 };
    const sharedPath = getPath(graph.grid, sourceExit, junction);
    bundle.sharedPath = sharedPath ? mergePath(sharedPath) : [sourceExit, junction];
    for (const edge of bundle.edges) {
      const targetCoord = edge.to.gridCoord;
      const targetEntry = dir === "TD" ? { x: targetCoord.x + 1, y: targetCoord.y } : { x: targetCoord.x, y: targetCoord.y + 1 };
      const pathToJunction = getPath(graph.grid, junction, targetEntry);
      edge.pathToJunction = pathToJunction ? mergePath(pathToJunction) : [junction, targetEntry];
      edge.startDir = dir === "TD" ? Down : Right;
      edge.endDir = dir === "TD" ? Up : Left;
      edge.path = [...bundle.sharedPath, ...edge.pathToJunction.slice(1)];
    }
  }
}
function processBundles(graph) {
  for (const bundle of graph.bundles) {
    routeBundledEdges(graph, bundle);
  }
}

// node_modules/beautiful-mermaid/src/ascii/multiline-utils.ts
function splitLines(label) {
  return label.split(`
`);
}
function maxLineWidth(label) {
  const lines = splitLines(label);
  return Math.max(...lines.map((l) => l.length), 0);
}
function lineCount(label) {
  return splitLines(label).length;
}

// node_modules/beautiful-mermaid/src/ascii/shapes/corners.ts
var SHAPE_CORNERS = {
  rectangle: {
    unicode: { tl: "┌", tr: "┐", bl: "└", br: "┘" },
    ascii: { tl: "+", tr: "+", bl: "+", br: "+" }
  },
  rounded: {
    unicode: { tl: "╭", tr: "╮", bl: "╰", br: "╯" },
    ascii: { tl: ".", tr: ".", bl: "'", br: "'" }
  },
  circle: {
    unicode: { tl: "◯", tr: "◯", bl: "◯", br: "◯" },
    ascii: { tl: "o", tr: "o", bl: "o", br: "o" }
  },
  doublecircle: {
    unicode: { tl: "◎", tr: "◎", bl: "◎", br: "◎" },
    ascii: { tl: "@", tr: "@", bl: "@", br: "@" }
  },
  diamond: {
    unicode: { tl: "◇", tr: "◇", bl: "◇", br: "◇" },
    ascii: { tl: "<", tr: ">", bl: "<", br: ">" }
  },
  hexagon: {
    unicode: { tl: "⌜", tr: "⌝", bl: "⌞", br: "⌟" },
    ascii: { tl: "*", tr: "*", bl: "*", br: "*" }
  },
  stadium: {
    unicode: { tl: "(", tr: ")", bl: "(", br: ")" },
    ascii: { tl: "(", tr: ")", bl: "(", br: ")" }
  },
  subroutine: {
    unicode: { tl: "╟", tr: "╢", bl: "╟", br: "╢" },
    ascii: { tl: "|", tr: "|", bl: "|", br: "|" }
  },
  cylinder: {
    unicode: { tl: "╭", tr: "╮", bl: "╰", br: "╯" },
    ascii: { tl: ".", tr: ".", bl: "'", br: "'" }
  },
  asymmetric: {
    unicode: { tl: "▷", tr: "┐", bl: "▷", br: "┘" },
    ascii: { tl: ">", tr: "+", bl: ">", br: "+" }
  },
  trapezoid: {
    unicode: { tl: "/", tr: "\\", bl: "└", br: "┘" },
    ascii: { tl: "/", tr: "\\", bl: "+", br: "+" }
  },
  "trapezoid-alt": {
    unicode: { tl: "┌", tr: "┐", bl: "\\", br: "/" },
    ascii: { tl: "+", tr: "+", bl: "\\", br: "/" }
  },
  "state-start": {
    unicode: { tl: "●", tr: "●", bl: "●", br: "●" },
    ascii: { tl: "*", tr: "*", bl: "*", br: "*" }
  },
  "state-end": {
    unicode: { tl: "◉", tr: "◉", bl: "◉", br: "◉" },
    ascii: { tl: "@", tr: "@", bl: "@", br: "@" }
  }
};
function getCorners(shape, useAscii) {
  const corners = SHAPE_CORNERS[shape] ?? SHAPE_CORNERS.rectangle;
  return useAscii ? corners.ascii : corners.unicode;
}

// node_modules/beautiful-mermaid/src/ascii/shapes/rectangle.ts
function getBoxDimensions(label, options) {
  const lines = splitLines(label);
  const maxLineWidth = Math.max(...lines.map((l) => l.length), 0);
  const lineCount = lines.length;
  const innerWidth = 2 * options.padding + maxLineWidth;
  const width = innerWidth + 2;
  const rawInnerHeight = lineCount + 2 * options.padding;
  const innerHeight = rawInnerHeight % 2 === 0 ? rawInnerHeight + 1 : rawInnerHeight;
  const height = innerHeight + 2;
  return {
    width,
    height,
    labelArea: {
      x: 1 + options.padding,
      y: 1 + options.padding,
      width: maxLineWidth,
      height: lineCount
    },
    gridColumns: [1, innerWidth, 1],
    gridRows: [1, innerHeight, 1]
  };
}
function renderBox(label, dimensions, corners, useAscii) {
  const { width, height } = dimensions;
  const canvas = mkCanvas(width - 1, height - 1);
  const from = { x: 0, y: 0 };
  const to = { x: width - 1, y: height - 1 };
  const hLine = useAscii ? "-" : "─";
  const vLine = useAscii ? "|" : "│";
  for (let x = from.x + 1;x < to.x; x++) {
    canvas[x][from.y] = hLine;
    canvas[x][to.y] = hLine;
  }
  for (let y = from.y + 1;y < to.y; y++) {
    canvas[from.x][y] = vLine;
    canvas[to.x][y] = vLine;
  }
  canvas[from.x][from.y] = corners.tl;
  canvas[to.x][from.y] = corners.tr;
  canvas[from.x][to.y] = corners.bl;
  canvas[to.x][to.y] = corners.br;
  const lines = splitLines(label);
  const w = width - 1;
  const h2 = height - 1;
  const centerY = Math.floor(h2 / 2);
  const startY = centerY - Math.floor((lines.length - 1) / 2);
  for (let i = 0;i < lines.length; i++) {
    const line = lines[i];
    const textX = Math.floor(w / 2) - Math.ceil(line.length / 2) + 1;
    for (let j = 0;j < line.length; j++) {
      const x = textX + j;
      const y = startY + i;
      if (x >= 0 && x < canvas.length && y >= 0 && y < canvas[0].length) {
        canvas[x][y] = line[j];
      }
    }
  }
  return canvas;
}
function getBoxAttachmentPoint(dir, dimensions, baseCoord) {
  const { width, height } = dimensions;
  const centerX = baseCoord.x + Math.floor(width / 2);
  const centerY = baseCoord.y + Math.floor(height / 2);
  if (dirEquals(dir, Up))
    return { x: centerX, y: baseCoord.y };
  if (dirEquals(dir, Down))
    return { x: centerX, y: baseCoord.y + height - 1 };
  if (dirEquals(dir, Left))
    return { x: baseCoord.x, y: centerY };
  if (dirEquals(dir, Right))
    return { x: baseCoord.x + width - 1, y: centerY };
  if (dirEquals(dir, UpperLeft))
    return { x: baseCoord.x, y: baseCoord.y };
  if (dirEquals(dir, UpperRight))
    return { x: baseCoord.x + width - 1, y: baseCoord.y };
  if (dirEquals(dir, LowerLeft))
    return { x: baseCoord.x, y: baseCoord.y + height - 1 };
  if (dirEquals(dir, LowerRight))
    return { x: baseCoord.x + width - 1, y: baseCoord.y + height - 1 };
  return { x: centerX, y: centerY };
}
var rectangleRenderer = {
  getDimensions: getBoxDimensions,
  render(label, dimensions, options) {
    const corners = getCorners("rectangle", options.useAscii);
    return renderBox(label, dimensions, corners, options.useAscii);
  },
  getAttachmentPoint: getBoxAttachmentPoint
};

// node_modules/beautiful-mermaid/src/ascii/shapes/diamond.ts
var diamondRenderer = {
  getDimensions: getBoxDimensions,
  render(label, dimensions, options) {
    const corners = getCorners("diamond", options.useAscii);
    return renderBox(label, dimensions, corners, options.useAscii);
  },
  getAttachmentPoint: getBoxAttachmentPoint
};

// node_modules/beautiful-mermaid/src/ascii/shapes/circle.ts
var circleRenderer = {
  getDimensions: getBoxDimensions,
  render(label, dimensions, options) {
    const corners = getCorners("circle", options.useAscii);
    return renderBox(label, dimensions, corners, options.useAscii);
  },
  getAttachmentPoint: getBoxAttachmentPoint
};

// node_modules/beautiful-mermaid/src/ascii/shapes/state.ts
var stateStartRenderer = {
  getDimensions(_label, _options) {
    const width = 5;
    const height = 3;
    return {
      width,
      height,
      labelArea: { x: 2, y: 1, width: 1, height: 1 },
      gridColumns: [1, 3, 1],
      gridRows: [1, 1, 1]
    };
  },
  render(_label, dimensions, options) {
    const { width, height } = dimensions;
    const canvas = mkCanvas(width - 1, height - 1);
    const centerX = Math.floor(width / 2);
    if (!options.useAscii) {
      canvas[0][0] = "╭";
      canvas[1][0] = "─";
      canvas[2][0] = "─";
      canvas[3][0] = "─";
      canvas[4][0] = "╮";
      canvas[0][1] = "│";
      canvas[centerX][1] = "●";
      canvas[4][1] = "│";
      canvas[0][2] = "╰";
      canvas[1][2] = "─";
      canvas[2][2] = "─";
      canvas[3][2] = "─";
      canvas[4][2] = "╯";
    } else {
      canvas[0][0] = ".";
      canvas[1][0] = "-";
      canvas[2][0] = "-";
      canvas[3][0] = "-";
      canvas[4][0] = ".";
      canvas[0][1] = "|";
      canvas[centerX][1] = "*";
      canvas[4][1] = "|";
      canvas[0][2] = "'";
      canvas[1][2] = "-";
      canvas[2][2] = "-";
      canvas[3][2] = "-";
      canvas[4][2] = "'";
    }
    return canvas;
  },
  getAttachmentPoint(dir, dimensions, baseCoord) {
    const { width, height } = dimensions;
    const centerX = baseCoord.x + Math.floor(width / 2);
    const centerY = baseCoord.y + Math.floor(height / 2);
    if (dirEquals(dir, Up))
      return { x: centerX, y: baseCoord.y };
    if (dirEquals(dir, Down))
      return { x: centerX, y: baseCoord.y + height - 1 };
    if (dirEquals(dir, Left))
      return { x: baseCoord.x, y: centerY };
    if (dirEquals(dir, Right))
      return { x: baseCoord.x + width - 1, y: centerY };
    return { x: centerX, y: centerY };
  }
};
var stateEndRenderer = {
  getDimensions(_label, _options) {
    const width = 5;
    const height = 3;
    return {
      width,
      height,
      labelArea: { x: 2, y: 1, width: 1, height: 1 },
      gridColumns: [1, 3, 1],
      gridRows: [1, 1, 1]
    };
  },
  render(_label, dimensions, options) {
    const { width, height } = dimensions;
    const canvas = mkCanvas(width - 1, height - 1);
    const centerX = Math.floor(width / 2);
    if (!options.useAscii) {
      canvas[0][0] = "╔";
      canvas[1][0] = "═";
      canvas[2][0] = "═";
      canvas[3][0] = "═";
      canvas[4][0] = "╗";
      canvas[0][1] = "║";
      canvas[centerX][1] = "◎";
      canvas[4][1] = "║";
      canvas[0][2] = "╚";
      canvas[1][2] = "═";
      canvas[2][2] = "═";
      canvas[3][2] = "═";
      canvas[4][2] = "╝";
    } else {
      canvas[0][0] = "#";
      canvas[1][0] = "=";
      canvas[2][0] = "=";
      canvas[3][0] = "=";
      canvas[4][0] = "#";
      canvas[0][1] = "#";
      canvas[centerX][1] = "*";
      canvas[4][1] = "#";
      canvas[0][2] = "#";
      canvas[1][2] = "=";
      canvas[2][2] = "=";
      canvas[3][2] = "=";
      canvas[4][2] = "#";
    }
    return canvas;
  },
  getAttachmentPoint(dir, dimensions, baseCoord) {
    const { width, height } = dimensions;
    const centerX = baseCoord.x + Math.floor(width / 2);
    const centerY = baseCoord.y + Math.floor(height / 2);
    if (dirEquals(dir, Up))
      return { x: centerX, y: baseCoord.y };
    if (dirEquals(dir, Down))
      return { x: centerX, y: baseCoord.y + height - 1 };
    if (dirEquals(dir, Left))
      return { x: baseCoord.x, y: centerY };
    if (dirEquals(dir, Right))
      return { x: baseCoord.x + width - 1, y: centerY };
    return { x: centerX, y: centerY };
  }
};

// node_modules/beautiful-mermaid/src/ascii/shapes/rounded.ts
var roundedRenderer = {
  getDimensions: getBoxDimensions,
  render(label, dimensions, options) {
    const corners = getCorners("rounded", options.useAscii);
    return renderBox(label, dimensions, corners, options.useAscii);
  },
  getAttachmentPoint: getBoxAttachmentPoint
};

// node_modules/beautiful-mermaid/src/ascii/shapes/stadium.ts
var stadiumRenderer = {
  getDimensions(label, options) {
    const lines = splitLines(label);
    const maxLineWidth = Math.max(...lines.map((l) => l.length), 0);
    const lineCount = lines.length;
    const innerWidth = 2 * options.padding + maxLineWidth;
    const width = innerWidth + 4;
    const innerHeight = lineCount + 2 * options.padding;
    const height = Math.max(innerHeight + 2, 3);
    return {
      width,
      height,
      labelArea: {
        x: 2 + options.padding,
        y: 1 + options.padding,
        width: maxLineWidth,
        height: lineCount
      },
      gridColumns: [2, innerWidth, 2],
      gridRows: [1, innerHeight, 1]
    };
  },
  render(label, dimensions, options) {
    const { width, height } = dimensions;
    const canvas = mkCanvas(width - 1, height - 1);
    const centerY = Math.floor(height / 2);
    const hChar = options.useAscii ? "-" : "─";
    if (height === 3) {
      canvas[0][centerY] = "(";
      canvas[width - 1][centerY] = ")";
    } else if (!options.useAscii) {
      canvas[0][0] = "╭";
      for (let x = 1;x < width - 1; x++)
        canvas[x][0] = hChar;
      canvas[width - 1][0] = "╮";
      for (let y = 1;y < height - 1; y++) {
        canvas[0][y] = "│";
        canvas[width - 1][y] = "│";
      }
      canvas[0][height - 1] = "╰";
      for (let x = 1;x < width - 1; x++)
        canvas[x][height - 1] = hChar;
      canvas[width - 1][height - 1] = "╯";
    } else {
      for (let y = 0;y < height; y++) {
        canvas[0][y] = "(";
        canvas[width - 1][y] = ")";
      }
      for (let x = 1;x < width - 1; x++) {
        canvas[x][0] = hChar;
        canvas[x][height - 1] = hChar;
      }
    }
    const lines = splitLines(label);
    const startY = centerY - Math.floor((lines.length - 1) / 2);
    for (let i = 0;i < lines.length; i++) {
      const line = lines[i];
      const textX = Math.floor(width / 2) - Math.floor(line.length / 2);
      for (let j = 0;j < line.length; j++) {
        const x = textX + j;
        const y = startY + i;
        if (x > 0 && x < width - 1 && y >= 0 && y < height) {
          canvas[x][y] = line[j];
        }
      }
    }
    return canvas;
  },
  getAttachmentPoint: getBoxAttachmentPoint
};

// node_modules/beautiful-mermaid/src/ascii/shapes/hexagon.ts
var hexagonRenderer = {
  getDimensions: getBoxDimensions,
  render(label, dimensions, options) {
    const corners = getCorners("hexagon", options.useAscii);
    return renderBox(label, dimensions, corners, options.useAscii);
  },
  getAttachmentPoint: getBoxAttachmentPoint
};

// node_modules/beautiful-mermaid/src/ascii/shapes/special.ts
var subroutineRenderer = {
  getDimensions(label, options) {
    const lines = splitLines(label);
    const maxLineWidth = Math.max(...lines.map((l) => l.length), 0);
    const lineCount = lines.length;
    const innerWidth = 2 * options.padding + maxLineWidth;
    const width = innerWidth + 4;
    const innerHeight = lineCount + 2 * options.padding;
    const height = innerHeight + 2;
    return {
      width,
      height,
      labelArea: {
        x: 2 + options.padding,
        y: 1 + options.padding,
        width: maxLineWidth,
        height: lineCount
      },
      gridColumns: [2, innerWidth, 2],
      gridRows: [1, innerHeight, 1]
    };
  },
  render(label, dimensions, options) {
    const { width, height } = dimensions;
    const canvas = mkCanvas(width - 1, height - 1);
    const hChar = options.useAscii ? "-" : "─";
    const vChar = options.useAscii ? "|" : "│";
    canvas[0][0] = options.useAscii ? "+" : "┌";
    canvas[1][0] = options.useAscii ? "+" : "┬";
    for (let x = 2;x < width - 2; x++)
      canvas[x][0] = hChar;
    canvas[width - 2][0] = options.useAscii ? "+" : "┬";
    canvas[width - 1][0] = options.useAscii ? "+" : "┐";
    for (let y = 1;y < height - 1; y++) {
      canvas[0][y] = vChar;
      canvas[1][y] = vChar;
      canvas[width - 2][y] = vChar;
      canvas[width - 1][y] = vChar;
    }
    canvas[0][height - 1] = options.useAscii ? "+" : "└";
    canvas[1][height - 1] = options.useAscii ? "+" : "┴";
    for (let x = 2;x < width - 2; x++)
      canvas[x][height - 1] = hChar;
    canvas[width - 2][height - 1] = options.useAscii ? "+" : "┴";
    canvas[width - 1][height - 1] = options.useAscii ? "+" : "┘";
    const lines = splitLines(label);
    const centerY = Math.floor(height / 2);
    const startY = centerY - Math.floor((lines.length - 1) / 2);
    for (let i = 0;i < lines.length; i++) {
      const line = lines[i];
      const textX = Math.floor(width / 2) - Math.floor(line.length / 2);
      for (let j = 0;j < line.length; j++) {
        const x = textX + j;
        const y = startY + i;
        if (x > 1 && x < width - 2 && y > 0 && y < height - 1) {
          canvas[x][y] = line[j];
        }
      }
    }
    return canvas;
  },
  getAttachmentPoint: getBoxAttachmentPoint
};
var doublecircleRenderer = {
  getDimensions: getBoxDimensions,
  render(label, dimensions, options) {
    const corners = getCorners("doublecircle", options.useAscii);
    return renderBox(label, dimensions, corners, options.useAscii);
  },
  getAttachmentPoint: getBoxAttachmentPoint
};
var cylinderRenderer = {
  getDimensions(label, options) {
    const lines = splitLines(label);
    const maxLineWidth = Math.max(...lines.map((l) => l.length), 0);
    const lineCount = lines.length;
    const innerWidth = 2 * options.padding + maxLineWidth;
    const width = innerWidth + 2;
    const innerHeight = lineCount + 2 * options.padding + 2;
    const height = innerHeight + 2;
    return {
      width,
      height,
      labelArea: {
        x: 1 + options.padding,
        y: 2 + options.padding,
        width: maxLineWidth,
        height: lineCount
      },
      gridColumns: [1, innerWidth, 1],
      gridRows: [2, innerHeight - 2, 2]
    };
  },
  render(label, dimensions, options) {
    const { width, height } = dimensions;
    const canvas = mkCanvas(width - 1, height - 1);
    const hChar = options.useAscii ? "-" : "─";
    const vChar = options.useAscii ? "|" : "│";
    canvas[0][0] = options.useAscii ? "." : "╭";
    for (let x = 1;x < width - 1; x++)
      canvas[x][0] = hChar;
    canvas[width - 1][0] = options.useAscii ? "." : "╮";
    canvas[0][1] = vChar;
    for (let x = 1;x < width - 1; x++)
      canvas[x][1] = hChar;
    canvas[width - 1][1] = vChar;
    for (let y = 2;y < height - 2; y++) {
      canvas[0][y] = vChar;
      canvas[width - 1][y] = vChar;
    }
    canvas[0][height - 2] = vChar;
    for (let x = 1;x < width - 1; x++)
      canvas[x][height - 2] = hChar;
    canvas[width - 1][height - 2] = vChar;
    canvas[0][height - 1] = options.useAscii ? "'" : "╰";
    for (let x = 1;x < width - 1; x++)
      canvas[x][height - 1] = hChar;
    canvas[width - 1][height - 1] = options.useAscii ? "'" : "╯";
    const lines = splitLines(label);
    const centerY = Math.floor(height / 2);
    const startY = centerY - Math.floor((lines.length - 1) / 2);
    for (let i = 0;i < lines.length; i++) {
      const line = lines[i];
      const textX = Math.floor(width / 2) - Math.floor(line.length / 2);
      for (let j = 0;j < line.length; j++) {
        const x = textX + j;
        const y = startY + i;
        if (x > 0 && x < width - 1 && y > 1 && y < height - 2) {
          canvas[x][y] = line[j];
        }
      }
    }
    return canvas;
  },
  getAttachmentPoint: getBoxAttachmentPoint
};
var asymmetricRenderer = {
  getDimensions: getBoxDimensions,
  render(label, dimensions, options) {
    const corners = getCorners("asymmetric", options.useAscii);
    return renderBox(label, dimensions, corners, options.useAscii);
  },
  getAttachmentPoint: getBoxAttachmentPoint
};
var trapezoidRenderer = {
  getDimensions: getBoxDimensions,
  render(label, dimensions, options) {
    const corners = getCorners("trapezoid", options.useAscii);
    return renderBox(label, dimensions, corners, options.useAscii);
  },
  getAttachmentPoint: getBoxAttachmentPoint
};
var trapezoidAltRenderer = {
  getDimensions: getBoxDimensions,
  render(label, dimensions, options) {
    const corners = getCorners("trapezoid-alt", options.useAscii);
    return renderBox(label, dimensions, corners, options.useAscii);
  },
  getAttachmentPoint: getBoxAttachmentPoint
};

// node_modules/beautiful-mermaid/src/ascii/shapes/index.ts
var shapeRegistry = new Map([
  ["rectangle", rectangleRenderer],
  ["rounded", roundedRenderer],
  ["diamond", diamondRenderer],
  ["stadium", stadiumRenderer],
  ["circle", circleRenderer],
  ["subroutine", subroutineRenderer],
  ["doublecircle", doublecircleRenderer],
  ["hexagon", hexagonRenderer],
  ["cylinder", cylinderRenderer],
  ["asymmetric", asymmetricRenderer],
  ["trapezoid", trapezoidRenderer],
  ["trapezoid-alt", trapezoidAltRenderer],
  ["state-start", stateStartRenderer],
  ["state-end", stateEndRenderer]
]);
function getShapeRenderer(shape) {
  return shapeRegistry.get(shape) ?? rectangleRenderer;
}
function getShapeDimensions(shape, label, options) {
  const renderer = getShapeRenderer(shape);
  return renderer.getDimensions(label, options);
}
function getShapeAttachmentPoint(shape, dir, dimensions, baseCoord) {
  const renderer = getShapeRenderer(shape);
  return renderer.getAttachmentPoint(dir, dimensions, baseCoord);
}

// node_modules/beautiful-mermaid/src/ascii/draw.ts
function drawNode(node, graph) {
  return drawBoxWithGridDimensions(node, graph);
}
function drawBoxWithGridDimensions(node, graph) {
  const gc = node.gridCoord;
  const useAscii = graph.config.useAscii;
  let w = 0;
  for (let i = 0;i < 2; i++) {
    w += graph.columnWidth.get(gc.x + i) ?? 0;
  }
  let h2 = 0;
  for (let i = 0;i < 2; i++) {
    h2 += graph.rowHeight.get(gc.y + i) ?? 0;
  }
  const from = { x: 0, y: 0 };
  const to = { x: w, y: h2 };
  const box = mkCanvas(Math.max(from.x, to.x), Math.max(from.y, to.y));
  const corners = getCorners(node.shape, useAscii);
  const isDoubleBox = node.shape === "state-end";
  const hChar = useAscii ? isDoubleBox ? "=" : "-" : isDoubleBox ? "═" : "─";
  const vChar = useAscii ? isDoubleBox ? "‖" : "|" : isDoubleBox ? "║" : "│";
  const doubleCorners = useAscii ? { tl: "#", tr: "#", bl: "#", br: "#" } : { tl: "╔", tr: "╗", bl: "╚", br: "╝" };
  const effectiveCorners = isDoubleBox ? doubleCorners : corners;
  for (let x = from.x + 1;x < to.x; x++)
    box[x][from.y] = hChar;
  for (let x = from.x + 1;x < to.x; x++)
    box[x][to.y] = hChar;
  for (let y = from.y + 1;y < to.y; y++)
    box[from.x][y] = vChar;
  for (let y = from.y + 1;y < to.y; y++)
    box[to.x][y] = vChar;
  box[from.x][from.y] = effectiveCorners.tl;
  box[to.x][from.y] = effectiveCorners.tr;
  box[from.x][to.y] = effectiveCorners.bl;
  box[to.x][to.y] = effectiveCorners.br;
  const label = node.displayLabel;
  const lines = splitLines(label);
  const textCenterY = from.y + Math.floor(h2 / 2);
  const startY = textCenterY - Math.floor((lines.length - 1) / 2);
  for (let i = 0;i < lines.length; i++) {
    const line = lines[i];
    const textX = from.x + Math.floor(w / 2) - Math.ceil(line.length / 2) + 1;
    for (let j = 0;j < line.length; j++) {
      if (textX + j >= 0 && textX + j < box.length && startY + i >= 0 && startY + i < box[0].length) {
        box[textX + j][startY + i] = line[j];
      }
    }
  }
  return box;
}
function drawBox(node, graph) {
  return drawNode(node, graph);
}
function drawMultiBox(sections, useAscii, padding = 1) {
  let maxTextWidth = 0;
  for (const section of sections) {
    for (const line of section) {
      maxTextWidth = Math.max(maxTextWidth, line.length);
    }
  }
  const innerWidth = maxTextWidth + 2 * padding;
  const boxWidth = innerWidth + 2;
  let totalLines = 0;
  for (const section of sections) {
    totalLines += Math.max(section.length, 1);
  }
  const numDividers = sections.length - 1;
  const boxHeight = totalLines + numDividers + 2;
  const hLine = useAscii ? "-" : "─";
  const vLine = useAscii ? "|" : "│";
  const tl = useAscii ? "+" : "┌";
  const tr = useAscii ? "+" : "┐";
  const bl = useAscii ? "+" : "└";
  const br = useAscii ? "+" : "┘";
  const divL = useAscii ? "+" : "├";
  const divR = useAscii ? "+" : "┤";
  const canvas = mkCanvas(boxWidth - 1, boxHeight - 1);
  canvas[0][0] = tl;
  for (let x = 1;x < boxWidth - 1; x++)
    canvas[x][0] = hLine;
  canvas[boxWidth - 1][0] = tr;
  canvas[0][boxHeight - 1] = bl;
  for (let x = 1;x < boxWidth - 1; x++)
    canvas[x][boxHeight - 1] = hLine;
  canvas[boxWidth - 1][boxHeight - 1] = br;
  for (let y = 1;y < boxHeight - 1; y++) {
    canvas[0][y] = vLine;
    canvas[boxWidth - 1][y] = vLine;
  }
  let row = 1;
  for (let s = 0;s < sections.length; s++) {
    const section = sections[s];
    const lines = section.length > 0 ? section : [""];
    for (const line of lines) {
      const startX = 1 + padding;
      for (let i = 0;i < line.length; i++) {
        canvas[startX + i][row] = line[i];
      }
      row++;
    }
    if (s < sections.length - 1) {
      canvas[0][row] = divL;
      for (let x = 1;x < boxWidth - 1; x++)
        canvas[x][row] = hLine;
      canvas[boxWidth - 1][row] = divR;
      row++;
    }
  }
  return canvas;
}
var LINE_CHARS = {
  solid: {
    h: { unicode: "─", ascii: "-" },
    v: { unicode: "│", ascii: "|" }
  },
  dotted: {
    h: { unicode: "┄", ascii: "." },
    v: { unicode: "┆", ascii: ":" }
  },
  thick: {
    h: { unicode: "━", ascii: "=" },
    v: { unicode: "┃", ascii: "‖" }
  }
};
function drawLine(canvas, from, to, offsetFrom, offsetTo, useAscii, style = "solid") {
  const dir = determineDirection(from, to);
  const drawnCoords = [];
  const chars = LINE_CHARS[style];
  const hChar = useAscii ? chars.h.ascii : chars.h.unicode;
  const vChar = useAscii ? chars.v.ascii : chars.v.unicode;
  if (dirEquals(dir, Up)) {
    for (let y = from.y - offsetFrom;y >= to.y - offsetTo; y--) {
      drawnCoords.push({ x: from.x, y });
      canvas[from.x][y] = vChar;
    }
  } else if (dirEquals(dir, Down)) {
    for (let y = from.y + offsetFrom;y <= to.y + offsetTo; y++) {
      drawnCoords.push({ x: from.x, y });
      canvas[from.x][y] = vChar;
    }
  } else if (dirEquals(dir, Left)) {
    for (let x = from.x - offsetFrom;x >= to.x - offsetTo; x--) {
      drawnCoords.push({ x, y: from.y });
      canvas[x][from.y] = hChar;
    }
  } else if (dirEquals(dir, Right)) {
    for (let x = from.x + offsetFrom;x <= to.x + offsetTo; x++) {
      drawnCoords.push({ x, y: from.y });
      canvas[x][from.y] = hChar;
    }
  } else if (dirEquals(dir, UpperLeft)) {
    for (let x = from.x - offsetFrom;x >= to.x; x--) {
      drawnCoords.push({ x, y: from.y });
      canvas[x][from.y] = hChar;
    }
    for (let y = from.y - 1;y >= to.y - offsetTo; y--) {
      drawnCoords.push({ x: to.x, y });
      canvas[to.x][y] = vChar;
    }
  } else if (dirEquals(dir, UpperRight)) {
    for (let x = from.x + offsetFrom;x <= to.x; x++) {
      drawnCoords.push({ x, y: from.y });
      canvas[x][from.y] = hChar;
    }
    for (let y = from.y - 1;y >= to.y - offsetTo; y--) {
      drawnCoords.push({ x: to.x, y });
      canvas[to.x][y] = vChar;
    }
  } else if (dirEquals(dir, LowerLeft)) {
    for (let x = from.x - offsetFrom;x >= to.x; x--) {
      drawnCoords.push({ x, y: from.y });
      canvas[x][from.y] = hChar;
    }
    for (let y = from.y + 1;y <= to.y + offsetTo; y++) {
      drawnCoords.push({ x: to.x, y });
      canvas[to.x][y] = vChar;
    }
  } else if (dirEquals(dir, LowerRight)) {
    const dx = to.x - from.x;
    if (dx <= 1) {
      for (let y = from.y + offsetFrom;y <= to.y + offsetTo; y++) {
        drawnCoords.push({ x: from.x, y });
        canvas[from.x][y] = vChar;
      }
    } else {
      for (let x = from.x + offsetFrom;x <= to.x; x++) {
        drawnCoords.push({ x, y: from.y });
        canvas[x][from.y] = hChar;
      }
      for (let y = from.y + 1;y <= to.y + offsetTo; y++) {
        drawnCoords.push({ x: to.x, y });
        canvas[to.x][y] = vChar;
      }
    }
  }
  return drawnCoords;
}
function drawArrow(graph, edge) {
  if (edge.path.length === 0) {
    const empty = copyCanvas(graph.canvas);
    return [empty, empty, empty, empty, empty, empty];
  }
  const labelCanvas = drawArrowLabel(graph, edge);
  const [pathCanvas, linesDrawn, lineDirs] = drawPath(graph, edge.path, edge.style);
  const boxStartCanvas = drawBoxStart(graph, edge.path, linesDrawn[0], edge.from.shape);
  let arrowHeadEndCanvas;
  if (edge.hasArrowEnd) {
    arrowHeadEndCanvas = drawArrowHead(graph, linesDrawn[linesDrawn.length - 1], lineDirs[lineDirs.length - 1]);
  } else {
    arrowHeadEndCanvas = copyCanvas(graph.canvas);
  }
  let arrowHeadStartCanvas;
  if (edge.hasArrowStart && linesDrawn.length > 0) {
    const firstLine = linesDrawn[0];
    const firstPoint = firstLine[0];
    const startDir = reverseDirection(lineDirs[0]);
    const arrowPos = { x: firstPoint.x, y: firstPoint.y };
    if (dirEquals(lineDirs[0], Right))
      arrowPos.x = firstPoint.x - 1;
    else if (dirEquals(lineDirs[0], Left))
      arrowPos.x = firstPoint.x + 1;
    else if (dirEquals(lineDirs[0], Down))
      arrowPos.y = firstPoint.y - 1;
    else if (dirEquals(lineDirs[0], Up))
      arrowPos.y = firstPoint.y + 1;
    const syntheticLine = [firstPoint, arrowPos];
    arrowHeadStartCanvas = drawArrowHead(graph, syntheticLine, startDir);
  } else {
    arrowHeadStartCanvas = copyCanvas(graph.canvas);
  }
  const cornersCanvas = drawCorners(graph, edge.path);
  return [pathCanvas, boxStartCanvas, arrowHeadEndCanvas, arrowHeadStartCanvas, cornersCanvas, labelCanvas];
}
function reverseDirection(dir) {
  if (dirEquals(dir, Up))
    return Down;
  if (dirEquals(dir, Down))
    return Up;
  if (dirEquals(dir, Left))
    return Right;
  if (dirEquals(dir, Right))
    return Left;
  if (dirEquals(dir, UpperLeft))
    return LowerRight;
  if (dirEquals(dir, UpperRight))
    return LowerLeft;
  if (dirEquals(dir, LowerLeft))
    return UpperRight;
  if (dirEquals(dir, LowerRight))
    return UpperLeft;
  return Middle;
}
function drawPath(graph, path, style = "solid") {
  const canvas = copyCanvas(graph.canvas);
  let previousCoord = path[0];
  const linesDrawn = [];
  const lineDirs = [];
  for (let i = 1;i < path.length; i++) {
    const nextCoord = path[i];
    const prevDC = gridToDrawingCoord(graph, previousCoord);
    const nextDC = gridToDrawingCoord(graph, nextCoord);
    if (drawingCoordEquals(prevDC, nextDC)) {
      previousCoord = nextCoord;
      continue;
    }
    const dir = determineDirection(previousCoord, nextCoord);
    const segment = drawLine(canvas, prevDC, nextDC, 1, -1, graph.config.useAscii, style);
    if (segment.length === 0)
      segment.push(prevDC);
    linesDrawn.push(segment);
    lineDirs.push(dir);
    previousCoord = nextCoord;
  }
  return [canvas, linesDrawn, lineDirs];
}
function drawBoxStart(graph, path, firstLine, sourceShape) {
  const canvas = copyCanvas(graph.canvas);
  if (graph.config.useAscii)
    return canvas;
  if (sourceShape === "state-start" || sourceShape === "state-end") {
    return canvas;
  }
  const from = firstLine[0];
  const dir = determineDirection(path[0], path[1]);
  if (dirEquals(dir, Up))
    canvas[from.x][from.y + 1] = "┴";
  else if (dirEquals(dir, Down))
    canvas[from.x][from.y - 1] = "┬";
  else if (dirEquals(dir, Left))
    canvas[from.x + 1][from.y] = "┤";
  else if (dirEquals(dir, Right))
    canvas[from.x - 1][from.y] = "├";
  return canvas;
}
function drawArrowHead(graph, lastLine, fallbackDir) {
  const canvas = copyCanvas(graph.canvas);
  if (lastLine.length === 0)
    return canvas;
  const from = lastLine[0];
  const lastPos = lastLine[lastLine.length - 1];
  let dir = determineDirection(from, lastPos);
  if (lastLine.length === 1 || dirEquals(dir, Middle))
    dir = fallbackDir;
  let char;
  if (!graph.config.useAscii) {
    if (dirEquals(dir, Up))
      char = "▲";
    else if (dirEquals(dir, Down))
      char = "▼";
    else if (dirEquals(dir, Left))
      char = "◄";
    else if (dirEquals(dir, Right))
      char = "►";
    else if (dirEquals(dir, UpperRight))
      char = "◥";
    else if (dirEquals(dir, UpperLeft))
      char = "◤";
    else if (dirEquals(dir, LowerRight))
      char = "◢";
    else if (dirEquals(dir, LowerLeft))
      char = "◣";
    else {
      if (dirEquals(fallbackDir, Up))
        char = "▲";
      else if (dirEquals(fallbackDir, Down))
        char = "▼";
      else if (dirEquals(fallbackDir, Left))
        char = "◄";
      else if (dirEquals(fallbackDir, Right))
        char = "►";
      else if (dirEquals(fallbackDir, UpperRight))
        char = "◥";
      else if (dirEquals(fallbackDir, UpperLeft))
        char = "◤";
      else if (dirEquals(fallbackDir, LowerRight))
        char = "◢";
      else if (dirEquals(fallbackDir, LowerLeft))
        char = "◣";
      else
        char = "●";
    }
  } else {
    if (dirEquals(dir, Up))
      char = "^";
    else if (dirEquals(dir, Down))
      char = "v";
    else if (dirEquals(dir, Left))
      char = "<";
    else if (dirEquals(dir, Right))
      char = ">";
    else {
      if (dirEquals(fallbackDir, Up))
        char = "^";
      else if (dirEquals(fallbackDir, Down))
        char = "v";
      else if (dirEquals(fallbackDir, Left))
        char = "<";
      else if (dirEquals(fallbackDir, Right))
        char = ">";
      else
        char = "*";
    }
  }
  canvas[lastPos.x][lastPos.y] = char;
  return canvas;
}
function drawCorners(graph, path) {
  const canvas = copyCanvas(graph.canvas);
  for (let idx = 1;idx < path.length - 1; idx++) {
    const coord = path[idx];
    const dc = gridToDrawingCoord(graph, coord);
    const prevDir = determineDirection(path[idx - 1], coord);
    const nextDir = determineDirection(coord, path[idx + 1]);
    let corner;
    if (!graph.config.useAscii) {
      if (dirEquals(prevDir, Right) && dirEquals(nextDir, Down) || dirEquals(prevDir, Up) && dirEquals(nextDir, Left)) {
        corner = "┐";
      } else if (dirEquals(prevDir, Right) && dirEquals(nextDir, Up) || dirEquals(prevDir, Down) && dirEquals(nextDir, Left)) {
        corner = "┘";
      } else if (dirEquals(prevDir, Left) && dirEquals(nextDir, Down) || dirEquals(prevDir, Up) && dirEquals(nextDir, Right)) {
        corner = "┌";
      } else if (dirEquals(prevDir, Left) && dirEquals(nextDir, Up) || dirEquals(prevDir, Down) && dirEquals(nextDir, Right)) {
        corner = "└";
      } else {
        corner = "+";
      }
    } else {
      corner = "+";
    }
    canvas[dc.x][dc.y] = corner;
  }
  return canvas;
}
function drawArrowLabel(graph, edge) {
  const canvas = copyCanvas(graph.canvas);
  if (edge.text.length === 0)
    return canvas;
  const drawingLine = lineToDrawing(graph, edge.labelLine);
  let isUpwardEdge;
  if (edge.path.length >= 2) {
    const startY = edge.path[0].y;
    const endY = edge.path[edge.path.length - 1].y;
    if (endY < startY) {
      isUpwardEdge = true;
    } else if (endY > startY) {
      isUpwardEdge = false;
    }
  }
  drawTextOnLine(canvas, drawingLine, edge.text, isUpwardEdge);
  return canvas;
}
function drawTextOnLine(canvas, line, label, isUpwardEdge) {
  if (line.length < 2)
    return;
  const minX = Math.min(line[0].x, line[1].x);
  const maxX = Math.max(line[0].x, line[1].x);
  const minY = Math.min(line[0].y, line[1].y);
  const maxY = Math.max(line[0].y, line[1].y);
  const middleX = minX + Math.floor((maxX - minX) / 2);
  let middleY = minY + Math.floor((maxY - minY) / 2);
  if (isUpwardEdge !== undefined && minX === maxX) {
    const segmentHeight = maxY - minY;
    const offset = Math.max(1, Math.floor(segmentHeight / 4));
    if (isUpwardEdge) {
      middleY = middleY + offset;
    } else {
      middleY = middleY - offset;
    }
  }
  const lines = splitLines(label);
  const startY = middleY - Math.floor((lines.length - 1) / 2);
  for (let i = 0;i < lines.length; i++) {
    const lineText = lines[i];
    const startX = middleX - Math.floor(lineText.length / 2);
    drawText(canvas, { x: startX, y: startY + i }, lineText);
  }
}
function getNodeAttachmentPoint(graph, node, dir) {
  const gc = node.gridCoord;
  let w = 0;
  for (let i = 0;i < 2; i++) {
    w += graph.columnWidth.get(gc.x + i) ?? 0;
  }
  let h2 = 0;
  for (let i = 0;i < 2; i++) {
    h2 += graph.rowHeight.get(gc.y + i) ?? 0;
  }
  const gridDimensions = {
    width: w + 1,
    height: h2 + 1,
    labelArea: { x: 0, y: 0, width: 0, height: 0 },
    gridColumns: [0, 0, 0],
    gridRows: [0, 0, 0]
  };
  const baseCoord = node.drawingCoord;
  return getShapeAttachmentPoint(node.shape, dir, gridDimensions, baseCoord);
}
function drawBundledEdgeSegment(graph, edge, bundle) {
  const empty = copyCanvas(graph.canvas);
  if (!edge.pathToJunction || edge.pathToJunction.length === 0) {
    return [empty, empty, empty, empty, empty, empty];
  }
  const pathCanvas = copyCanvas(graph.canvas);
  const useAscii = graph.config.useAscii;
  const drawingPath = edge.pathToJunction.map((gc, idx) => {
    if (bundle.type === "fan-in" && idx === 0) {
      return getNodeAttachmentPoint(graph, edge.from, edge.startDir);
    }
    if (bundle.type === "fan-out" && idx === edge.pathToJunction.length - 1) {
      return getNodeAttachmentPoint(graph, edge.to, edge.endDir);
    }
    return gridToDrawingCoord(graph, gc);
  });
  for (let i = 1;i < drawingPath.length; i++) {
    const from = drawingPath[i - 1];
    const to = drawingPath[i];
    if (!drawingCoordEquals(from, to)) {
      drawLine(pathCanvas, from, to, 1, -1, useAscii, edge.style);
    }
  }
  const cornersCanvas = copyCanvas(graph.canvas);
  for (let idx = 1;idx < edge.pathToJunction.length - 1; idx++) {
    const coord = edge.pathToJunction[idx];
    const dc = gridToDrawingCoord(graph, coord);
    const prevDir = determineDirection(edge.pathToJunction[idx - 1], coord);
    const nextDir = determineDirection(coord, edge.pathToJunction[idx + 1]);
    let corner;
    if (!useAscii) {
      if (dirEquals(prevDir, Right) && dirEquals(nextDir, Down) || dirEquals(prevDir, Up) && dirEquals(nextDir, Left)) {
        corner = "┐";
      } else if (dirEquals(prevDir, Right) && dirEquals(nextDir, Up) || dirEquals(prevDir, Down) && dirEquals(nextDir, Left)) {
        corner = "┘";
      } else if (dirEquals(prevDir, Left) && dirEquals(nextDir, Down) || dirEquals(prevDir, Up) && dirEquals(nextDir, Right)) {
        corner = "┌";
      } else if (dirEquals(prevDir, Left) && dirEquals(nextDir, Up) || dirEquals(prevDir, Down) && dirEquals(nextDir, Right)) {
        corner = "└";
      } else {
        corner = "+";
      }
    } else {
      corner = "+";
    }
    cornersCanvas[dc.x][dc.y] = corner;
  }
  const boxStartCanvas = copyCanvas(graph.canvas);
  if (bundle.type === "fan-in" && edge.pathToJunction.length >= 2) {
    const firstPoint = drawingPath[0];
    const dir = determineDirection(edge.pathToJunction[0], edge.pathToJunction[1]);
    if (!useAscii) {
      if (dirEquals(dir, Up))
        boxStartCanvas[firstPoint.x][firstPoint.y] = "┴";
      else if (dirEquals(dir, Down))
        boxStartCanvas[firstPoint.x][firstPoint.y] = "┬";
      else if (dirEquals(dir, Left))
        boxStartCanvas[firstPoint.x][firstPoint.y] = "┤";
      else if (dirEquals(dir, Right))
        boxStartCanvas[firstPoint.x][firstPoint.y] = "├";
    }
  }
  const labelCanvas = copyCanvas(graph.canvas);
  return [pathCanvas, boxStartCanvas, empty, empty, cornersCanvas, labelCanvas];
}
function drawBundleSharedPath(graph, bundle) {
  const pathCanvas = copyCanvas(graph.canvas);
  const cornersCanvas = copyCanvas(graph.canvas);
  if (bundle.sharedPath.length < 2) {
    return [pathCanvas, cornersCanvas];
  }
  const useAscii = graph.config.useAscii;
  const style = bundle.edges[0]?.style ?? "solid";
  const graphDir = graph.config.graphDirection;
  const drawingPath = bundle.sharedPath.map((gc, idx) => {
    if (bundle.type === "fan-in" && idx === bundle.sharedPath.length - 1) {
      const entryDir = graphDir === "TD" ? Up : Left;
      return getNodeAttachmentPoint(graph, bundle.sharedNode, entryDir);
    }
    if (bundle.type === "fan-out" && idx === 0) {
      const exitDir = graphDir === "TD" ? Down : Right;
      return getNodeAttachmentPoint(graph, bundle.sharedNode, exitDir);
    }
    return gridToDrawingCoord(graph, gc);
  });
  for (let i = 1;i < drawingPath.length; i++) {
    const from = drawingPath[i - 1];
    const to = drawingPath[i];
    if (!drawingCoordEquals(from, to)) {
      drawLine(pathCanvas, from, to, 1, -1, useAscii, style);
    }
  }
  for (let idx = 1;idx < bundle.sharedPath.length - 1; idx++) {
    const coord = bundle.sharedPath[idx];
    const dc = gridToDrawingCoord(graph, coord);
    const prevDir = determineDirection(bundle.sharedPath[idx - 1], coord);
    const nextDir = determineDirection(coord, bundle.sharedPath[idx + 1]);
    let corner;
    if (!useAscii) {
      if (dirEquals(prevDir, Right) && dirEquals(nextDir, Down) || dirEquals(prevDir, Up) && dirEquals(nextDir, Left)) {
        corner = "┐";
      } else if (dirEquals(prevDir, Right) && dirEquals(nextDir, Up) || dirEquals(prevDir, Down) && dirEquals(nextDir, Left)) {
        corner = "┘";
      } else if (dirEquals(prevDir, Left) && dirEquals(nextDir, Down) || dirEquals(prevDir, Up) && dirEquals(nextDir, Right)) {
        corner = "┌";
      } else if (dirEquals(prevDir, Left) && dirEquals(nextDir, Up) || dirEquals(prevDir, Down) && dirEquals(nextDir, Right)) {
        corner = "└";
      } else {
        corner = "+";
      }
    } else {
      corner = "+";
    }
    cornersCanvas[dc.x][dc.y] = corner;
  }
  return [pathCanvas, cornersCanvas];
}
function drawBundleArrowhead(graph, bundle) {
  const canvas = copyCanvas(graph.canvas);
  if (bundle.sharedPath.length < 2)
    return canvas;
  const lastIdx = bundle.sharedPath.length - 1;
  const secondLast = bundle.sharedPath[lastIdx - 1];
  const last = bundle.sharedPath[lastIdx];
  const dir = determineDirection(secondLast, last);
  const graphDir = graph.config.graphDirection;
  const entryDir = graphDir === "TD" ? Up : Left;
  const dc = getNodeAttachmentPoint(graph, bundle.sharedNode, entryDir);
  if (graphDir === "TD")
    dc.y -= 1;
  else
    dc.x -= 1;
  let char;
  if (!graph.config.useAscii) {
    if (dirEquals(dir, Up))
      char = "▲";
    else if (dirEquals(dir, Down))
      char = "▼";
    else if (dirEquals(dir, Left))
      char = "◄";
    else if (dirEquals(dir, Right))
      char = "►";
    else
      char = "▼";
  } else {
    if (dirEquals(dir, Up))
      char = "^";
    else if (dirEquals(dir, Down))
      char = "v";
    else if (dirEquals(dir, Left))
      char = "<";
    else if (dirEquals(dir, Right))
      char = ">";
    else
      char = "v";
  }
  canvas[dc.x][dc.y] = char;
  return canvas;
}
function drawBundledEdgeArrowhead(graph, edge) {
  const canvas = copyCanvas(graph.canvas);
  if (!edge.pathToJunction || edge.pathToJunction.length < 2)
    return canvas;
  const lastIdx = edge.pathToJunction.length - 1;
  const secondLast = edge.pathToJunction[lastIdx - 1];
  const last = edge.pathToJunction[lastIdx];
  const dir = determineDirection(secondLast, last);
  const graphDir = graph.config.graphDirection;
  const entryDir = graphDir === "TD" ? Up : Left;
  const dc = getNodeAttachmentPoint(graph, edge.to, entryDir);
  if (graphDir === "TD")
    dc.y -= 1;
  else
    dc.x -= 1;
  let char;
  if (!graph.config.useAscii) {
    if (dirEquals(dir, Up))
      char = "▲";
    else if (dirEquals(dir, Down))
      char = "▼";
    else if (dirEquals(dir, Left))
      char = "◄";
    else if (dirEquals(dir, Right))
      char = "►";
    else
      char = "▼";
  } else {
    if (dirEquals(dir, Up))
      char = "^";
    else if (dirEquals(dir, Down))
      char = "v";
    else if (dirEquals(dir, Left))
      char = "<";
    else if (dirEquals(dir, Right))
      char = ">";
    else
      char = "v";
  }
  canvas[dc.x][dc.y] = char;
  return canvas;
}
function drawJunctionCharacter(graph, bundle) {
  const canvas = copyCanvas(graph.canvas);
  if (!bundle.junctionPoint)
    return canvas;
  const dc = gridToDrawingCoord(graph, bundle.junctionPoint);
  const useAscii = graph.config.useAscii;
  let hasUp = false;
  let hasDown = false;
  let hasLeft = false;
  let hasRight = false;
  if (bundle.sharedPath.length >= 2) {
    const junctionIdx = bundle.type === "fan-in" ? 0 : bundle.sharedPath.length - 1;
    const adjacentIdx = bundle.type === "fan-in" ? 1 : bundle.sharedPath.length - 2;
    const sharedDir = determineDirection(bundle.sharedPath[junctionIdx], bundle.sharedPath[adjacentIdx]);
    if (dirEquals(sharedDir, Down))
      hasDown = true;
    else if (dirEquals(sharedDir, Up))
      hasUp = true;
    else if (dirEquals(sharedDir, Right))
      hasRight = true;
    else if (dirEquals(sharedDir, Left))
      hasLeft = true;
  }
  for (const edge of bundle.edges) {
    if (edge.pathToJunction && edge.pathToJunction.length >= 2) {
      const junctionIdx = bundle.type === "fan-in" ? edge.pathToJunction.length - 1 : 0;
      const adjacentIdx = bundle.type === "fan-in" ? edge.pathToJunction.length - 2 : 1;
      const arrivalDir = determineDirection(edge.pathToJunction[adjacentIdx], edge.pathToJunction[junctionIdx]);
      if (dirEquals(arrivalDir, Down))
        hasUp = true;
      else if (dirEquals(arrivalDir, Up))
        hasDown = true;
      else if (dirEquals(arrivalDir, Right))
        hasLeft = true;
      else if (dirEquals(arrivalDir, Left))
        hasRight = true;
    }
  }
  let char;
  if (!useAscii) {
    if (hasUp && hasDown && hasLeft && hasRight) {
      char = "┼";
    } else if (hasDown && hasLeft && hasRight && !hasUp) {
      char = "┬";
    } else if (hasUp && hasLeft && hasRight && !hasDown) {
      char = "┴";
    } else if (hasUp && hasDown && hasRight && !hasLeft) {
      char = "├";
    } else if (hasUp && hasDown && hasLeft && !hasRight) {
      char = "┤";
    } else if (hasLeft && hasRight) {
      char = "─";
    } else if (hasUp && hasDown) {
      char = "│";
    } else if (hasDown && hasRight) {
      char = "┌";
    } else if (hasDown && hasLeft) {
      char = "┐";
    } else if (hasUp && hasRight) {
      char = "└";
    } else if (hasUp && hasLeft) {
      char = "┘";
    } else {
      char = "┼";
    }
  } else {
    char = "+";
  }
  canvas[dc.x][dc.y] = char;
  return canvas;
}
function drawSubgraphBox(sg, graph) {
  const width = sg.maxX - sg.minX;
  const height = sg.maxY - sg.minY;
  if (width <= 0 || height <= 0)
    return mkCanvas(0, 0);
  const from = { x: 0, y: 0 };
  const to = { x: width, y: height };
  const canvas = mkCanvas(width, height);
  if (!graph.config.useAscii) {
    for (let x = from.x + 1;x < to.x; x++)
      canvas[x][from.y] = "─";
    for (let x = from.x + 1;x < to.x; x++)
      canvas[x][to.y] = "─";
    for (let y = from.y + 1;y < to.y; y++)
      canvas[from.x][y] = "│";
    for (let y = from.y + 1;y < to.y; y++)
      canvas[to.x][y] = "│";
    canvas[from.x][from.y] = "┌";
    canvas[to.x][from.y] = "┐";
    canvas[from.x][to.y] = "└";
    canvas[to.x][to.y] = "┘";
  } else {
    for (let x = from.x + 1;x < to.x; x++)
      canvas[x][from.y] = "-";
    for (let x = from.x + 1;x < to.x; x++)
      canvas[x][to.y] = "-";
    for (let y = from.y + 1;y < to.y; y++)
      canvas[from.x][y] = "|";
    for (let y = from.y + 1;y < to.y; y++)
      canvas[to.x][y] = "|";
    canvas[from.x][from.y] = "+";
    canvas[to.x][from.y] = "+";
    canvas[from.x][to.y] = "+";
    canvas[to.x][to.y] = "+";
  }
  return canvas;
}
function drawSubgraphLabel(sg, graph) {
  const width = sg.maxX - sg.minX;
  const height = sg.maxY - sg.minY;
  if (width <= 0 || height <= 0)
    return [mkCanvas(0, 0), { x: 0, y: 0 }];
  const canvas = mkCanvas(width, height);
  const lines = splitLines(sg.name);
  for (let i = 0;i < lines.length; i++) {
    const line = lines[i];
    const labelY = 1 + i;
    let labelX = Math.floor(width / 2) - Math.floor(line.length / 2);
    if (labelX < 1)
      labelX = 1;
    for (let j = 0;j < line.length; j++) {
      if (labelX + j < width && labelY < height) {
        canvas[labelX + j][labelY] = line[j];
      }
    }
  }
  return [canvas, { x: sg.minX, y: sg.minY }];
}
function sortSubgraphsByDepth(subgraphs) {
  function getDepth(sg) {
    return sg.parent === null ? 0 : 1 + getDepth(sg.parent);
  }
  const sorted = [...subgraphs];
  sorted.sort((a, b) => getDepth(a) - getDepth(b));
  return sorted;
}
function fillRolesFromCanvas(roleCanvas, canvas, offset, role) {
  for (let x = 0;x < canvas.length; x++) {
    for (let y = 0;y < (canvas[0]?.length ?? 0); y++) {
      const char = canvas[x]?.[y];
      if (char && char !== " ") {
        const rx = x + offset.x;
        const ry = y + offset.y;
        if (rx >= 0 && ry >= 0) {
          setRole(roleCanvas, rx, ry, role);
        }
      }
    }
  }
}
function fillRolesFromCanvases(roleCanvas, canvases, offset, role) {
  for (const canvas of canvases) {
    fillRolesFromCanvas(roleCanvas, canvas, offset, role);
  }
}
function fillRolesForNodeBox(roleCanvas, canvas, offset) {
  const isBorderChar = (c) => /^[┌┐└┘├┤┬┴┼│─╭╮╰╯+\-|.':]$/.test(c);
  for (let x = 0;x < canvas.length; x++) {
    for (let y = 0;y < (canvas[0]?.length ?? 0); y++) {
      const char = canvas[x]?.[y];
      if (char && char !== " ") {
        const rx = x + offset.x;
        const ry = y + offset.y;
        if (rx >= 0 && ry >= 0) {
          setRole(roleCanvas, rx, ry, isBorderChar(char) ? "border" : "text");
        }
      }
    }
  }
}
function drawGraph(graph) {
  const useAscii = graph.config.useAscii;
  const zero = { x: 0, y: 0 };
  const sortedSgs = sortSubgraphsByDepth(graph.subgraphs);
  for (const sg of sortedSgs) {
    const sgCanvas = drawSubgraphBox(sg, graph);
    const offset = { x: sg.minX, y: sg.minY };
    graph.canvas = mergeCanvases(graph.canvas, offset, useAscii, sgCanvas);
    fillRolesFromCanvas(graph.roleCanvas, sgCanvas, offset, "border");
  }
  for (const node of graph.nodes) {
    if (!node.drawn && node.drawingCoord && node.drawing) {
      graph.canvas = mergeCanvases(graph.canvas, node.drawingCoord, useAscii, node.drawing);
      fillRolesForNodeBox(graph.roleCanvas, node.drawing, node.drawingCoord);
      node.drawn = true;
    }
  }
  const lineCanvases = [];
  const cornerCanvases = [];
  const arrowHeadEndCanvases = [];
  const arrowHeadStartCanvases = [];
  const boxStartCanvases = [];
  const labelCanvases = [];
  const junctionCanvases = [];
  const processedBundles = new Set;
  for (const edge of graph.edges) {
    if (edge.bundle && edge.pathToJunction) {
      const bundle = edge.bundle;
      const [pathC, boxStartC, , , cornersC, labelC] = drawBundledEdgeSegment(graph, edge, bundle);
      lineCanvases.push(pathC);
      cornerCanvases.push(cornersC);
      boxStartCanvases.push(boxStartC);
      labelCanvases.push(labelC);
      if (!processedBundles.has(bundle)) {
        processedBundles.add(bundle);
        const [sharedPathC, sharedCornersC] = drawBundleSharedPath(graph, bundle);
        lineCanvases.push(sharedPathC);
        cornerCanvases.push(sharedCornersC);
        if (bundle.type === "fan-in") {
          const arrowHeadC = drawBundleArrowhead(graph, bundle);
          arrowHeadEndCanvases.push(arrowHeadC);
        }
        const junctionC = drawJunctionCharacter(graph, bundle);
        junctionCanvases.push(junctionC);
      }
      if (bundle.type === "fan-out" && edge.hasArrowEnd) {
        const arrowHeadC = drawBundledEdgeArrowhead(graph, edge);
        arrowHeadEndCanvases.push(arrowHeadC);
      }
    } else {
      const [pathC, boxStartC, arrowHeadEndC, arrowHeadStartC, cornersC, labelC] = drawArrow(graph, edge);
      lineCanvases.push(pathC);
      cornerCanvases.push(cornersC);
      arrowHeadEndCanvases.push(arrowHeadEndC);
      arrowHeadStartCanvases.push(arrowHeadStartC);
      boxStartCanvases.push(boxStartC);
      labelCanvases.push(labelC);
    }
  }
  graph.canvas = mergeCanvases(graph.canvas, zero, useAscii, ...lineCanvases);
  fillRolesFromCanvases(graph.roleCanvas, lineCanvases, zero, "line");
  graph.canvas = mergeCanvases(graph.canvas, zero, useAscii, ...cornerCanvases);
  fillRolesFromCanvases(graph.roleCanvas, cornerCanvases, zero, "corner");
  graph.canvas = mergeCanvases(graph.canvas, zero, useAscii, ...junctionCanvases);
  fillRolesFromCanvases(graph.roleCanvas, junctionCanvases, zero, "junction");
  graph.canvas = mergeCanvases(graph.canvas, zero, useAscii, ...arrowHeadEndCanvases);
  fillRolesFromCanvases(graph.roleCanvas, arrowHeadEndCanvases, zero, "arrow");
  graph.canvas = mergeCanvases(graph.canvas, zero, useAscii, ...boxStartCanvases);
  fillRolesFromCanvases(graph.roleCanvas, boxStartCanvases, zero, "junction");
  graph.canvas = mergeCanvases(graph.canvas, zero, useAscii, ...arrowHeadStartCanvases);
  fillRolesFromCanvases(graph.roleCanvas, arrowHeadStartCanvases, zero, "arrow");
  graph.canvas = mergeCanvases(graph.canvas, zero, useAscii, ...labelCanvases);
  fillRolesFromCanvases(graph.roleCanvas, labelCanvases, zero, "text");
  for (const sg of graph.subgraphs) {
    if (sg.nodes.length === 0)
      continue;
    const [labelCanvas, offset] = drawSubgraphLabel(sg, graph);
    graph.canvas = mergeCanvases(graph.canvas, offset, useAscii, labelCanvas);
    fillRolesFromCanvas(graph.roleCanvas, labelCanvas, offset, "text");
  }
  return graph.canvas;
}

// node_modules/beautiful-mermaid/src/ascii/grid.ts
function gridToDrawingCoord(graph, c, dir) {
  const target = dir ? { x: c.x + dir.x, y: c.y + dir.y } : c;
  let x = 0;
  for (let col = 0;col < target.x; col++) {
    x += graph.columnWidth.get(col) ?? 0;
  }
  let y = 0;
  for (let row = 0;row < target.y; row++) {
    y += graph.rowHeight.get(row) ?? 0;
  }
  const colW = graph.columnWidth.get(target.x) ?? 0;
  const rowH = graph.rowHeight.get(target.y) ?? 0;
  return {
    x: x + Math.floor(colW / 2) + graph.offsetX,
    y: y + Math.floor(rowH / 2) + graph.offsetY
  };
}
function lineToDrawing(graph, line) {
  return line.map((c) => gridToDrawingCoord(graph, c));
}
function reserveSpotInGrid(graph, node, requested, effectiveDir) {
  const dir = effectiveDir ?? getEffectiveDirection2(graph, node);
  if (graph.grid.has(gridKey(requested))) {
    if (dir === "LR") {
      return reserveSpotInGrid(graph, node, { x: requested.x, y: requested.y + 4 }, dir);
    } else {
      return reserveSpotInGrid(graph, node, { x: requested.x + 4, y: requested.y }, dir);
    }
  }
  for (let dx = 0;dx < 3; dx++) {
    for (let dy = 0;dy < 3; dy++) {
      const reserved = { x: requested.x + dx, y: requested.y + dy };
      graph.grid.set(gridKey(reserved), node);
    }
  }
  node.gridCoord = requested;
  return requested;
}
function setColumnWidth(graph, node) {
  const gc = node.gridCoord;
  const padding = graph.config.boxBorderPadding;
  const shapeDims = getShapeDimensions(node.shape, node.displayLabel, {
    useAscii: graph.config.useAscii,
    padding
  });
  const colWidths = shapeDims.gridColumns;
  const rowHeights = shapeDims.gridRows;
  for (let idx = 0;idx < colWidths.length; idx++) {
    const xCoord = gc.x + idx;
    const current = graph.columnWidth.get(xCoord) ?? 0;
    graph.columnWidth.set(xCoord, Math.max(current, colWidths[idx]));
  }
  for (let idx = 0;idx < rowHeights.length; idx++) {
    const yCoord = gc.y + idx;
    const current = graph.rowHeight.get(yCoord) ?? 0;
    graph.rowHeight.set(yCoord, Math.max(current, rowHeights[idx]));
  }
  if (gc.x > 0) {
    const current = graph.columnWidth.get(gc.x - 1) ?? 0;
    graph.columnWidth.set(gc.x - 1, Math.max(current, graph.config.paddingX));
  }
  if (gc.y > 0) {
    let basePadding = graph.config.paddingY;
    if (hasIncomingEdgeFromOutsideSubgraph(graph, node)) {
      const subgraphOverhead = 4;
      basePadding += subgraphOverhead;
    }
    const current = graph.rowHeight.get(gc.y - 1) ?? 0;
    graph.rowHeight.set(gc.y - 1, Math.max(current, basePadding));
  }
}
function increaseGridSizeForPath(graph, path) {
  for (const c of path) {
    if (!graph.columnWidth.has(c.x)) {
      graph.columnWidth.set(c.x, Math.floor(graph.config.paddingX / 2));
    }
    if (!graph.rowHeight.has(c.y)) {
      graph.rowHeight.set(c.y, Math.floor(graph.config.paddingY / 2));
    }
  }
}
function isNodeInAnySubgraph(graph, node) {
  return graph.subgraphs.some((sg) => sg.nodes.includes(node));
}
function getNodeSubgraph(graph, node) {
  let innermost = null;
  for (const sg of graph.subgraphs) {
    if (sg.nodes.includes(node)) {
      if (!innermost || isAncestorOrSelf2(innermost, sg)) {
        innermost = sg;
      }
    }
  }
  return innermost;
}
function isAncestorOrSelf2(candidate, target) {
  let current = target;
  while (current !== null) {
    if (current === candidate)
      return true;
    current = current.parent;
  }
  return false;
}
function getEffectiveDirection2(graph, node) {
  const sg = getNodeSubgraph(graph, node);
  if (sg?.direction) {
    return sg.direction;
  }
  return graph.config.graphDirection;
}
function hasIncomingEdgeFromOutsideSubgraph(graph, node) {
  const nodeSg = getNodeSubgraph(graph, node);
  if (!nodeSg)
    return false;
  let hasExternalEdge = false;
  for (const edge of graph.edges) {
    if (edge.to === node) {
      const sourceSg = getNodeSubgraph(graph, edge.from);
      if (sourceSg !== nodeSg) {
        hasExternalEdge = true;
        break;
      }
    }
  }
  if (!hasExternalEdge)
    return false;
  for (const otherNode of nodeSg.nodes) {
    if (otherNode === node || !otherNode.gridCoord)
      continue;
    let otherHasExternal = false;
    for (const edge of graph.edges) {
      if (edge.to === otherNode) {
        const sourceSg = getNodeSubgraph(graph, edge.from);
        if (sourceSg !== nodeSg) {
          otherHasExternal = true;
          break;
        }
      }
    }
    if (otherHasExternal && otherNode.gridCoord.y < node.gridCoord.y) {
      return false;
    }
  }
  return true;
}
function calculateSubgraphBoundingBox(graph, sg) {
  if (sg.nodes.length === 0)
    return;
  let minX = 1e6;
  let minY = 1e6;
  let maxX = -1e6;
  let maxY = -1e6;
  for (const child of sg.children) {
    calculateSubgraphBoundingBox(graph, child);
    if (child.nodes.length > 0) {
      minX = Math.min(minX, child.minX);
      minY = Math.min(minY, child.minY);
      maxX = Math.max(maxX, child.maxX);
      maxY = Math.max(maxY, child.maxY);
    }
  }
  for (const node of sg.nodes) {
    if (!node.drawingCoord || !node.drawing)
      continue;
    const nodeMinX = node.drawingCoord.x;
    const nodeMinY = node.drawingCoord.y;
    const nodeMaxX = nodeMinX + node.drawing.length - 1;
    const nodeMaxY = nodeMinY + node.drawing[0].length - 1;
    minX = Math.min(minX, nodeMinX);
    minY = Math.min(minY, nodeMinY);
    maxX = Math.max(maxX, nodeMaxX);
    maxY = Math.max(maxY, nodeMaxY);
  }
  const subgraphPadding = 2;
  const subgraphLabelSpace = 2;
  sg.minX = minX - subgraphPadding;
  sg.minY = minY - subgraphPadding - subgraphLabelSpace;
  sg.maxX = maxX + subgraphPadding;
  sg.maxY = maxY + subgraphPadding;
}
function ensureSubgraphSpacing(graph) {
  const minSpacing = 1;
  const rootSubgraphs = graph.subgraphs.filter((sg) => sg.parent === null && sg.nodes.length > 0);
  for (let i = 0;i < rootSubgraphs.length; i++) {
    for (let j = i + 1;j < rootSubgraphs.length; j++) {
      const sg1 = rootSubgraphs[i];
      const sg2 = rootSubgraphs[j];
      if (sg1.minX < sg2.maxX && sg1.maxX > sg2.minX) {
        if (sg1.maxY >= sg2.minY - minSpacing && sg1.minY < sg2.minY) {
          sg2.minY = sg1.maxY + minSpacing + 1;
        } else if (sg2.maxY >= sg1.minY - minSpacing && sg2.minY < sg1.minY) {
          sg1.minY = sg2.maxY + minSpacing + 1;
        }
      }
      if (sg1.minY < sg2.maxY && sg1.maxY > sg2.minY) {
        if (sg1.maxX >= sg2.minX - minSpacing && sg1.minX < sg2.minX) {
          sg2.minX = sg1.maxX + minSpacing + 1;
        } else if (sg2.maxX >= sg1.minX - minSpacing && sg2.minX < sg1.minX) {
          sg1.minX = sg2.maxX + minSpacing + 1;
        }
      }
    }
  }
}
function calculateSubgraphBoundingBoxes(graph) {
  for (const sg of graph.subgraphs) {
    calculateSubgraphBoundingBox(graph, sg);
  }
  ensureSubgraphSpacing(graph);
}
function offsetDrawingForSubgraphs(graph) {
  if (graph.subgraphs.length === 0)
    return;
  let minX = 0;
  let minY = 0;
  for (const sg of graph.subgraphs) {
    minX = Math.min(minX, sg.minX);
    minY = Math.min(minY, sg.minY);
  }
  const offsetX = -minX;
  const offsetY = -minY;
  if (offsetX === 0 && offsetY === 0)
    return;
  graph.offsetX = offsetX;
  graph.offsetY = offsetY;
  for (const sg of graph.subgraphs) {
    sg.minX += offsetX;
    sg.minY += offsetY;
    sg.maxX += offsetX;
    sg.maxY += offsetY;
  }
  for (const node of graph.nodes) {
    if (node.drawingCoord) {
      node.drawingCoord.x += offsetX;
      node.drawingCoord.y += offsetY;
    }
  }
}
function createMapping(graph) {
  const dir = graph.config.graphDirection;
  const highestPositionPerLevel = new Array(100).fill(0);
  const nodesFound = new Set;
  const initialRoots = [];
  for (const node of graph.nodes) {
    if (!nodesFound.has(node.name)) {
      initialRoots.push(node);
    }
    nodesFound.add(node.name);
    for (const child of getChildren(graph, node)) {
      nodesFound.add(child.name);
    }
  }
  const rootNodes = initialRoots.filter((node) => {
    const nodeSg = getNodeSubgraph(graph, node);
    if (!nodeSg)
      return true;
    for (const edge of graph.edges) {
      if (edge.to === node) {
        const sourceSg = getNodeSubgraph(graph, edge.from);
        if (sourceSg !== nodeSg) {
          return false;
        }
      }
    }
    return true;
  });
  let hasExternalRoots = false;
  let hasSubgraphRootsWithEdges = false;
  for (const node of rootNodes) {
    if (isNodeInAnySubgraph(graph, node)) {
      if (getChildren(graph, node).length > 0)
        hasSubgraphRootsWithEdges = true;
    } else {
      hasExternalRoots = true;
    }
  }
  const shouldSeparate = dir === "LR" && hasExternalRoots && hasSubgraphRootsWithEdges;
  let externalRootNodes;
  let subgraphRootNodes = [];
  if (shouldSeparate) {
    externalRootNodes = rootNodes.filter((n) => !isNodeInAnySubgraph(graph, n));
    subgraphRootNodes = rootNodes.filter((n) => isNodeInAnySubgraph(graph, n));
  } else {
    externalRootNodes = rootNodes;
  }
  for (const node of externalRootNodes) {
    const requested = dir === "LR" ? { x: 0, y: highestPositionPerLevel[0] } : { x: highestPositionPerLevel[0], y: 0 };
    reserveSpotInGrid(graph, graph.nodes[node.index], requested);
    highestPositionPerLevel[0] = highestPositionPerLevel[0] + 4;
  }
  if (shouldSeparate && subgraphRootNodes.length > 0) {
    const subgraphLevel = 4;
    for (const node of subgraphRootNodes) {
      const requested = dir === "LR" ? { x: subgraphLevel, y: highestPositionPerLevel[subgraphLevel] } : { x: highestPositionPerLevel[subgraphLevel], y: subgraphLevel };
      reserveSpotInGrid(graph, graph.nodes[node.index], requested);
      highestPositionPerLevel[subgraphLevel] = highestPositionPerLevel[subgraphLevel] + 4;
    }
  }
  let placedCount = externalRootNodes.length + subgraphRootNodes.length;
  while (placedCount < graph.nodes.length) {
    const prevCount = placedCount;
    for (const node of graph.nodes) {
      if (node.gridCoord === null)
        continue;
      const gc = node.gridCoord;
      for (const child of getChildren(graph, node)) {
        if (child.gridCoord !== null)
          continue;
        const parentSg = getNodeSubgraph(graph, node);
        const childSg = getNodeSubgraph(graph, child);
        const edgeDir = parentSg && parentSg === childSg && parentSg.direction ? parentSg.direction : graph.config.graphDirection;
        const childLevel = edgeDir === "LR" ? gc.x + 4 : gc.y + 4;
        let highestPosition;
        if (edgeDir !== graph.config.graphDirection) {
          highestPosition = edgeDir === "LR" ? gc.y : gc.x;
        } else {
          highestPosition = highestPositionPerLevel[childLevel];
        }
        const requested = edgeDir === "LR" ? { x: childLevel, y: highestPosition } : { x: highestPosition, y: childLevel };
        reserveSpotInGrid(graph, graph.nodes[child.index], requested, edgeDir);
        if (edgeDir === graph.config.graphDirection) {
          highestPositionPerLevel[childLevel] = highestPosition + 4;
        }
        placedCount++;
      }
    }
    if (placedCount === prevCount)
      break;
  }
  for (const node of graph.nodes) {
    setColumnWidth(graph, node);
  }
  graph.bundles = analyzeEdgeBundles(graph);
  processBundles(graph);
  for (const edge of graph.edges) {
    if (edge.bundle && edge.path.length > 0) {
      increaseGridSizeForPath(graph, edge.path);
      determineLabelLine(graph, edge);
      continue;
    }
    determinePath(graph, edge);
    increaseGridSizeForPath(graph, edge.path);
    determineLabelLine(graph, edge);
  }
  for (const node of graph.nodes) {
    node.drawingCoord = gridToDrawingCoord(graph, node.gridCoord);
    node.drawing = drawBox(node, graph);
  }
  setCanvasSizeToGrid(graph.canvas, graph.columnWidth, graph.rowHeight);
  setRoleCanvasSizeToGrid(graph.roleCanvas, graph.columnWidth, graph.rowHeight);
  calculateSubgraphBoundingBoxes(graph);
  offsetDrawingForSubgraphs(graph);
}
function getEdgesFromNode(graph, node) {
  return graph.edges.filter((e) => e.from.name === node.name);
}
function getChildren(graph, node) {
  return getEdgesFromNode(graph, node).map((e) => e.to);
}

// node_modules/beautiful-mermaid/src/sequence/parser.ts
function parseSequenceDiagram(lines) {
  const diagram = {
    actors: [],
    messages: [],
    blocks: [],
    notes: []
  };
  const actorIds = new Set;
  const blockStack = [];
  for (let i = 1;i < lines.length; i++) {
    const line = lines[i];
    const actorMatch = line.match(/^(participant|actor)\s+(\S+?)(?:\s+as\s+(.+))?$/);
    if (actorMatch) {
      const type = actorMatch[1];
      const id = actorMatch[2];
      const rawLabel = actorMatch[3]?.trim() ?? id;
      const label = normalizeBrTags(rawLabel);
      if (!actorIds.has(id)) {
        actorIds.add(id);
        diagram.actors.push({ id, label, type });
      }
      continue;
    }
    const noteMatch = line.match(/^Note\s+(left of|right of|over)\s+([^:]+):\s*(.+)$/i);
    if (noteMatch) {
      const posStr = noteMatch[1].toLowerCase();
      const actorsStr = noteMatch[2].trim();
      const text = normalizeBrTags(noteMatch[3].trim());
      const noteActorIds = actorsStr.split(",").map((s) => s.trim());
      for (const aid of noteActorIds) {
        ensureActor(diagram, actorIds, aid);
      }
      let position = "over";
      if (posStr === "left of")
        position = "left";
      else if (posStr === "right of")
        position = "right";
      diagram.notes.push({
        actorIds: noteActorIds,
        text,
        position,
        afterIndex: diagram.messages.length - 1
      });
      continue;
    }
    const blockMatch = line.match(/^(loop|alt|opt|par|critical|break|rect)\s*(.*)$/);
    if (blockMatch) {
      const blockType = blockMatch[1];
      const rawBlockLabel = blockMatch[2]?.trim() ?? "";
      const label = normalizeBrTags(rawBlockLabel);
      blockStack.push({
        type: blockType,
        label,
        startIndex: diagram.messages.length,
        dividers: []
      });
      continue;
    }
    const dividerMatch = line.match(/^(else|and)\s*(.*)$/);
    if (dividerMatch && blockStack.length > 0) {
      const rawDividerLabel = dividerMatch[2]?.trim() ?? "";
      const label = normalizeBrTags(rawDividerLabel);
      blockStack[blockStack.length - 1].dividers.push({
        index: diagram.messages.length,
        label
      });
      continue;
    }
    if (line === "end" && blockStack.length > 0) {
      const completed = blockStack.pop();
      diagram.blocks.push({
        type: completed.type,
        label: completed.label,
        startIndex: completed.startIndex,
        endIndex: Math.max(diagram.messages.length - 1, completed.startIndex),
        dividers: completed.dividers
      });
      continue;
    }
    const msgMatch = line.match(/^(\S+?)\s*(--?>?>|--?[)x]|--?>>|--?>)\s*([+-]?)(\S+?)\s*:\s*(.+)$/);
    if (msgMatch) {
      const from = msgMatch[1];
      const arrow = msgMatch[2];
      const activationMark = msgMatch[3];
      const to = msgMatch[4];
      const label = normalizeBrTags(msgMatch[5].trim());
      ensureActor(diagram, actorIds, from);
      ensureActor(diagram, actorIds, to);
      const lineStyle = arrow.startsWith("--") ? "dashed" : "solid";
      const arrowHead = arrow.includes(">>") || arrow.includes("x") ? "filled" : "open";
      const msg = {
        from,
        to,
        label,
        lineStyle,
        arrowHead
      };
      if (activationMark === "+")
        msg.activate = true;
      if (activationMark === "-")
        msg.deactivate = true;
      diagram.messages.push(msg);
      continue;
    }
    const simpleMsgMatch = line.match(/^(\S+?)\s*(->>|-->>|-\)|--\)|-x|--x|->|-->)\s*([+-]?)(\S+?)\s*:\s*(.+)$/);
    if (simpleMsgMatch) {
      const from = simpleMsgMatch[1];
      const arrow = simpleMsgMatch[2];
      const activationMark = simpleMsgMatch[3];
      const to = simpleMsgMatch[4];
      const label = normalizeBrTags(simpleMsgMatch[5].trim());
      ensureActor(diagram, actorIds, from);
      ensureActor(diagram, actorIds, to);
      const lineStyle = arrow.startsWith("--") ? "dashed" : "solid";
      const arrowHead = arrow.includes(">>") || arrow.includes("x") ? "filled" : "open";
      const msg = { from, to, label, lineStyle, arrowHead };
      if (activationMark === "+")
        msg.activate = true;
      if (activationMark === "-")
        msg.deactivate = true;
      diagram.messages.push(msg);
      continue;
    }
  }
  return diagram;
}
function ensureActor(diagram, actorIds, id) {
  if (!actorIds.has(id)) {
    actorIds.add(id);
    diagram.actors.push({ id, label: id, type: "participant" });
  }
}

// node_modules/beautiful-mermaid/src/ascii/sequence.ts
function renderSequenceAscii(text, config, colorMode, theme) {
  const lines = text.split(`
`).map((l) => l.trim()).filter((l) => l.length > 0 && !l.startsWith("%%"));
  const diagram = parseSequenceDiagram(lines);
  if (diagram.actors.length === 0)
    return "";
  const useAscii = config.useAscii;
  const H = useAscii ? "-" : "─";
  const V = useAscii ? "|" : "│";
  const TL = useAscii ? "+" : "┌";
  const TR = useAscii ? "+" : "┐";
  const BL = useAscii ? "+" : "└";
  const BR = useAscii ? "+" : "┘";
  const JT = useAscii ? "+" : "┬";
  const JB = useAscii ? "+" : "┴";
  const JL = useAscii ? "+" : "├";
  const JR = useAscii ? "+" : "┤";
  const actorIdx = new Map;
  diagram.actors.forEach((a, i) => actorIdx.set(a.id, i));
  const boxPad = 1;
  const actorBoxWidths = diagram.actors.map((a) => maxLineWidth(a.label) + 2 * boxPad + 2);
  const halfBox = actorBoxWidths.map((w) => Math.ceil(w / 2));
  const actorBoxHeights = diagram.actors.map((a) => lineCount(a.label) + 2);
  const actorBoxH = Math.max(...actorBoxHeights, 3);
  const adjMaxWidth = new Array(Math.max(diagram.actors.length - 1, 0)).fill(0);
  for (const msg of diagram.messages) {
    const fi = actorIdx.get(msg.from);
    const ti = actorIdx.get(msg.to);
    if (fi === ti)
      continue;
    const lo = Math.min(fi, ti);
    const hi = Math.max(fi, ti);
    const needed = maxLineWidth(msg.label) + 4;
    const numGaps = hi - lo;
    const perGap = Math.ceil(needed / numGaps);
    for (let g = lo;g < hi; g++) {
      adjMaxWidth[g] = Math.max(adjMaxWidth[g], perGap);
    }
  }
  const llX = [halfBox[0]];
  for (let i = 1;i < diagram.actors.length; i++) {
    const gap = Math.max(halfBox[i - 1] + halfBox[i] + 2, adjMaxWidth[i - 1] + 2, 10);
    llX[i] = llX[i - 1] + gap;
  }
  const msgArrowY = [];
  const msgLabelY = [];
  const blockStartY = new Map;
  const blockEndY = new Map;
  const divYMap = new Map;
  const notePositions = [];
  let curY = actorBoxH;
  for (let m = 0;m < diagram.messages.length; m++) {
    for (let b = 0;b < diagram.blocks.length; b++) {
      if (diagram.blocks[b].startIndex === m) {
        curY += 2;
        blockStartY.set(b, curY - 1);
      }
    }
    for (let b = 0;b < diagram.blocks.length; b++) {
      for (let d = 0;d < diagram.blocks[b].dividers.length; d++) {
        if (diagram.blocks[b].dividers[d].index === m) {
          curY += 1;
          divYMap.set(`${b}:${d}`, curY);
          curY += 1;
        }
      }
    }
    curY += 1;
    const msg = diagram.messages[m];
    const isSelf = msg.from === msg.to;
    const msgLineCount = lineCount(msg.label);
    if (isSelf) {
      msgLabelY[m] = curY + 1;
      msgArrowY[m] = curY;
      curY += 2 + msgLineCount;
    } else {
      msgLabelY[m] = curY;
      msgArrowY[m] = curY + msgLineCount;
      curY += msgLineCount + 1;
    }
    for (let n = 0;n < diagram.notes.length; n++) {
      if (diagram.notes[n].afterIndex === m) {
        curY += 1;
        const note = diagram.notes[n];
        const nLines = splitLines(note.text);
        const nWidth = Math.max(...nLines.map((l) => l.length)) + 4;
        const nHeight = nLines.length + 2;
        const aIdx = actorIdx.get(note.actorIds[0]) ?? 0;
        let nx;
        if (note.position === "left") {
          nx = llX[aIdx] - nWidth - 1;
        } else if (note.position === "right") {
          nx = llX[aIdx] + 2;
        } else {
          if (note.actorIds.length >= 2) {
            const aIdx2 = actorIdx.get(note.actorIds[1]) ?? aIdx;
            nx = Math.floor((llX[aIdx] + llX[aIdx2]) / 2) - Math.floor(nWidth / 2);
          } else {
            nx = llX[aIdx] - Math.floor(nWidth / 2);
          }
        }
        nx = Math.max(0, nx);
        notePositions.push({ x: nx, y: curY, width: nWidth, height: nHeight, lines: nLines });
        curY += nHeight;
      }
    }
    for (let b = 0;b < diagram.blocks.length; b++) {
      if (diagram.blocks[b].endIndex === m) {
        curY += 1;
        blockEndY.set(b, curY);
        curY += 1;
      }
    }
  }
  curY += 1;
  const footerY = curY;
  const totalH = footerY + actorBoxH;
  const lastLL = llX[llX.length - 1] ?? 0;
  const lastHalf = halfBox[halfBox.length - 1] ?? 0;
  let totalW = lastLL + lastHalf + 2;
  for (let m = 0;m < diagram.messages.length; m++) {
    const msg = diagram.messages[m];
    if (msg.from === msg.to) {
      const fi = actorIdx.get(msg.from);
      const selfRight = llX[fi] + 6 + 2 + msg.label.length;
      totalW = Math.max(totalW, selfRight + 1);
    }
  }
  for (const np of notePositions) {
    totalW = Math.max(totalW, np.x + np.width + 1);
  }
  const canvas = mkCanvas(totalW, totalH - 1);
  const rc = mkRoleCanvas(totalW, totalH - 1);
  function setC(x, y, ch, role) {
    if (x >= 0 && x < canvas.length && y >= 0 && y < (canvas[0]?.length ?? 0)) {
      canvas[x][y] = ch;
      setRole(rc, x, y, role);
    }
  }
  function drawActorBox(cx, topY, label) {
    const lines = splitLines(label);
    const maxW = maxLineWidth(label);
    const w = maxW + 2 * boxPad + 2;
    const h2 = lines.length + 2;
    const left = cx - Math.floor(w / 2);
    setC(left, topY, TL, "border");
    for (let x = 1;x < w - 1; x++)
      setC(left + x, topY, H, "border");
    setC(left + w - 1, topY, TR, "border");
    for (let i = 0;i < lines.length; i++) {
      const row = topY + 1 + i;
      setC(left, row, V, "border");
      setC(left + w - 1, row, V, "border");
      const line = lines[i];
      const ls = left + 1 + boxPad + Math.floor((maxW - line.length) / 2);
      for (let j = 0;j < line.length; j++) {
        setC(ls + j, row, line[j], "text");
      }
    }
    const bottomY = topY + h2 - 1;
    setC(left, bottomY, BL, "border");
    for (let x = 1;x < w - 1; x++)
      setC(left + x, bottomY, H, "border");
    setC(left + w - 1, bottomY, BR, "border");
  }
  for (let i = 0;i < diagram.actors.length; i++) {
    const x = llX[i];
    for (let y = actorBoxH;y <= footerY; y++) {
      setC(x, y, V, "line");
    }
  }
  for (let i = 0;i < diagram.actors.length; i++) {
    const actor = diagram.actors[i];
    drawActorBox(llX[i], 0, actor.label);
    drawActorBox(llX[i], footerY, actor.label);
    if (!useAscii) {
      setC(llX[i], actorBoxH - 1, JT, "junction");
      setC(llX[i], footerY, JB, "junction");
    }
  }
  for (let m = 0;m < diagram.messages.length; m++) {
    const msg = diagram.messages[m];
    const fi = actorIdx.get(msg.from);
    const ti = actorIdx.get(msg.to);
    const fromX = llX[fi];
    const toX = llX[ti];
    const isSelf = fi === ti;
    const isDashed = msg.lineStyle === "dashed";
    const isFilled = msg.arrowHead === "filled";
    const lineChar = isDashed ? useAscii ? "." : "╌" : H;
    if (isSelf) {
      const y0 = msgArrowY[m];
      const loopW = Math.max(4, 4);
      setC(fromX, y0, JL, "junction");
      for (let x = fromX + 1;x < fromX + loopW; x++)
        setC(x, y0, lineChar, "line");
      setC(fromX + loopW, y0, useAscii ? "+" : "┐", "corner");
      setC(fromX + loopW, y0 + 1, V, "line");
      const labelX = fromX + loopW + 2;
      for (let i = 0;i < msg.label.length; i++) {
        if (labelX + i < totalW)
          setC(labelX + i, y0 + 1, msg.label[i], "text");
      }
      const arrowChar = isFilled ? useAscii ? "<" : "◀" : useAscii ? "<" : "◁";
      setC(fromX, y0 + 2, arrowChar, "arrow");
      for (let x = fromX + 1;x < fromX + loopW; x++)
        setC(x, y0 + 2, lineChar, "line");
      setC(fromX + loopW, y0 + 2, useAscii ? "+" : "┘", "corner");
    } else {
      const labelY = msgLabelY[m];
      const arrowY = msgArrowY[m];
      const leftToRight = fromX < toX;
      const midX = Math.floor((fromX + toX) / 2);
      const msgLines = splitLines(msg.label);
      for (let lineIdx = 0;lineIdx < msgLines.length; lineIdx++) {
        const line = msgLines[lineIdx];
        const labelStart = midX - Math.floor(line.length / 2);
        const y = labelY + lineIdx;
        for (let i = 0;i < line.length; i++) {
          const lx = labelStart + i;
          if (lx >= 0 && lx < totalW)
            setC(lx, y, line[i], "text");
        }
      }
      if (leftToRight) {
        for (let x = fromX + 1;x < toX; x++)
          setC(x, arrowY, lineChar, "line");
        const ah = isFilled ? useAscii ? ">" : "▶" : useAscii ? ">" : "▷";
        setC(toX, arrowY, ah, "arrow");
      } else {
        for (let x = toX + 1;x < fromX; x++)
          setC(x, arrowY, lineChar, "line");
        const ah = isFilled ? useAscii ? "<" : "◀" : useAscii ? "<" : "◁";
        setC(toX, arrowY, ah, "arrow");
      }
    }
  }
  for (let b = 0;b < diagram.blocks.length; b++) {
    const block = diagram.blocks[b];
    const topY = blockStartY.get(b);
    const botY = blockEndY.get(b);
    if (topY === undefined || botY === undefined)
      continue;
    let minLX = totalW;
    let maxLX = 0;
    for (let m = block.startIndex;m <= block.endIndex; m++) {
      if (m >= diagram.messages.length)
        break;
      const msg = diagram.messages[m];
      const f = actorIdx.get(msg.from) ?? 0;
      const t = actorIdx.get(msg.to) ?? 0;
      minLX = Math.min(minLX, llX[Math.min(f, t)]);
      maxLX = Math.max(maxLX, llX[Math.max(f, t)]);
    }
    const bLeft = Math.max(0, minLX - 4);
    const bRight = Math.min(totalW - 1, maxLX + 4);
    setC(bLeft, topY, TL, "border");
    for (let x = bLeft + 1;x < bRight; x++)
      setC(x, topY, H, "border");
    setC(bRight, topY, TR, "border");
    const hdrLabel = block.label ? `${block.type} [${block.label}]` : block.type;
    const hdrLines = splitLines(hdrLabel);
    for (let lineIdx = 0;lineIdx < hdrLines.length && topY + lineIdx < botY; lineIdx++) {
      const line = hdrLines[lineIdx];
      for (let i = 0;i < line.length && bLeft + 1 + i < bRight; i++) {
        setC(bLeft + 1 + i, topY + lineIdx, line[i], "text");
      }
    }
    setC(bLeft, botY, BL, "border");
    for (let x = bLeft + 1;x < bRight; x++)
      setC(x, botY, H, "border");
    setC(bRight, botY, BR, "border");
    for (let y = topY + 1;y < botY; y++) {
      setC(bLeft, y, V, "border");
      setC(bRight, y, V, "border");
    }
    for (let d = 0;d < block.dividers.length; d++) {
      const dY = divYMap.get(`${b}:${d}`);
      if (dY === undefined)
        continue;
      const dashChar = isDashedH();
      setC(bLeft, dY, JL, "junction");
      for (let x = bLeft + 1;x < bRight; x++)
        setC(x, dY, dashChar, "line");
      setC(bRight, dY, JR, "junction");
      const dLabel = block.dividers[d].label;
      if (dLabel) {
        const dStr = `[${dLabel}]`;
        for (let i = 0;i < dStr.length && bLeft + 1 + i < bRight; i++) {
          setC(bLeft + 1 + i, dY, dStr[i], "text");
        }
      }
    }
  }
  for (const np of notePositions) {
    increaseSize(canvas, np.x + np.width, np.y + np.height);
    increaseRoleCanvasSize(rc, np.x + np.width, np.y + np.height);
    setC(np.x, np.y, TL, "border");
    for (let x = 1;x < np.width - 1; x++)
      setC(np.x + x, np.y, H, "border");
    setC(np.x + np.width - 1, np.y, TR, "border");
    for (let l = 0;l < np.lines.length; l++) {
      const ly = np.y + 1 + l;
      setC(np.x, ly, V, "border");
      setC(np.x + np.width - 1, ly, V, "border");
      for (let i = 0;i < np.lines[l].length; i++) {
        setC(np.x + 2 + i, ly, np.lines[l][i], "text");
      }
    }
    const by = np.y + np.height - 1;
    setC(np.x, by, BL, "border");
    for (let x = 1;x < np.width - 1; x++)
      setC(np.x + x, by, H, "border");
    setC(np.x + np.width - 1, by, BR, "border");
  }
  return canvasToString(canvas, { roleCanvas: rc, colorMode, theme });
  function isDashedH() {
    return useAscii ? "-" : "╌";
  }
}

// node_modules/beautiful-mermaid/src/class/parser.ts
function parseClassDiagram(lines) {
  const diagram = {
    classes: [],
    relationships: [],
    namespaces: []
  };
  const classMap = new Map;
  let currentNamespace = null;
  let currentClass = null;
  let braceDepth = 0;
  for (let i = 1;i < lines.length; i++) {
    const line = lines[i];
    if (currentClass && braceDepth > 0) {
      if (line === "}") {
        braceDepth--;
        if (braceDepth === 0) {
          currentClass = null;
        }
        continue;
      }
      const annotMatch = line.match(/^<<(\w+)>>$/);
      if (annotMatch) {
        currentClass.annotation = annotMatch[1];
        continue;
      }
      const member = parseMember(line);
      if (member) {
        if (member.isMethod) {
          currentClass.methods.push(member.member);
        } else {
          currentClass.attributes.push(member.member);
        }
      }
      continue;
    }
    const nsMatch = line.match(/^namespace\s+(\S+)\s*\{$/);
    if (nsMatch) {
      currentNamespace = { name: nsMatch[1], classIds: [] };
      continue;
    }
    if (line === "}" && currentNamespace) {
      diagram.namespaces.push(currentNamespace);
      currentNamespace = null;
      continue;
    }
    const classBlockMatch = line.match(/^class\s+(\S+?)(?:\s*~(\w+)~)?\s*\{$/);
    if (classBlockMatch) {
      const id = classBlockMatch[1];
      const generic = classBlockMatch[2];
      const cls = ensureClass(classMap, id);
      if (generic) {
        cls.label = `${id}<${generic}>`;
      }
      currentClass = cls;
      braceDepth = 1;
      if (currentNamespace) {
        currentNamespace.classIds.push(id);
      }
      continue;
    }
    const classOnlyMatch = line.match(/^class\s+(\S+?)(?:\s*~(\w+)~)?\s*$/);
    if (classOnlyMatch) {
      const id = classOnlyMatch[1];
      const generic = classOnlyMatch[2];
      const cls = ensureClass(classMap, id);
      if (generic) {
        cls.label = `${id}<${generic}>`;
      }
      if (currentNamespace) {
        currentNamespace.classIds.push(id);
      }
      continue;
    }
    const inlineAnnotMatch = line.match(/^class\s+(\S+?)\s*\{\s*<<(\w+)>>\s*\}$/);
    if (inlineAnnotMatch) {
      const cls = ensureClass(classMap, inlineAnnotMatch[1]);
      cls.annotation = inlineAnnotMatch[2];
      continue;
    }
    const inlineAttrMatch = line.match(/^(\S+?)\s*:\s*(.+)$/);
    if (inlineAttrMatch) {
      const rest = inlineAttrMatch[2];
      if (!rest.match(/<\|--|--|\*--|o--|-->|\.\.>|\.\.\|>/)) {
        const cls = ensureClass(classMap, inlineAttrMatch[1]);
        const member = parseMember(rest);
        if (member) {
          if (member.isMethod) {
            cls.methods.push(member.member);
          } else {
            cls.attributes.push(member.member);
          }
        }
        continue;
      }
    }
    const rel = parseRelationship(line);
    if (rel) {
      ensureClass(classMap, rel.from);
      ensureClass(classMap, rel.to);
      diagram.relationships.push(rel);
      continue;
    }
  }
  diagram.classes = [...classMap.values()];
  return diagram;
}
function ensureClass(classMap, id) {
  let cls = classMap.get(id);
  if (!cls) {
    cls = { id, label: id, attributes: [], methods: [] };
    classMap.set(id, cls);
  }
  return cls;
}
function parseMember(line) {
  const trimmed = line.trim().replace(/;$/, "");
  if (!trimmed)
    return null;
  let visibility = "";
  let rest = trimmed;
  if (/^[+\-#~]/.test(rest)) {
    visibility = rest[0];
    rest = rest.slice(1).trim();
  }
  const methodMatch = rest.match(/^(.+?)\(([^)]*)\)(?:\s*(.+))?$/);
  if (methodMatch) {
    const name = methodMatch[1].trim();
    const params = methodMatch[2]?.trim() || undefined;
    const type = methodMatch[3]?.trim();
    const isStatic = name.endsWith("$") || rest.includes("$");
    const isAbstract = name.endsWith("*") || rest.includes("*");
    return {
      member: {
        visibility,
        name: name.replace(/[$*]$/, ""),
        type: type || undefined,
        isStatic,
        isAbstract,
        isMethod: true,
        params
      },
      isMethod: true
    };
  }
  const parts = rest.split(/\s+/);
  let name;
  let type;
  if (parts.length >= 2) {
    type = parts[0];
    name = parts.slice(1).join(" ");
  } else {
    name = parts[0] ?? rest;
  }
  const isStatic = name.endsWith("$");
  const isAbstract = name.endsWith("*");
  return {
    member: {
      visibility,
      name: name.replace(/[$*]$/, ""),
      type: type || undefined,
      isStatic,
      isAbstract,
      isMethod: false
    },
    isMethod: false
  };
}
function parseRelationship(line) {
  const match = line.match(/^(\S+?)\s+(?:"([^"]*?)"\s+)?(<\|--|<\|\.\.|\*--|o--|-->|--\*|--o|--\|>|\.\.>|\.\.\|>|<--|<\.\.?|--)\s+(?:"([^"]*?)"\s+)?(\S+?)(?:\s*:\s*(.+))?$/);
  if (!match)
    return null;
  const from = match[1];
  const rawFromCardinality = match[2];
  const fromCardinality = rawFromCardinality ? normalizeBrTags(rawFromCardinality) : undefined;
  const arrow = match[3].trim();
  const rawToCardinality = match[4];
  const toCardinality = rawToCardinality ? normalizeBrTags(rawToCardinality) : undefined;
  const to = match[5];
  const rawLabel = match[6]?.trim();
  const label = rawLabel ? normalizeBrTags(rawLabel) : undefined;
  const parsed = parseArrow(arrow);
  if (!parsed)
    return null;
  return { from, to, type: parsed.type, markerAt: parsed.markerAt, label, fromCardinality, toCardinality };
}
function parseArrow(arrow) {
  const a = arrow.trim();
  switch (a) {
    case "<|--":
      return { type: "inheritance", markerAt: "from" };
    case "--|>":
      return { type: "inheritance", markerAt: "to" };
    case "<|..":
      return { type: "realization", markerAt: "from" };
    case "..|>":
      return { type: "realization", markerAt: "to" };
    case "*--":
      return { type: "composition", markerAt: "from" };
    case "--*":
      return { type: "composition", markerAt: "to" };
    case "o--":
      return { type: "aggregation", markerAt: "from" };
    case "--o":
      return { type: "aggregation", markerAt: "to" };
    case "-->":
      return { type: "association", markerAt: "to" };
    case "<--":
      return { type: "association", markerAt: "from" };
    case "..>":
      return { type: "dependency", markerAt: "to" };
    case "<..":
      return { type: "dependency", markerAt: "from" };
    case "--":
      return { type: "association", markerAt: "to" };
    default:
      return null;
  }
}

// node_modules/beautiful-mermaid/src/ascii/class-diagram.ts
function classifyBoxChar(ch) {
  if (/^[┌┐└┘├┤┬┴┼│─╭╮╰╯+\-|]$/.test(ch))
    return "border";
  return "text";
}
function formatMember(m) {
  const vis = m.visibility || "";
  const type = m.type ? `: ${m.type}` : "";
  return `${vis}${m.name}${type}`;
}
function buildClassSections(cls) {
  const header = [];
  if (cls.annotation)
    header.push(`<<${cls.annotation}>>`);
  const nameLines = splitLines(cls.label);
  header.push(...nameLines);
  const attrs = cls.attributes.map(formatMember);
  const methods = cls.methods.map(formatMember);
  if (attrs.length === 0 && methods.length === 0)
    return [header];
  if (methods.length === 0)
    return [header, attrs];
  return [header, attrs, methods];
}
function getRelMarker(type, markerAt) {
  const dashed = type === "dependency" || type === "realization";
  return { type, markerAt, dashed };
}
function getMarkerShape(type, useAscii, direction) {
  switch (type) {
    case "inheritance":
    case "realization":
      if (direction === "down") {
        return useAscii ? "^" : "△";
      } else if (direction === "up") {
        return useAscii ? "v" : "▽";
      } else if (direction === "left") {
        return useAscii ? ">" : "◁";
      } else {
        return useAscii ? "<" : "▷";
      }
    case "composition":
      return useAscii ? "*" : "◆";
    case "aggregation":
      return useAscii ? "o" : "◇";
    case "association":
    case "dependency":
      if (direction === "down") {
        return useAscii ? "v" : "▼";
      } else if (direction === "up") {
        return useAscii ? "^" : "▲";
      } else if (direction === "left") {
        return useAscii ? "<" : "◀";
      } else {
        return useAscii ? ">" : "▶";
      }
  }
}
function renderClassAscii(text, config, colorMode, theme) {
  const lines = text.split(`
`).map((l) => l.trim()).filter((l) => l.length > 0 && !l.startsWith("%%"));
  const diagram = parseClassDiagram(lines);
  if (diagram.classes.length === 0)
    return "";
  const useAscii = config.useAscii;
  const hGap = 4;
  const vGap = 3;
  const classSections = new Map;
  const classBoxW = new Map;
  const classBoxH = new Map;
  for (const cls of diagram.classes) {
    const sections = buildClassSections(cls);
    classSections.set(cls.id, sections);
    let maxTextW = 0;
    for (const section of sections) {
      for (const line of section)
        maxTextW = Math.max(maxTextW, line.length);
    }
    const boxW = maxTextW + 4;
    let totalLines = 0;
    for (const section of sections)
      totalLines += Math.max(section.length, 1);
    const boxH = totalLines + (sections.length - 1) + 2;
    classBoxW.set(cls.id, boxW);
    classBoxH.set(cls.id, boxH);
  }
  const classById = new Map;
  for (const cls of diagram.classes)
    classById.set(cls.id, cls);
  const parents = new Map;
  const children = new Map;
  for (const rel of diagram.relationships) {
    const isHierarchical = rel.type === "inheritance" || rel.type === "realization";
    const parentId = isHierarchical && rel.markerAt === "to" ? rel.to : rel.from;
    const childId = isHierarchical && rel.markerAt === "to" ? rel.from : rel.to;
    if (!parents.has(childId))
      parents.set(childId, new Set);
    parents.get(childId).add(parentId);
    if (!children.has(parentId))
      children.set(parentId, new Set);
    children.get(parentId).add(childId);
  }
  const level = new Map;
  const roots = diagram.classes.filter((c) => !parents.has(c.id) || parents.get(c.id).size === 0);
  const queue = roots.map((c) => c.id);
  for (const id of queue)
    level.set(id, 0);
  const levelCap = diagram.classes.length - 1;
  let qi = 0;
  while (qi < queue.length) {
    const id = queue[qi++];
    const childSet = children.get(id);
    if (!childSet)
      continue;
    for (const childId of childSet) {
      const newLevel = (level.get(id) ?? 0) + 1;
      if (newLevel > levelCap)
        continue;
      if (!level.has(childId) || level.get(childId) < newLevel) {
        level.set(childId, newLevel);
        queue.push(childId);
      }
    }
  }
  for (const cls of diagram.classes) {
    if (!level.has(cls.id))
      level.set(cls.id, 0);
  }
  const maxLevel = Math.max(...[...level.values()], 0);
  const levelGroups = Array.from({ length: maxLevel + 1 }, () => []);
  for (const cls of diagram.classes) {
    levelGroups[level.get(cls.id)].push(cls.id);
  }
  const placed = new Map;
  let currentY = 0;
  for (let lv = 0;lv <= maxLevel; lv++) {
    const group = levelGroups[lv];
    if (group.length === 0)
      continue;
    let currentX = 0;
    let maxH = 0;
    for (const id of group) {
      const cls = classById.get(id);
      const w = classBoxW.get(id);
      const h2 = classBoxH.get(id);
      placed.set(id, {
        cls,
        sections: classSections.get(id),
        x: currentX,
        y: currentY,
        width: w,
        height: h2
      });
      currentX += w + hGap;
      maxH = Math.max(maxH, h2);
    }
    currentY += maxH + vGap;
  }
  let totalW = 0;
  let totalH = 0;
  for (const p of placed.values()) {
    totalW = Math.max(totalW, p.x + p.width);
    totalH = Math.max(totalH, p.y + p.height);
  }
  totalW += 4;
  totalH += 2;
  const canvas = mkCanvas(totalW - 1, totalH - 1);
  const rc = mkRoleCanvas(totalW - 1, totalH - 1);
  function setC(x, y, ch, role) {
    if (x >= 0 && x < canvas.length && y >= 0 && y < (canvas[0]?.length ?? 0)) {
      canvas[x][y] = ch;
      setRole(rc, x, y, role);
    }
  }
  for (const p of placed.values()) {
    const boxCanvas = drawMultiBox(p.sections, useAscii);
    for (let bx = 0;bx < boxCanvas.length; bx++) {
      for (let by = 0;by < boxCanvas[0].length; by++) {
        const ch = boxCanvas[bx][by];
        if (ch !== " ") {
          const cx = p.x + bx;
          const cy = p.y + by;
          if (cx < totalW && cy < totalH) {
            setC(cx, cy, ch, classifyBoxChar(ch));
          }
        }
      }
    }
  }
  const boxOccupancy = [];
  for (const p of placed.values()) {
    boxOccupancy.push({
      x1: p.x,
      x2: p.x + p.width - 1,
      y1: p.y,
      y2: p.y + p.height - 1
    });
  }
  function isInsideBox(x, y, excludeIds) {
    for (const [id, p] of placed.entries()) {
      if (excludeIds?.has(id))
        continue;
      if (x >= p.x && x <= p.x + p.width - 1 && y >= p.y && y <= p.y + p.height - 1) {
        return true;
      }
    }
    return false;
  }
  function findClearColumn(startX, y1, y2, excludeIds) {
    let clear = true;
    for (let y = Math.min(y1, y2);y <= Math.max(y1, y2); y++) {
      if (isInsideBox(startX, y, excludeIds)) {
        clear = false;
        break;
      }
    }
    if (clear)
      return startX;
    for (let offset = 1;offset < totalW + 10; offset++) {
      const rightX = startX + offset;
      clear = true;
      for (let y = Math.min(y1, y2);y <= Math.max(y1, y2); y++) {
        if (isInsideBox(rightX, y, excludeIds)) {
          clear = false;
          break;
        }
      }
      if (clear)
        return rightX;
      const leftX = startX - offset;
      if (leftX >= 0) {
        clear = true;
        for (let y = Math.min(y1, y2);y <= Math.max(y1, y2); y++) {
          if (isInsideBox(leftX, y, excludeIds)) {
            clear = false;
            break;
          }
        }
        if (clear)
          return leftX;
      }
    }
    return totalW + 2;
  }
  const H = useAscii ? "-" : "─";
  const V = useAscii ? "|" : "│";
  const dashH = useAscii ? "." : "╌";
  const dashV = useAscii ? ":" : "┊";
  for (const rel of diagram.relationships) {
    const fromP = placed.get(rel.from);
    const toP = placed.get(rel.to);
    if (!fromP || !toP)
      continue;
    const marker = getRelMarker(rel.type, rel.markerAt);
    const lineH = marker.dashed ? dashH : H;
    const lineV = marker.dashed ? dashV : V;
    const excludeIds = new Set([rel.from, rel.to]);
    const fromCX = fromP.x + Math.floor(fromP.width / 2);
    const fromBY = fromP.y + fromP.height - 1;
    const toCX = toP.x + Math.floor(toP.width / 2);
    const toTY = toP.y;
    if (fromBY < toTY) {
      const routeX = findClearColumn(fromCX, fromBY + 1, toTY - 1, excludeIds);
      const needsDetour = routeX !== fromCX;
      if (routeX >= totalW) {
        increaseSize(canvas, routeX + 2, totalH);
      }
      if (needsDetour) {
        const exitY = fromBY + 1;
        const entryY = toTY - 1;
        const lx1 = Math.min(fromCX, routeX);
        const rx1 = Math.max(fromCX, routeX);
        for (let x = lx1;x <= rx1; x++) {
          setC(x, exitY, lineH, "line");
        }
        if (!useAscii && exitY < (canvas[0]?.length ?? 0)) {
          if (fromCX < routeX) {
            setC(fromCX, exitY, "└", "corner");
            setC(routeX, exitY, "┐", "corner");
          } else {
            setC(fromCX, exitY, "┘", "corner");
            setC(routeX, exitY, "┌", "corner");
          }
        }
        for (let y = exitY + 1;y <= entryY; y++) {
          setC(routeX, y, lineV, "line");
        }
        if (routeX !== toCX) {
          const lx2 = Math.min(routeX, toCX);
          const rx2 = Math.max(routeX, toCX);
          for (let x = lx2;x <= rx2; x++) {
            setC(x, entryY, lineH, "line");
          }
          if (!useAscii && entryY < (canvas[0]?.length ?? 0)) {
            if (routeX < toCX) {
              setC(routeX, entryY, "└", "corner");
              setC(toCX, entryY, "┐", "corner");
            } else {
              setC(routeX, entryY, "┘", "corner");
              setC(toCX, entryY, "┌", "corner");
            }
          }
        }
        if (marker.markerAt === "to") {
          const markerChar = getMarkerShape(marker.type, useAscii, "down");
          setC(toCX, entryY, markerChar, "arrow");
        }
        if (marker.markerAt === "from") {
          const markerChar = getMarkerShape(marker.type, useAscii, "down");
          setC(fromCX, fromBY + 1, markerChar, "arrow");
        }
      } else {
        const midY = fromBY + Math.floor((toTY - fromBY) / 2);
        for (let y = fromBY + 1;y <= midY; y++) {
          setC(fromCX, y, lineV, "line");
        }
        if (fromCX !== toCX && midY < (canvas[0]?.length ?? 0)) {
          const lx = Math.min(fromCX, toCX);
          const rx = Math.max(fromCX, toCX);
          for (let x = lx;x <= rx; x++) {
            setC(x, midY, lineH, "line");
          }
          if (!useAscii) {
            setC(fromCX, midY, fromCX < toCX ? "└" : "┘", "corner");
            setC(toCX, midY, fromCX < toCX ? "┐" : "┌", "corner");
          }
        }
        for (let y = midY + 1;y < toTY; y++) {
          setC(toCX, y, lineV, "line");
        }
        if (marker.markerAt === "to") {
          setC(toCX, toTY - 1, getMarkerShape(marker.type, useAscii, "down"), "arrow");
        }
        if (marker.markerAt === "from") {
          setC(fromCX, fromBY + 1, getMarkerShape(marker.type, useAscii, "down"), "arrow");
        }
      }
    } else if (toP.y + toP.height - 1 < fromP.y) {
      const fromTY = fromP.y;
      const toBY = toP.y + toP.height - 1;
      const midY = toBY + Math.floor((fromTY - toBY) / 2);
      for (let y = fromTY - 1;y >= midY; y--) {
        setC(fromCX, y, lineV, "line");
      }
      if (fromCX !== toCX) {
        const lx = Math.min(fromCX, toCX);
        const rx = Math.max(fromCX, toCX);
        for (let x = lx;x <= rx; x++) {
          setC(x, midY, lineH, "line");
        }
        if (!useAscii && midY >= 0 && midY < totalH) {
          setC(fromCX, midY, fromCX < toCX ? "┌" : "┐", "corner");
          setC(toCX, midY, fromCX < toCX ? "┘" : "└", "corner");
        }
      }
      for (let y = midY - 1;y > toBY; y--) {
        setC(toCX, y, lineV, "line");
      }
      if (marker.markerAt === "from") {
        const markerChar = getMarkerShape(marker.type, useAscii, "up");
        const my = fromTY - 1;
        for (let i = 0;i < markerChar.length; i++) {
          setC(fromCX - Math.floor(markerChar.length / 2) + i, my, markerChar[i], "arrow");
        }
      }
      if (marker.markerAt === "to") {
        const isHierarchical = marker.type === "inheritance" || marker.type === "realization";
        const markerDir = isHierarchical ? "down" : "up";
        const markerChar = getMarkerShape(marker.type, useAscii, markerDir);
        const my = toBY + 1;
        for (let i = 0;i < markerChar.length; i++) {
          setC(toCX - Math.floor(markerChar.length / 2) + i, my, markerChar[i], "arrow");
        }
      }
    } else {
      const detourY = Math.max(fromBY, toP.y + toP.height - 1) + 2;
      increaseSize(canvas, totalW, detourY + 1);
      increaseRoleCanvasSize(rc, totalW, detourY + 1);
      for (let y = fromBY + 1;y <= detourY; y++) {
        setC(fromCX, y, lineV, "line");
      }
      const lx = Math.min(fromCX, toCX);
      const rx = Math.max(fromCX, toCX);
      for (let x = lx;x <= rx; x++) {
        setC(x, detourY, lineH, "line");
      }
      for (let y = detourY - 1;y >= toP.y + toP.height; y--) {
        setC(toCX, y, lineV, "line");
      }
      if (marker.markerAt === "from") {
        const markerChar = getMarkerShape(marker.type, useAscii, "down");
        const my = fromBY + 1;
        for (let i = 0;i < markerChar.length; i++) {
          setC(fromCX - Math.floor(markerChar.length / 2) + i, my, markerChar[i], "arrow");
        }
      }
      if (marker.markerAt === "to") {
        const markerChar = getMarkerShape(marker.type, useAscii, "up");
        const my = toP.y + toP.height;
        for (let i = 0;i < markerChar.length; i++) {
          setC(toCX - Math.floor(markerChar.length / 2) + i, my, markerChar[i], "arrow");
        }
      }
    }
    if (rel.label) {
      const lines = splitLines(rel.label);
      const maxLabelWidth = Math.max(...lines.map((l) => l.length)) + 2;
      let baseMidY;
      let idealMidX;
      if (fromBY < toTY) {
        baseMidY = Math.floor((fromBY + 1 + toTY - 1) / 2);
        idealMidX = Math.floor((fromCX + toCX) / 2);
      } else if (toP.y + toP.height - 1 < fromP.y) {
        const toBY = toP.y + toP.height - 1;
        baseMidY = Math.floor((toBY + 1 + fromP.y - 1) / 2);
        idealMidX = Math.floor((fromCX + toCX) / 2);
      } else {
        baseMidY = Math.max(fromBY, toP.y + toP.height - 1) + 2;
        idealMidX = Math.floor((fromCX + toCX) / 2);
      }
      let labelY = baseMidY;
      const halfHeight = Math.floor(lines.length / 2);
      let labelInBox = false;
      for (let i = 0;i < lines.length; i++) {
        const y = labelY - halfHeight + i;
        const idealLabelStart = idealMidX - Math.floor(maxLabelWidth / 2);
        const labelStart = Math.max(0, idealLabelStart);
        for (let x = labelStart;x < labelStart + maxLabelWidth; x++) {
          if (isInsideBox(x, y, excludeIds)) {
            labelInBox = true;
            break;
          }
        }
        if (labelInBox)
          break;
      }
      if (labelInBox) {
        const gapTop = fromBY + 1;
        const gapBottom = toTY - 1;
        for (let y = gapTop;y <= gapBottom; y++) {
          let clearRow = true;
          const idealLabelStart = idealMidX - Math.floor(maxLabelWidth / 2);
          const labelStart = Math.max(0, idealLabelStart);
          for (let x = labelStart;x < labelStart + maxLabelWidth; x++) {
            if (isInsideBox(x, y, excludeIds)) {
              clearRow = false;
              break;
            }
          }
          if (clearRow) {
            labelY = y;
            break;
          }
        }
      }
      const startY = labelY - halfHeight;
      for (let lineIdx = 0;lineIdx < lines.length; lineIdx++) {
        const paddedLine = ` ${lines[lineIdx]} `;
        const idealLabelStart = idealMidX - Math.floor(paddedLine.length / 2);
        const labelStart = Math.max(0, idealLabelStart);
        const y = startY + lineIdx;
        const labelEnd = labelStart + paddedLine.length;
        if (labelEnd > 0 && y >= 0) {
          increaseSize(canvas, Math.max(labelEnd, 1), Math.max(y + 1, 1));
          increaseRoleCanvasSize(rc, Math.max(labelEnd, 1), Math.max(y + 1, 1));
        }
        for (let i = 0;i < paddedLine.length; i++) {
          const lx = labelStart + i;
          if (lx >= 0 && y >= 0) {
            setC(lx, y, paddedLine[i], "text");
          }
        }
      }
    }
  }
  return canvasToString(canvas, { roleCanvas: rc, colorMode, theme });
}

// node_modules/beautiful-mermaid/src/er/parser.ts
function parseErDiagram(lines) {
  const diagram = {
    entities: [],
    relationships: []
  };
  const entityMap = new Map;
  let currentEntity = null;
  for (let i = 1;i < lines.length; i++) {
    const line = lines[i];
    if (currentEntity) {
      if (line === "}") {
        currentEntity = null;
        continue;
      }
      const attr = parseAttribute(line);
      if (attr) {
        currentEntity.attributes.push(attr);
      }
      continue;
    }
    const entityBlockMatch = line.match(/^(\S+)\s*\{$/);
    if (entityBlockMatch) {
      const id = entityBlockMatch[1];
      const entity = ensureEntity(entityMap, id);
      currentEntity = entity;
      continue;
    }
    const rel = parseRelationshipLine(line);
    if (rel) {
      ensureEntity(entityMap, rel.entity1);
      ensureEntity(entityMap, rel.entity2);
      diagram.relationships.push(rel);
      continue;
    }
  }
  diagram.entities = [...entityMap.values()];
  return diagram;
}
function ensureEntity(entityMap, id) {
  let entity = entityMap.get(id);
  if (!entity) {
    entity = { id, label: id, attributes: [] };
    entityMap.set(id, entity);
  }
  return entity;
}
function parseAttribute(line) {
  const match = line.match(/^(\S+)\s+(\S+)(?:\s+(.+))?$/);
  if (!match)
    return null;
  const type = match[1];
  const name = match[2];
  const rest = match[3]?.trim() ?? "";
  const keys = [];
  let comment;
  const commentMatch = rest.match(/"([^"]*)"/);
  if (commentMatch) {
    comment = normalizeBrTags(commentMatch[1]);
  }
  const restWithoutComment = rest.replace(/"[^"]*"/, "").trim();
  for (const part of restWithoutComment.split(/\s+/)) {
    const upper = part.toUpperCase();
    if (upper === "PK" || upper === "FK" || upper === "UK") {
      keys.push(upper);
    }
  }
  return { type, name, keys, comment };
}
function parseRelationshipLine(line) {
  const match = line.match(/^(\S+)\s+([|o}{]+(?:--|\.\.)[|o}{]+)\s+(\S+)\s*:\s*(.+)$/);
  if (!match)
    return null;
  const entity1 = match[1];
  const cardinalityStr = match[2];
  const entity2 = match[3];
  const rawLabel = match[4].trim().replace(/^["']|["']$/g, "");
  const label = normalizeBrTags(rawLabel);
  const lineMatch = cardinalityStr.match(/^([|o}{]+)(--|\.\.?)([|o}{]+)$/);
  if (!lineMatch)
    return null;
  const leftStr = lineMatch[1];
  const lineStyle = lineMatch[2];
  const rightStr = lineMatch[3];
  const cardinality1 = parseCardinality(leftStr);
  const cardinality2 = parseCardinality(rightStr);
  const identifying = lineStyle === "--";
  if (!cardinality1 || !cardinality2)
    return null;
  return { entity1, entity2, cardinality1, cardinality2, label, identifying };
}
function parseCardinality(str) {
  const sorted = str.split("").sort().join("");
  if (sorted === "||")
    return "one";
  if (sorted === "o|")
    return "zero-one";
  if (sorted === "|}" || sorted === "{|")
    return "many";
  if (sorted === "{o" || sorted === "o{")
    return "zero-many";
  return null;
}

// node_modules/beautiful-mermaid/src/ascii/er-diagram.ts
function classifyBoxChar2(ch) {
  if (/^[┌┐└┘├┤┬┴┼│─╭╮╰╯+\-|]$/.test(ch))
    return "border";
  return "text";
}
function formatAttribute(attr) {
  const keyStr = attr.keys.length > 0 ? attr.keys.join(",") + " " : "   ";
  return `${keyStr}${attr.type} ${attr.name}`;
}
function buildEntitySections(entity) {
  const header = splitLines(entity.label);
  const attrs = entity.attributes.map(formatAttribute);
  if (attrs.length === 0)
    return [header];
  return [header, attrs];
}
function getCrowsFootChars(card, useAscii, isRight = false) {
  if (useAscii) {
    switch (card) {
      case "one":
        return "|";
      case "zero-one":
        return "o|";
      case "many":
        return isRight ? "<" : ">";
      case "zero-many":
        return isRight ? "o<" : ">o";
    }
  } else {
    switch (card) {
      case "one":
        return "│";
      case "zero-one":
        return "○│";
      case "many":
        return isRight ? "╟" : "╢";
      case "zero-many":
        return isRight ? "○╟" : "╢○";
    }
  }
}
function findConnectedComponents(diagram) {
  const visited = new Set;
  const components = [];
  const neighbors = new Map;
  for (const ent of diagram.entities) {
    neighbors.set(ent.id, new Set);
  }
  for (const rel of diagram.relationships) {
    neighbors.get(rel.entity1)?.add(rel.entity2);
    neighbors.get(rel.entity2)?.add(rel.entity1);
  }
  function dfs(startId, component) {
    const stack = [startId];
    while (stack.length > 0) {
      const nodeId = stack.pop();
      if (visited.has(nodeId))
        continue;
      visited.add(nodeId);
      component.add(nodeId);
      for (const neighbor of neighbors.get(nodeId) ?? []) {
        if (!visited.has(neighbor)) {
          stack.push(neighbor);
        }
      }
    }
  }
  for (const ent of diagram.entities) {
    if (!visited.has(ent.id)) {
      const component = new Set;
      dfs(ent.id, component);
      if (component.size > 0) {
        components.push(component);
      }
    }
  }
  return components;
}
function renderErAscii(text, config, colorMode, theme) {
  const lines = text.split(`
`).map((l) => l.trim()).filter((l) => l.length > 0 && !l.startsWith("%%"));
  const diagram = parseErDiagram(lines);
  if (diagram.entities.length === 0)
    return "";
  const useAscii = config.useAscii;
  const hGap = 6;
  const vGap = 4;
  const componentGap = 6;
  const entitySections = new Map;
  const entityBoxW = new Map;
  const entityBoxH = new Map;
  const entityById = new Map;
  for (const ent of diagram.entities) {
    entityById.set(ent.id, ent);
    const sections = buildEntitySections(ent);
    entitySections.set(ent.id, sections);
    let maxTextW = 0;
    for (const section of sections) {
      for (const line of section)
        maxTextW = Math.max(maxTextW, line.length);
    }
    const boxW = maxTextW + 4;
    let totalLines = 0;
    for (const section of sections)
      totalLines += Math.max(section.length, 1);
    const boxH = totalLines + (sections.length - 1) + 2;
    entityBoxW.set(ent.id, boxW);
    entityBoxH.set(ent.id, boxH);
  }
  const components = findConnectedComponents(diagram);
  const placed = new Map;
  let currentY = 0;
  for (const component of components) {
    const componentEntities = diagram.entities.filter((e) => component.has(e.id));
    const maxPerRow = Math.max(2, Math.ceil(Math.sqrt(componentEntities.length)));
    let currentX = 0;
    let maxRowH = 0;
    let colCount = 0;
    const componentStartY = currentY;
    for (const ent of componentEntities) {
      const w = entityBoxW.get(ent.id);
      const h2 = entityBoxH.get(ent.id);
      if (colCount >= maxPerRow) {
        currentY += maxRowH + vGap;
        currentX = 0;
        maxRowH = 0;
        colCount = 0;
      }
      placed.set(ent.id, {
        entity: ent,
        sections: entitySections.get(ent.id),
        x: currentX,
        y: currentY,
        width: w,
        height: h2
      });
      currentX += w + hGap;
      maxRowH = Math.max(maxRowH, h2);
      colCount++;
    }
    currentY += maxRowH + componentGap;
  }
  let totalW = 0;
  let totalH = 0;
  for (const p of placed.values()) {
    totalW = Math.max(totalW, p.x + p.width);
    totalH = Math.max(totalH, p.y + p.height);
  }
  totalW += 4;
  totalH += 2;
  const canvas = mkCanvas(totalW - 1, totalH - 1);
  const rc = mkRoleCanvas(totalW - 1, totalH - 1);
  function setC(x, y, ch, role) {
    if (x >= 0 && x < canvas.length && y >= 0 && y < (canvas[0]?.length ?? 0)) {
      canvas[x][y] = ch;
      setRole(rc, x, y, role);
    }
  }
  for (const p of placed.values()) {
    const boxCanvas = drawMultiBox(p.sections, useAscii);
    for (let bx = 0;bx < boxCanvas.length; bx++) {
      for (let by = 0;by < boxCanvas[0].length; by++) {
        const ch = boxCanvas[bx][by];
        if (ch !== " ") {
          const cx = p.x + bx;
          const cy = p.y + by;
          if (cx < totalW && cy < totalH) {
            setC(cx, cy, ch, classifyBoxChar2(ch));
          }
        }
      }
    }
  }
  const H = useAscii ? "-" : "─";
  const V = useAscii ? "|" : "│";
  const dashH = useAscii ? "." : "╌";
  const dashV = useAscii ? ":" : "┊";
  for (const rel of diagram.relationships) {
    const e1 = placed.get(rel.entity1);
    const e2 = placed.get(rel.entity2);
    if (!e1 || !e2)
      continue;
    const lineH = rel.identifying ? H : dashH;
    const lineV = rel.identifying ? V : dashV;
    const e1CX = e1.x + Math.floor(e1.width / 2);
    const e1CY = e1.y + Math.floor(e1.height / 2);
    const e2CX = e2.x + Math.floor(e2.width / 2);
    const e2CY = e2.y + Math.floor(e2.height / 2);
    const sameRow = Math.abs(e1CY - e2CY) < Math.max(e1.height, e2.height);
    if (sameRow) {
      const [left, right] = e1CX < e2CX ? [e1, e2] : [e2, e1];
      const [leftCard, rightCard] = e1CX < e2CX ? [rel.cardinality1, rel.cardinality2] : [rel.cardinality2, rel.cardinality1];
      const startX = left.x + left.width;
      const endX = right.x - 1;
      const lineY = left.y + Math.floor(left.height / 2);
      for (let x = startX;x <= endX; x++) {
        setC(x, lineY, lineH, "line");
      }
      const leftChars = getCrowsFootChars(leftCard, useAscii, false);
      for (let i = 0;i < leftChars.length; i++) {
        setC(startX + i, lineY, leftChars[i], "arrow");
      }
      const rightChars = getCrowsFootChars(rightCard, useAscii, true);
      for (let i = 0;i < rightChars.length; i++) {
        setC(endX - rightChars.length + 1 + i, lineY, rightChars[i], "arrow");
      }
      if (rel.label) {
        const lines = splitLines(rel.label);
        const gapMid = Math.floor((startX + endX) / 2);
        for (let lineIdx = 0;lineIdx < lines.length; lineIdx++) {
          const line = lines[lineIdx];
          const labelStart = Math.max(startX, gapMid - Math.floor(line.length / 2));
          const labelY = lineY + 1 + lineIdx;
          increaseSize(canvas, Math.max(labelStart + line.length, 1), Math.max(labelY + 1, 1));
          increaseRoleCanvasSize(rc, Math.max(labelStart + line.length, 1), Math.max(labelY + 1, 1));
          for (let i = 0;i < line.length; i++) {
            const lx = labelStart + i;
            if (lx >= startX && lx <= endX) {
              setC(lx, labelY, line[i], "text");
            }
          }
        }
      }
    } else {
      const [upper, lower] = e1CY < e2CY ? [e1, e2] : [e2, e1];
      const [upperCard, lowerCard] = e1CY < e2CY ? [rel.cardinality1, rel.cardinality2] : [rel.cardinality2, rel.cardinality1];
      const startY = upper.y + upper.height;
      const endY = lower.y - 1;
      const lineX = upper.x + Math.floor(upper.width / 2);
      for (let y = startY;y <= endY; y++) {
        setC(lineX, y, lineV, "line");
      }
      const lowerCX = lower.x + Math.floor(lower.width / 2);
      if (lineX !== lowerCX) {
        const midY = Math.floor((startY + endY) / 2);
        const lx = Math.min(lineX, lowerCX);
        const rx = Math.max(lineX, lowerCX);
        for (let x = lx;x <= rx; x++) {
          setC(x, midY, lineH, "line");
        }
        for (let y = midY + 1;y <= endY; y++) {
          setC(lowerCX, y, lineV, "line");
        }
      }
      const upperChars = getCrowsFootChars(upperCard, useAscii, false);
      for (let i = 0;i < upperChars.length; i++) {
        setC(lineX - Math.floor(upperChars.length / 2) + i, startY, upperChars[i], "arrow");
      }
      const targetX = lineX !== lowerCX ? lowerCX : lineX;
      const lowerChars = getCrowsFootChars(lowerCard, useAscii, true);
      for (let i = 0;i < lowerChars.length; i++) {
        setC(targetX - Math.floor(lowerChars.length / 2) + i, endY, lowerChars[i], "arrow");
      }
      if (rel.label) {
        const lines = splitLines(rel.label);
        const midY = Math.floor((startY + endY) / 2);
        const startLabelY = midY - Math.floor((lines.length - 1) / 2);
        for (let lineIdx = 0;lineIdx < lines.length; lineIdx++) {
          const line = lines[lineIdx];
          const labelX = lineX + 2;
          const y = startLabelY + lineIdx;
          if (y >= 0) {
            for (let i = 0;i < line.length; i++) {
              const lx = labelX + i;
              if (lx >= 0) {
                increaseSize(canvas, lx + 1, y + 1);
                increaseRoleCanvasSize(rc, lx + 1, y + 1);
                setC(lx, y, line[i], "text");
              }
            }
          }
        }
      }
    }
  }
  return canvasToString(canvas, { roleCanvas: rc, colorMode, theme });
}

// node_modules/beautiful-mermaid/src/xychart/parser.ts
function parseXYChart(lines) {
  const xAxis = {};
  const yAxis = {};
  const series = [];
  let title;
  let horizontal = false;
  for (const line of lines) {
    if (/^xychart(-beta)?\b/i.test(line)) {
      if (/\bhorizontal\b/i.test(line))
        horizontal = true;
      continue;
    }
    const titleMatch = line.match(/^title\s+"([^"]+)"/);
    if (titleMatch) {
      title = titleMatch[1];
      continue;
    }
    const xCatMatch = line.match(/^x-axis\s+(?:"([^"]*)"\s*)?\[([^\]]+)\]/);
    if (xCatMatch) {
      if (xCatMatch[1])
        xAxis.title = xCatMatch[1];
      xAxis.categories = xCatMatch[2].split(",").map((s) => s.trim());
      continue;
    }
    const xRangeMatch = line.match(/^x-axis\s+(?:"([^"]*)"\s+)?(-?\d+(?:\.\d+)?)\s*-->\s*(-?\d+(?:\.\d+)?)/);
    if (xRangeMatch) {
      if (xRangeMatch[1])
        xAxis.title = xRangeMatch[1];
      xAxis.range = { min: parseFloat(xRangeMatch[2]), max: parseFloat(xRangeMatch[3]) };
      continue;
    }
    const yRangeMatch = line.match(/^y-axis\s+(?:"([^"]*)"\s+)?(-?\d+(?:\.\d+)?)\s*-->\s*(-?\d+(?:\.\d+)?)/);
    if (yRangeMatch) {
      if (yRangeMatch[1])
        yAxis.title = yRangeMatch[1];
      yAxis.range = { min: parseFloat(yRangeMatch[2]), max: parseFloat(yRangeMatch[3]) };
      continue;
    }
    const yTitleOnly = line.match(/^y-axis\s+"([^"]+)"\s*$/);
    if (yTitleOnly) {
      yAxis.title = yTitleOnly[1];
      continue;
    }
    const barMatch = line.match(/^bar\s+\[([^\]]+)\]/);
    if (barMatch) {
      series.push({ type: "bar", data: parseNumericArray(barMatch[1]) });
      continue;
    }
    const lineMatch = line.match(/^line\s+\[([^\]]+)\]/);
    if (lineMatch) {
      series.push({ type: "line", data: parseNumericArray(lineMatch[1]) });
      continue;
    }
  }
  if (!yAxis.range && series.length > 0) {
    const allValues = series.flatMap((s) => s.data);
    let min = Math.min(...allValues);
    let max = Math.max(...allValues);
    const span = max - min || 1;
    min = min - span * 0.1;
    max = max + span * 0.1;
    if (min > 0 && min < span * 0.5)
      min = 0;
    yAxis.range = { min, max };
  }
  if (!yAxis.range) {
    yAxis.range = { min: 0, max: 100 };
  }
  return { title, horizontal, xAxis, yAxis, series };
}
function parseNumericArray(str) {
  return str.split(",").map((s) => parseFloat(s.trim()));
}

// node_modules/beautiful-mermaid/src/xychart/colors.ts
var CHART_ACCENT_FALLBACK = "#3b82f6";
function hexToHsl(hex) {
  const h2 = hex.replace("#", "");
  const ri = parseInt(h2.substring(0, 2), 16) / 255;
  const gi = parseInt(h2.substring(2, 4), 16) / 255;
  const bi = parseInt(h2.substring(4, 6), 16) / 255;
  const max = Math.max(ri, gi, bi);
  const min = Math.min(ri, gi, bi);
  const l = (max + min) / 2;
  if (max === min)
    return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let hue;
  if (max === ri)
    hue = ((gi - bi) / d + (gi < bi ? 6 : 0)) / 6;
  else if (max === gi)
    hue = ((bi - ri) / d + 2) / 6;
  else
    hue = ((ri - gi) / d + 4) / 6;
  return [hue * 360, s * 100, l * 100];
}
function hslToHex(h2, s, l) {
  const si = s / 100;
  const li = l / 100;
  const c = (1 - Math.abs(2 * li - 1)) * si;
  const x = c * (1 - Math.abs(h2 / 60 % 2 - 1));
  const m = li - c / 2;
  let r, g, b;
  if (h2 < 60) {
    r = c;
    g = x;
    b = 0;
  } else if (h2 < 120) {
    r = x;
    g = c;
    b = 0;
  } else if (h2 < 180) {
    r = 0;
    g = c;
    b = x;
  } else if (h2 < 240) {
    r = 0;
    g = x;
    b = c;
  } else if (h2 < 300) {
    r = x;
    g = 0;
    b = c;
  } else {
    r = c;
    g = 0;
    b = x;
  }
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
function isValidHex(color) {
  return /^#[0-9a-fA-F]{6}$/.test(color);
}
function isDarkBackground(bgHex) {
  return hexToHsl(bgHex)[2] < 50;
}
function getSeriesColor(index, accentColor, bgColor) {
  if (index === 0)
    return accentColor;
  const safeAccent = isValidHex(accentColor) ? accentColor : CHART_ACCENT_FALLBACK;
  const safeBg = bgColor && isValidHex(bgColor) ? bgColor : undefined;
  const [h2, s] = hexToHsl(safeAccent);
  const chartS = Math.max(55, Math.min(85, s));
  const tier = Math.ceil(index / 2);
  const oddIndex = index % 2 === 1;
  const dark = safeBg && isDarkBackground(safeBg) ? !oddIndex : oddIndex;
  const l = dark ? Math.max(25, 48 - tier * 13) : Math.min(78, 55 + tier * 11);
  const hShift = (dark ? -8 : 12) * tier;
  const newH = ((h2 + hShift) % 360 + 360) % 360;
  return hslToHex(newH, chartS, l);
}

// node_modules/beautiful-mermaid/src/ascii/xychart.ts
var PLOT_WIDTH = 60;
var PLOT_HEIGHT = 20;
var UNI = {
  hLine: "─",
  vLine: "│",
  origin: "┼",
  yTick: "┤",
  xTick: "┬",
  bar: "█",
  grid: "·",
  cornerTL: "╭",
  cornerTR: "╮",
  cornerBL: "╰",
  cornerBR: "╯"
};
var ASC = {
  hLine: "-",
  vLine: "|",
  origin: "+",
  yTick: "+",
  xTick: "+",
  bar: "#",
  grid: ".",
  cornerTL: "+",
  cornerTR: "+",
  cornerBL: "+",
  cornerBR: "+"
};
function getSeriesColors(total, theme) {
  const accent = theme.accent ?? CHART_ACCENT_FALLBACK;
  if (total <= 1)
    return [accent];
  return Array.from({ length: total }, (_, i) => getSeriesColor(i, accent, theme.bg));
}
function roleToHex(role, theme) {
  switch (role) {
    case "text":
      return theme.fg;
    case "border":
      return theme.border;
    case "line":
      return theme.line;
    case "arrow":
      return theme.arrow;
    case "corner":
      return theme.corner ?? theme.line;
    case "junction":
      return theme.junction ?? theme.border;
    default:
      return theme.fg;
  }
}
function renderXYChartAscii(text, config, colorMode, theme) {
  const lines = text.split(`
`).map((l) => l.trim()).filter((l) => l.length > 0 && !l.startsWith("%%"));
  const chart = parseXYChart(lines);
  const ch = config.useAscii ? ASC : UNI;
  if (chart.horizontal) {
    return renderHorizontal(chart, ch, colorMode, theme);
  }
  return renderVertical(chart, ch, colorMode, theme);
}
function renderVertical(chart, ch, colorMode, theme) {
  const dataCount = getDataCount(chart);
  if (dataCount === 0)
    return "";
  const yRange = chart.yAxis.range;
  const yTicks = niceTickValues(yRange.min, yRange.max);
  const yLabels = yTicks.map((v) => formatTickValue(v));
  const yGutter = Math.max(...yLabels.map((l) => l.length)) + 1;
  const plotW = Math.max(PLOT_WIDTH, dataCount * 6);
  const plotH = PLOT_HEIGHT;
  const bandW = Math.floor(plotW / dataCount);
  const catLabels = getCategoryLabels(chart, dataCount);
  const hasTitle = !!chart.title;
  const hasXTitle = !!chart.xAxis.title;
  const hasLegend = chart.series.length > 1;
  const titleRow = hasTitle ? 0 : -1;
  const plotTop = (hasTitle ? 2 : 0) + (hasLegend ? 1 : 0);
  const plotLeft = yGutter + 1;
  const totalW = plotLeft + bandW * dataCount + 2;
  const xAxisRow = plotTop + plotH;
  const xLabelRow = xAxisRow + 1;
  const xTitleRow = hasXTitle ? xLabelRow + 1 : -1;
  const totalH = xLabelRow + 1 + (hasXTitle ? 1 : 0) + (hasLegend && !hasTitle ? 0 : 0);
  const canvas = createCanvas(totalW, totalH);
  const roles = createRoleCanvas(totalW, totalH);
  const hexColors = createHexCanvas(totalW, totalH);
  const seriesColors = getSeriesColors(chart.series.length, theme);
  const valueToRow = (v) => {
    const t = (v - yRange.min) / (yRange.max - yRange.min || 1);
    return Math.round(t * (plotH - 1));
  };
  const bandCenter = (i) => plotLeft + Math.floor(bandW * (i + 0.5));
  if (hasTitle && titleRow >= 0) {
    writeText(canvas, roles, titleRow, Math.floor(totalW / 2 - chart.title.length / 2), chart.title, "text");
  }
  if (hasLegend) {
    const legendRow = hasTitle ? 1 : 0;
    drawLegend(canvas, roles, hexColors, chart, legendRow, totalW, ch, seriesColors);
  }
  for (let row = 0;row < plotH; row++) {
    const displayRow = plotTop + (plotH - 1 - row);
    set(canvas, roles, displayRow, plotLeft - 1, ch.vLine, "border");
  }
  set(canvas, roles, xAxisRow, plotLeft - 1, ch.origin, "border");
  for (const tick of yTicks) {
    const row = valueToRow(tick);
    if (row < 0 || row >= plotH)
      continue;
    const displayRow = plotTop + (plotH - 1 - row);
    const label = formatTickValue(tick);
    set(canvas, roles, displayRow, plotLeft - 1, row === 0 ? ch.origin : ch.yTick, "border");
    const labelStart = yGutter - label.length;
    writeText(canvas, roles, displayRow, Math.max(0, labelStart), label, "text");
  }
  for (let c = plotLeft;c < plotLeft + bandW * dataCount; c++) {
    set(canvas, roles, xAxisRow, c, ch.hLine, "border");
  }
  for (let i = 0;i < dataCount; i++) {
    const cx = bandCenter(i);
    set(canvas, roles, xAxisRow, cx, ch.xTick, "border");
    const label = catLabels[i];
    const labelStart = cx - Math.floor(label.length / 2);
    writeText(canvas, roles, xLabelRow, Math.max(0, labelStart), label, "text");
  }
  if (hasXTitle && xTitleRow >= 0) {
    const title = chart.xAxis.title;
    writeText(canvas, roles, xTitleRow, Math.floor(totalW / 2 - title.length / 2), title, "text");
  }
  for (const tick of yTicks) {
    const row = valueToRow(tick);
    if (row < 0 || row >= plotH)
      continue;
    const displayRow = plotTop + (plotH - 1 - row);
    for (let c = plotLeft;c < plotLeft + bandW * dataCount; c++) {
      if (get(canvas, displayRow, c) === " ") {
        set(canvas, roles, displayRow, c, ch.grid, "line");
      }
    }
  }
  const barEntries = [];
  for (let si = 0;si < chart.series.length; si++) {
    if (chart.series[si].type === "bar")
      barEntries.push({ data: chart.series[si].data, globalIdx: si });
  }
  if (barEntries.length > 0) {
    const barCount = barEntries.length;
    const usable = Math.max(1, bandW - 2);
    const singleBarW = Math.max(1, Math.min(Math.floor(usable / barCount), 8));
    const groupW = singleBarW * barCount + (barCount - 1);
    const baseRow = valueToRow(Math.max(0, yRange.min));
    for (let bIdx = 0;bIdx < barEntries.length; bIdx++) {
      const entry = barEntries[bIdx];
      const hexColor = seriesColors[entry.globalIdx];
      for (let i = 0;i < entry.data.length; i++) {
        const cx = bandCenter(i);
        const groupLeft = cx - Math.floor(groupW / 2);
        const bx = groupLeft + bIdx * (singleBarW + 1);
        const valRow = valueToRow(entry.data[i]);
        const fromRow = Math.min(baseRow, valRow);
        const toRow = Math.max(baseRow, valRow);
        for (let row = fromRow;row <= toRow; row++) {
          const displayRow = plotTop + (plotH - 1 - row);
          for (let c = bx;c < bx + singleBarW; c++) {
            set(canvas, roles, displayRow, c, ch.bar, "arrow", hexColors, hexColor);
          }
        }
      }
    }
  }
  const lineEntries = [];
  for (let si = 0;si < chart.series.length; si++) {
    if (chart.series[si].type === "line")
      lineEntries.push({ data: chart.series[si].data, globalIdx: si });
  }
  for (const entry of lineEntries) {
    if (entry.data.length === 0)
      continue;
    const hexColor = seriesColors[entry.globalIdx];
    drawStaircaseLine(canvas, roles, entry.data, bandCenter, valueToRow, plotTop, plotH, plotLeft, bandW * dataCount, ch, hexColors, hexColor);
  }
  return canvasToString2(canvas, roles, hexColors, colorMode, theme);
}
function renderHorizontal(chart, ch, colorMode, theme) {
  const dataCount = getDataCount(chart);
  if (dataCount === 0)
    return "";
  const yRange = chart.yAxis.range;
  const valueTicks = niceTickValues(yRange.min, yRange.max);
  const catLabels = getCategoryLabels(chart, dataCount);
  const catGutter = Math.max(...catLabels.map((l) => l.length)) + 1;
  const plotW = Math.max(PLOT_WIDTH, 40);
  const bandH = Math.max(2, Math.floor(PLOT_HEIGHT / dataCount));
  const plotH = bandH * dataCount;
  const hasTitle = !!chart.title;
  const hasYTitle = !!chart.yAxis.title;
  const hasLegend = chart.series.length > 1;
  const plotTop = (hasTitle ? 2 : 0) + (hasLegend ? 1 : 0);
  const plotLeft = catGutter + 1;
  const totalW = plotLeft + plotW + 2;
  const totalH = plotTop + plotH + 2 + (hasYTitle ? 1 : 0);
  const xAxisRow = plotTop + plotH;
  const canvas = createCanvas(totalW, totalH);
  const roles = createRoleCanvas(totalW, totalH);
  const hexColors = createHexCanvas(totalW, totalH);
  const seriesColors = getSeriesColors(chart.series.length, theme);
  const valueToCol = (v) => {
    const t = (v - yRange.min) / (yRange.max - yRange.min || 1);
    return plotLeft + Math.round(t * (plotW - 1));
  };
  const bandMid = (i) => plotTop + Math.floor(bandH * (i + 0.5));
  if (hasTitle) {
    writeText(canvas, roles, 0, Math.floor(totalW / 2 - chart.title.length / 2), chart.title, "text");
  }
  if (hasLegend) {
    const legendRow = hasTitle ? 1 : 0;
    drawLegend(canvas, roles, hexColors, chart, legendRow, totalW, ch, seriesColors);
  }
  for (let r = plotTop;r < plotTop + plotH; r++) {
    set(canvas, roles, r, plotLeft - 1, ch.vLine, "border");
  }
  set(canvas, roles, xAxisRow, plotLeft - 1, ch.origin, "border");
  for (let i = 0;i < dataCount; i++) {
    const my = bandMid(i);
    const label = catLabels[i];
    const labelStart = catGutter - label.length;
    writeText(canvas, roles, my, Math.max(0, labelStart), label, "text");
  }
  for (let c = plotLeft;c < plotLeft + plotW; c++) {
    set(canvas, roles, xAxisRow, c, ch.hLine, "border");
  }
  for (const tick of valueTicks) {
    const cx = valueToCol(tick);
    if (cx < plotLeft || cx >= plotLeft + plotW)
      continue;
    set(canvas, roles, xAxisRow, cx, ch.xTick, "border");
    const label = formatTickValue(tick);
    writeText(canvas, roles, xAxisRow + 1, cx - Math.floor(label.length / 2), label, "text");
  }
  if (hasYTitle) {
    const title = chart.yAxis.title;
    writeText(canvas, roles, totalH - 1, Math.floor(totalW / 2 - title.length / 2), title, "text");
  }
  for (const tick of valueTicks) {
    const cx = valueToCol(tick);
    if (cx < plotLeft || cx >= plotLeft + plotW)
      continue;
    for (let r = plotTop;r < plotTop + plotH; r++) {
      if (get(canvas, r, cx) === " ") {
        set(canvas, roles, r, cx, ch.grid, "line");
      }
    }
  }
  const barEntries = [];
  for (let si = 0;si < chart.series.length; si++) {
    if (chart.series[si].type === "bar")
      barEntries.push({ data: chart.series[si].data, globalIdx: si });
  }
  if (barEntries.length > 0) {
    const barCount = barEntries.length;
    const singleBarH = 1;
    const groupH = singleBarH * barCount + (barCount - 1);
    const baseCol = valueToCol(Math.max(0, yRange.min));
    for (let bIdx = 0;bIdx < barEntries.length; bIdx++) {
      const entry = barEntries[bIdx];
      const hexColor = seriesColors[entry.globalIdx];
      for (let i = 0;i < entry.data.length; i++) {
        const my = bandMid(i);
        const groupTop = my - Math.floor(groupH / 2);
        const by = groupTop + bIdx * (singleBarH + 1);
        const valCol = valueToCol(entry.data[i]);
        const fromCol = Math.min(baseCol, valCol);
        const toCol = Math.max(baseCol, valCol);
        for (let r = by;r < by + singleBarH; r++) {
          for (let c = fromCol;c <= toCol; c++) {
            set(canvas, roles, r, c, ch.bar, "arrow", hexColors, hexColor);
          }
        }
      }
    }
  }
  const lineEntries = [];
  for (let si = 0;si < chart.series.length; si++) {
    if (chart.series[si].type === "line")
      lineEntries.push({ data: chart.series[si].data, globalIdx: si });
  }
  for (const entry of lineEntries) {
    if (entry.data.length === 0)
      continue;
    const hexColor = seriesColors[entry.globalIdx];
    drawHorizontalStaircaseLine(canvas, roles, entry.data, bandMid, valueToCol, plotTop, plotH, plotLeft, plotW, ch, hexColors, hexColor);
  }
  return canvasToString2(canvas, roles, hexColors, colorMode, theme);
}
function drawStaircaseLine(canvas, roles, data, bandCenter, valueToRow, plotTop, plotH, plotLeft, plotTotalW, ch, hexCanvas, hexColor) {
  if (data.length === 0)
    return;
  const points = data.map((v, i) => ({
    col: bandCenter(i),
    row: valueToRow(v)
  }));
  const drawAt = (col, row, char) => {
    const displayRow = plotTop + (plotH - 1 - row);
    if (displayRow >= 0 && col >= plotLeft && col < plotLeft + plotTotalW) {
      set(canvas, roles, displayRow, col, char, "arrow", hexCanvas, hexColor);
    }
  };
  if (points.length === 1) {
    drawAt(points[0].col, points[0].row, ch.hLine);
    return;
  }
  for (let i = 0;i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    if (p1.row === p2.row) {
      for (let c = p1.col;c <= p2.col; c++) {
        drawAt(c, p1.row, ch.hLine);
      }
      continue;
    }
    const midCol = Math.round((p1.col + p2.col) / 2);
    const goingUp = p2.row > p1.row;
    for (let c = p1.col;c < midCol; c++) {
      drawAt(c, p1.row, ch.hLine);
    }
    if (goingUp) {
      drawAt(midCol, p1.row, ch.cornerBR);
    } else {
      drawAt(midCol, p1.row, ch.cornerTR);
    }
    const minRow = Math.min(p1.row, p2.row);
    const maxRow = Math.max(p1.row, p2.row);
    for (let row = minRow + 1;row < maxRow; row++) {
      drawAt(midCol, row, ch.vLine);
    }
    if (goingUp) {
      drawAt(midCol, p2.row, ch.cornerTL);
    } else {
      drawAt(midCol, p2.row, ch.cornerBL);
    }
    for (let c = midCol + 1;c <= p2.col; c++) {
      drawAt(c, p2.row, ch.hLine);
    }
    if (i === 0) {
      const leadStart = Math.max(plotLeft, p1.col - Math.floor((p2.col - p1.col) / 4));
      for (let c = leadStart;c < p1.col; c++) {
        drawAt(c, p1.row, ch.hLine);
      }
    }
    if (i === points.length - 2) {
      const trailEnd = Math.min(plotLeft + plotTotalW - 1, p2.col + Math.floor((p2.col - p1.col) / 4));
      for (let c = p2.col + 1;c <= trailEnd; c++) {
        drawAt(c, p2.row, ch.hLine);
      }
    }
  }
}
function drawHorizontalStaircaseLine(canvas, roles, data, bandMid, valueToCol, plotTop, plotH, plotLeft, plotW, ch, hexCanvas, hexColor) {
  if (data.length === 0)
    return;
  const points = data.map((v, i) => ({
    row: bandMid(i),
    col: valueToCol(v)
  }));
  const drawAt = (row, col, char) => {
    if (row >= plotTop && row < plotTop + plotH && col >= plotLeft && col < plotLeft + plotW) {
      set(canvas, roles, row, col, char, "arrow", hexCanvas, hexColor);
    }
  };
  if (points.length === 1) {
    drawAt(points[0].row, points[0].col, ch.vLine);
    return;
  }
  for (let i = 0;i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    if (p1.col === p2.col) {
      for (let r = p1.row;r <= p2.row; r++) {
        drawAt(r, p1.col, ch.vLine);
      }
      continue;
    }
    const midRow = Math.round((p1.row + p2.row) / 2);
    const goingRight = p2.col > p1.col;
    for (let r = p1.row;r < midRow; r++) {
      drawAt(r, p1.col, ch.vLine);
    }
    if (goingRight) {
      drawAt(midRow, p1.col, ch.cornerBL);
    } else {
      drawAt(midRow, p1.col, ch.cornerBR);
    }
    const minCol = Math.min(p1.col, p2.col);
    const maxCol = Math.max(p1.col, p2.col);
    for (let c = minCol + 1;c < maxCol; c++) {
      drawAt(midRow, c, ch.hLine);
    }
    if (goingRight) {
      drawAt(midRow, p2.col, ch.cornerTR);
    } else {
      drawAt(midRow, p2.col, ch.cornerTL);
    }
    for (let r = midRow + 1;r <= p2.row; r++) {
      drawAt(r, p2.col, ch.vLine);
    }
  }
}
function drawLegend(canvas, roles, hexCanvas, chart, row, totalW, ch, seriesColors) {
  const items = [];
  let barIdx = 0, lineIdx = 0;
  for (let si = 0;si < chart.series.length; si++) {
    const s = chart.series[si];
    if (s.type === "bar") {
      items.push({ symbol: ch.bar, label: `Bar ${barIdx + 1}`, globalIdx: si });
      barIdx++;
    } else {
      items.push({ symbol: ch.hLine, label: `Line ${lineIdx + 1}`, globalIdx: si });
      lineIdx++;
    }
  }
  let totalLen = 0;
  for (let i = 0;i < items.length; i++) {
    if (i > 0)
      totalLen += 2;
    totalLen += 1 + 1 + items[i].label.length;
  }
  const startCol = Math.max(0, Math.floor(totalW / 2 - totalLen / 2));
  let col = startCol;
  for (let i = 0;i < items.length; i++) {
    if (i > 0)
      col += 2;
    const item = items[i];
    set(canvas, roles, row, col, item.symbol, "arrow", hexCanvas, seriesColors[item.globalIdx]);
    col += 1;
    col += 1;
    writeText(canvas, roles, row, col, item.label, "text");
    col += item.label.length;
  }
}
function createCanvas(width, height) {
  return Array.from({ length: width }, () => Array.from({ length: height }, () => " "));
}
function createRoleCanvas(width, height) {
  return Array.from({ length: width }, () => Array.from({ length: height }).fill(null));
}
function createHexCanvas(width, height) {
  return Array.from({ length: width }, () => Array.from({ length: height }).fill(null));
}
function set(canvas, roles, row, col, char, role, hexCanvas, hex) {
  if (col >= 0 && col < canvas.length && row >= 0 && row < canvas[0].length) {
    canvas[col][row] = char;
    roles[col][row] = role;
    if (hexCanvas && hex)
      hexCanvas[col][row] = hex;
  }
}
function get(canvas, row, col) {
  if (col >= 0 && col < canvas.length && row >= 0 && row < canvas[0].length) {
    return canvas[col][row];
  }
  return " ";
}
function writeText(canvas, roles, row, startCol, text, role) {
  for (let i = 0;i < text.length; i++) {
    set(canvas, roles, row, startCol + i, text[i], role);
  }
}
function canvasToString2(canvas, roles, hexCanvas, colorMode, theme) {
  if (canvas.length === 0)
    return "";
  const height = canvas[0].length;
  const width = canvas.length;
  const lines = [];
  for (let row = 0;row < height; row++) {
    const chars = [];
    const rowRoles = [];
    const rowHex = [];
    for (let col = 0;col < width; col++) {
      chars.push(canvas[col][row]);
      rowRoles.push(roles[col][row]);
      rowHex.push(hexCanvas[col][row]);
    }
    let end = chars.length - 1;
    while (end >= 0 && chars[end] === " ")
      end--;
    if (end < 0) {
      lines.push("");
    } else {
      lines.push(colorizeRow(chars.slice(0, end + 1), rowRoles.slice(0, end + 1), rowHex.slice(0, end + 1), theme, colorMode));
    }
  }
  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines.join(`
`);
}
function colorizeRow(chars, roles, hexOverrides, theme, mode) {
  if (mode === "none")
    return chars.join("");
  let result = "";
  let currentColor = null;
  let buffer = "";
  for (let i = 0;i < chars.length; i++) {
    const char = chars[i];
    if (char === " ") {
      if (buffer.length > 0) {
        result += currentColor ? colorizeText(buffer, currentColor, mode) : buffer;
        buffer = "";
        currentColor = null;
      }
      result += " ";
      continue;
    }
    const hexOvr = hexOverrides[i] ?? null;
    const roleVal = roles[i] ?? null;
    const color = hexOvr ?? (roleVal ? roleToHex(roleVal, theme) : null);
    if (color === currentColor) {
      buffer += char;
    } else {
      if (buffer.length > 0) {
        result += currentColor ? colorizeText(buffer, currentColor, mode) : buffer;
      }
      buffer = char;
      currentColor = color;
    }
  }
  if (buffer.length > 0) {
    result += currentColor ? colorizeText(buffer, currentColor, mode) : buffer;
  }
  return result;
}
function getDataCount(chart) {
  if (chart.xAxis.categories)
    return chart.xAxis.categories.length;
  for (const s of chart.series) {
    if (s.data.length > 0)
      return s.data.length;
  }
  return 0;
}
function getCategoryLabels(chart, count) {
  if (chart.xAxis.categories)
    return chart.xAxis.categories;
  if (chart.xAxis.range) {
    const { min, max } = chart.xAxis.range;
    const step = count > 1 ? (max - min) / (count - 1) : 0;
    return Array.from({ length: count }, (_, i) => formatTickValue(min + step * i));
  }
  return Array.from({ length: count }, (_, i) => String(i + 1));
}
function niceTickValues(min, max) {
  const range = max - min;
  if (range <= 0)
    return [min];
  const rawInterval = range / 6;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawInterval)));
  const residual = rawInterval / magnitude;
  let niceInterval;
  if (residual <= 1.5)
    niceInterval = magnitude;
  else if (residual <= 3)
    niceInterval = 2 * magnitude;
  else if (residual <= 7)
    niceInterval = 5 * magnitude;
  else
    niceInterval = 10 * magnitude;
  const start = Math.ceil(min / niceInterval) * niceInterval;
  const ticks = [];
  for (let v = start;v <= max + niceInterval * 0.001; v += niceInterval) {
    ticks.push(Math.round(v * 10000000000) / 10000000000);
  }
  return ticks;
}
function formatTickValue(v) {
  if (Number.isInteger(v))
    return String(v);
  return v.toFixed(Math.abs(v) < 10 ? 1 : 0);
}

// node_modules/beautiful-mermaid/src/ascii/index.ts
function detectDiagramType(text) {
  const firstLine = text.trim().split(`
`)[0]?.trim().toLowerCase() ?? "";
  if (/^xychart(-beta)?\b/.test(firstLine))
    return "xychart";
  if (/^sequencediagram\s*$/.test(firstLine))
    return "sequence";
  if (/^classdiagram\s*$/.test(firstLine))
    return "class";
  if (/^erdiagram\s*$/.test(firstLine))
    return "er";
  return "flowchart";
}
function renderMermaidASCII(text, options = {}) {
  const config = {
    useAscii: options.useAscii ?? false,
    paddingX: options.paddingX ?? 5,
    paddingY: options.paddingY ?? 5,
    boxBorderPadding: options.boxBorderPadding ?? 1,
    graphDirection: "TD"
  };
  const colorMode = options.colorMode === "auto" || options.colorMode === undefined ? detectColorMode() : options.colorMode;
  const theme = { ...DEFAULT_ASCII_THEME, ...options.theme };
  const diagramType = detectDiagramType(text);
  switch (diagramType) {
    case "xychart":
      return renderXYChartAscii(text, config, colorMode, theme);
    case "sequence":
      return renderSequenceAscii(text, config, colorMode, theme);
    case "class":
      return renderClassAscii(text, config, colorMode, theme);
    case "er":
      return renderErAscii(text, config, colorMode, theme);
    case "flowchart":
    default: {
      const parsed = parseMermaid(text);
      if (parsed.direction === "LR" || parsed.direction === "RL") {
        config.graphDirection = "LR";
      } else {
        config.graphDirection = "TD";
      }
      const graph = convertToAsciiGraph(parsed, config);
      createMapping(graph);
      drawGraph(graph);
      if (parsed.direction === "BT") {
        flipCanvasVertically(graph.canvas);
        flipRoleCanvasVertically(graph.roleCanvas);
      }
      return canvasToString(graph.canvas, {
        roleCanvas: graph.roleCanvas,
        colorMode,
        theme
      });
    }
  }
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/drawings.ts
var kinds = { files: "Files", api: "API", diff: "Diff", table: "Data", diagram: "Diagram", example: "Example", page: "Page" };
var changeWords = { add: "added", edit: "edited", remove: "removed" };
var diagramKinds = { graph: "flowchart", flowchart: "flowchart", sequenceDiagram: "sequence", stateDiagram: "state", "stateDiagram-v2": "state", classDiagram: "class", erDiagram: "entities", "xychart-beta": "chart" };
function kindOf(drawing) {
  return kinds[drawing.kind];
}
function diagramKindOf(diagram) {
  return diagramKinds[diagram.mermaid.trim().split(/\s/)[0] ?? ""] ?? "diagram";
}
function lineRange(diff) {
  const end = diff.startLine + Math.max(diff.old.split(`
`).length, diff.new.split(`
`).length) - 1;
  return end === diff.startLine ? `line ${end}` : `lines ${diff.startLine}–${end}`;
}
function drawingLabel(drawing) {
  if (drawing.kind === "files")
    return `Files: ${drawing.files.map((file) => file.path).join(", ")}`;
  if (drawing.kind === "api")
    return `API: ${drawing.path}`;
  if (drawing.kind === "diff")
    return `Diff: ${drawing.path}:${drawing.startLine}`;
  if (drawing.kind === "table")
    return `Data: ${drawing.table}`;
  if (drawing.kind === "diagram")
    return "Diagram";
  if (drawing.kind === "page")
    return `Page: ${drawing.title}`;
  return `Example: ${drawing.language}`;
}
function statsOf(diffs) {
  const lines = diffs.flatMap((diff) => diff.split(`
`));
  return { added: lines.filter((line) => line.startsWith("+")).length, removed: lines.filter((line) => line.startsWith("-")).length };
}
function changeCounts(changes) {
  return ["add", "edit", "remove"].flatMap((change) => {
    const count = changes.filter((each) => each === change).length;
    return count === 0 ? [] : [{ change, count }];
  });
}
function diffOf(drawing) {
  if (drawing.kind === "diff")
    return hunkOf(drawing);
  return tableHunk(drawing);
}
function firstLine2(text) {
  return (text.split(`
`)[0] ?? "").trimEnd();
}
function declared(header) {
  return firstLine2(header).replace(/^export\s+(default\s+)?/, "").replace(/\s*\{\s*…\s*\}$/, "").replace(/\s*(=|\{)$/, "");
}
function hunkOf(diff) {
  const oldLines = diff.old.split(`
`);
  const newLines = diff.new === "" ? [] : diff.new.split(`
`);
  const start = diff.startLine - diff.before.length;
  return [
    `@@ -${start},${diff.before.length + oldLines.length + diff.after.length} +${start},${diff.before.length + newLines.length + diff.after.length} @@`,
    ...diff.before.map((line) => ` ${line}`),
    ...oldLines.map((line) => `-${line}`),
    ...newLines.map((line) => `+${line}`),
    ...diff.after.map((line) => ` ${line}`)
  ].join(`
`);
}
var marks = { add: "+", remove: "-", edit: " " };
function folded(branch) {
  const [only] = branch.children;
  if (branch.children.length === 1 && only !== undefined && only.path === undefined)
    return folded({ ...only, name: `${branch.name}${only.name}` });
  return { ...branch, children: branch.children.map(folded) };
}
function filesBranches(drawing) {
  const root = { name: "", mark: " ", note: "", children: [] };
  for (const file of drawing.files) {
    const parts = file.path.split("/");
    let at = root;
    for (const folder of parts.slice(0, -1)) {
      const known = at.children.find((child) => child.name === `${folder}/` && child.path === undefined);
      const next = known ?? { name: `${folder}/`, mark: " ", note: "", children: [] };
      if (known === undefined)
        at.children.push(next);
      at = next;
    }
    at.children.push({ name: `${parts.at(-1) ?? file.path}${file.change === "edit" ? "*" : ""}`, mark: marks[file.change], note: file.note, children: [], path: file.path, ...file.diff === undefined ? {} : { diff: file.diff } });
  }
  return root.children.map(folded);
}
function signatureOf(header) {
  return declared(header).replace(/^(async\s+)?function\s+/, "");
}
function apiBranches(drawing) {
  const changes = new Map(drawing.changes.map((change) => [change.name, change]));
  const listed = new Set(drawing.declarations.map((declaration) => declaration.name));
  const end = Math.max(0, ...drawing.declarations.map((declaration) => declaration.line));
  const rows = [
    ...drawing.declarations.map(({ name, header, line }) => ({ line, name, header, change: changes.get(name) })),
    ...drawing.changes.filter((change) => !listed.has(change.name)).map((change, index) => ({ line: change.change === "add" ? end + 1 + index : change.was?.line ?? end + 1 + index, name: change.name, header: change.was?.header ?? change.name, change }))
  ].sort((a, b) => a.line - b.line);
  const isShown = (index) => [index - 1, index, index + 1].some((near) => rows[near]?.change !== undefined);
  const children = rows.flatMap(({ header, change }, index) => {
    if (change === undefined)
      return isShown(index) ? [{ name: signatureOf(header), mark: " ", note: "", children: [] }] : [];
    const was = signatureOf(change.was?.header ?? header);
    const now = signatureOf(change.signature ?? header);
    if (change.change === "add")
      return [{ name: now, mark: "+", note: change.note, children: [] }];
    if (change.change === "remove")
      return [{ name: was, mark: "-", note: change.note, children: [] }];
    return [{ name: now, mark: "+", note: change.note, children: [], was }];
  });
  return [{ name: `${drawing.path}*`, mark: " ", note: "", children, path: drawing.path }];
}
function flattened(branches, lead, isRoot) {
  return branches.flatMap((branch, index) => {
    const isLast = index === branches.length - 1;
    const head = `${lead}${isRoot ? "" : isLast ? "└── " : "├── "}`;
    const { name, mark, note, children, was, ...file } = branch;
    const removed = was === undefined ? [] : [{ mark: "-", tree: `${head}${was}`, note: "" }];
    return [...removed, { mark, tree: `${head}${name}`, note, ...file }, ...flattened(children, isRoot ? "" : `${lead}${isLast ? "    " : "│   "}`, false)];
  });
}
function branchesOf(drawing) {
  return drawing.kind === "files" ? filesBranches(drawing) : apiBranches(drawing);
}
function treeOf(drawing) {
  const rows = flattened(branchesOf(drawing), "", true);
  const width = Math.max(0, ...rows.filter((row) => row.note !== "").map((row) => [...row.tree].length));
  return rows.map(({ tree, note, ...row }) => ({ ...row, line: note === "" ? tree : `${tree}${" ".repeat(width - [...tree].length)}  <- ${note}` }));
}
function diffRowsOf(code) {
  return code.split(`
`).map((line) => {
    const mark = line.startsWith("+") ? "+" : line.startsWith("-") ? "-" : " ";
    return { mark, line: mark === " " && !line.startsWith(" ") ? line : line.slice(1) };
  });
}
function tableHunk(drawing) {
  const field = (name, type, note) => `  ${name}: ${type}${note === undefined || note === "" ? "" : `  // ${note}`}`;
  const lines = drawing.columns.flatMap(({ name, type, change, was, note }) => {
    if (change === "add")
      return [`+${field(name, type, note)}`];
    if (change === "remove")
      return [`-${field(name, type, note)}`];
    if (change === "edit")
      return [`-${field(name, was ?? type, undefined)}`, `+${field(name, type, note)}`];
    return [` ${field(name, type, note)}`];
  });
  const oldCount = lines.filter((line) => !line.startsWith("+")).length + 2;
  const newCount = lines.filter((line) => !line.startsWith("-")).length + 2;
  return [`@@ -1,${oldCount} +1,${newCount} @@`, " type Fields = {", ...lines, " }"].join(`
`);
}
function drawnDiagram(mermaid) {
  return renderMermaidASCII(mermaid, { colorMode: "none", boxBorderPadding: 0, paddingX: 5, paddingY: 3 }).split(`
`).map((line) => line.trimEnd()).join(`
`);
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/item.ts
var longestTitle = 32;
function titleOf(title, agent, project, session) {
  const line = title.split(`
`)[0]?.trim() ?? "";
  return line === "" || line.length > longestTitle ? [agent ?? projectName(project), session.slice(0, 8)].filter((part) => part !== "").join(" ") : line;
}
function senderOf2(author, project, senders) {
  const known = senders[author.session];
  return known === undefined || known.title === "" ? { title: titleOf("", author.agent, project, author.session) } : known;
}
var noteLimit = 15000;
function personOf(person, item) {
  return person[item.id] ?? { notes: [], answers: [], lastRead: -1 };
}
function current2(item) {
  const revision = item.revisions.at(-1);
  if (revision === undefined)
    throw new Error(`The inbox item ${item.id} has no revision.`);
  return revision.content;
}
function revisionOf(item) {
  return item.revisions.length - 1;
}
function revisionNumber(revision) {
  return revision + 1;
}
function revisedAt(item) {
  return item.revisions.at(-1)?.at ?? item.updatedAt;
}
function closingOf(item, person) {
  const answered = person.answers.find((answer) => answer.kind !== "correct" && (answer.kind !== "reject" || answer.revision === revisionOf(item)));
  const withdrawn = item.withdrawal;
  if (withdrawn === undefined)
    return answered;
  return answered !== undefined && answered.at <= withdrawn.at ? answered : withdrawn;
}
function statusOf2(item, person) {
  const closing = closingOf(item, person);
  if (closing === undefined)
    return "open";
  return closing.kind === "withdraw" ? "withdrawn" : "answered";
}
function isOpen(item, person) {
  return statusOf2(item, person) === "open";
}
function sentCorrections(item, person) {
  return person.answers.filter((answer) => answer.kind === "correct" && answer.revision === revisionOf(item)).flatMap((answer) => answer.corrections ?? []);
}
function isWithAgent(item, person) {
  return isOpen(item, person) && sentCorrections(item, person).length > 0;
}
function isRunning(session, senders) {
  return senders[session]?.isRunning !== false;
}
function isFollowed(item, senders) {
  return item.subscribers.some(({ session }) => isRunning(session, senders));
}
function deliveriesOf(items) {
  const revised = new Map(items.map((item) => [item.id, revisedAt(item)]));
  const reports = items.filter((item) => item.delivers !== undefined).sort((a, b) => revisedAt(a).localeCompare(revisedAt(b)));
  const delivered = reports.flatMap((report) => (report.delivers ?? []).filter((id) => (revised.get(id) ?? "") <= revisedAt(report)).map((id) => [id, report]));
  return Object.fromEntries(delivered.reverse());
}
function isArchived(item, person, senders, deliveries) {
  return !isOpen(item, person) || deliveries[item.id] !== undefined || !isFollowed(item, senders);
}
function byNewest(a, b) {
  return revisedAt(b).localeCompare(revisedAt(a));
}
function unseenOf(item, person) {
  if (person.lastRead < 0)
    return "new";
  return person.lastRead < revisionOf(item) ? "changed" : undefined;
}
function isUnread(item, person) {
  return unseenOf(item, person) !== undefined;
}
function needsAnswer(item) {
  return item.kind !== "report";
}
function ofKind(items, kind) {
  return kind === null ? [...items] : items.filter((item) => item.kind === kind);
}
async function repositoryOf(run, project, log) {
  try {
    const { exitCode, stdout } = await run(["git", "-C", project, "rev-parse", "--path-format=absolute", "--git-common-dir"]);
    return exitCode === 0 && stdout.trim() !== "" ? stdout.trim() : project;
  } catch (error) {
    log(`git could not name the repository of ${project}, so its items count as their own project: ${error instanceof Error ? error.message : String(error)}`);
    return project;
  }
}
var kindNames = { proposal: "Proposal", options: "Options", question: "Question", report: "Report" };
function kindName(item) {
  return kindNames[item.kind];
}
var kinds2 = ["proposal", "options", "question", "report"];
var kindTabNames = { proposal: "Proposals", options: "Options", question: "Questions", report: "Reports" };
function elapsed(since, now) {
  const minutes = Math.max(0, Math.round((now - Date.parse(since)) / 60000));
  if (minutes < 60)
    return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}
function ago(at, now) {
  return `${elapsed(at, now)} ago`;
}
function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
var wording = {
  goal: "Goal",
  whyItMatters: "Why it matters",
  problem: "Problem",
  evidence: "Evidence",
  note: "Note",
  comment: "Comment",
  answer: "Answer",
  answerPlaceholder: "Your words",
  sent: "You sent",
  earlierNotes: "Your notes on an earlier revision",
  earlierNotesHint: "They go out with the rest. Press one to drop it.",
  keptHere: "Your words from the Sidebar are kept under Earlier notes.",
  keptInBrowser: "Your words from the browser are kept under Earlier notes.",
  noteLimitReached: "15,000 characters at most",
  keptCopy: (from, at) => `kept copy from the ${from === "sidebar" ? "Sidebar" : "browser"}, ${at.slice(11, 16)}`,
  pathGone: (now, was) => `Revision ${now} no longer has this part. This note stays on revision ${was}, under Earlier notes.`,
  leftOpen: "left open",
  removed: "removed",
  removedSince: "Removed since you read it",
  changedSince: "Changed since you read it",
  saidBefore: "What it said before",
  unchanged: "unchanged",
  agentClosed: "agent closed",
  delivered: "delivered",
  delivers: "Delivers",
  deliveredBy: "Delivered by",
  changesRequested: "changes requested",
  inbox: "Inbox",
  all: "All",
  unread: "unread",
  selectAll: "Select all",
  selected: "selected",
  done: "Done",
  markRead: "Mark read",
  inboxZero: "Inbox zero",
  emptyHint: "An agent's next proposal, choice, question, or report shows here as it arrives."
};
function notePlaceholder(label) {
  return `What to change here, or empty to drop the ${label.toLowerCase()}`;
}
function precedentLine(precedent) {
  return `As in ${precedent}`;
}
function whenLine(item, person, now) {
  return unseenOf(item, person) === "changed" ? `revision ${revisionNumber(revisionOf(item))}, you read revision ${revisionNumber(person.lastRead)}` : ago(revisedAt(item), now);
}
function nextAfter(listed, shown) {
  const index = listed.findIndex((item) => item.id === shown.id);
  return listed.find((item) => item.id !== shown.id && (index === -1 || listed.indexOf(item) > index)) ?? listed.find((item) => item.id !== shown.id);
}
var closedWords = { approve: "approved", reject: "rejected", option: "picked", answer: "answered", acknowledge: "done", correct: wording.changesRequested, withdraw: "withdrawn" };
function closedWord(closing) {
  return closedWords[closing.kind];
}
function closedLine(closing, now) {
  return `${closedWord(closing)} · ${ago(closing.at, now)}`;
}
function positionLine(listed, shown, person, deliveries, now) {
  if (closingOf(shown, person) !== undefined)
    return;
  const index = listed.indexOf(shown);
  const place = deliveries[shown.id] !== undefined ? wording.delivered : index !== -1 ? `${index + 1} of ${listed.length}` : wording.agentClosed;
  return `${place} · ${whenLine(shown, person, now)}`;
}
function threadLine(item) {
  const count = item.delivers?.length ?? 0;
  return count === 0 ? undefined : `${wording.delivers.toLowerCase()} ${plural(count, "item")}`;
}
function threadStatusOf(item, person, senders, deliveries) {
  const status = cardStatusOf(item, person, senders, deliveries);
  return status?.word === wording.delivered ? undefined : status;
}
function threadOf(item, items, deliveries) {
  const deliveredBy = deliveries[item.id];
  const delivers = (item.delivers ?? []).flatMap((id) => items.filter((each) => each.id === id));
  return { ...deliveredBy === undefined ? {} : { deliveredBy }, delivers };
}
function cardStatusOf(item, person, senders, deliveries) {
  const closing = closingOf(item, person);
  if (closing !== undefined)
    return { word: closedWord(closing), tone: "archived" };
  if (deliveries[item.id] !== undefined)
    return { word: wording.delivered, tone: "archived" };
  if (isArchived(item, person, senders, deliveries))
    return { word: wording.agentClosed, tone: "archived" };
  return isWithAgent(item, person) ? { word: wording.changesRequested, tone: "requested" } : undefined;
}
function cardTime(item, person, deliveries) {
  const delivered = deliveries[item.id];
  return closingOf(item, person)?.at ?? (delivered === undefined ? revisedAt(item) : revisedAt(delivered));
}
function closingLines(item, closing, senders) {
  if (closing.kind === "withdraw")
    return [`${senderOf2(closing.by, item.project, senders).title} withdrew it: ${closing.words}`];
  const picked = closing.option === undefined ? [] : [`Picked "${closing.option}"`];
  const words = closing.words === undefined ? [] : [closing.words];
  const notes = (closing.corrections ?? []).map((note) => `✎ ${note.target}: ${note.words}`);
  return [...picked, ...words, ...notes];
}
function projectName(project) {
  return project.split("/").at(-1) ?? project;
}
function whereLine(project, isDiff) {
  return isDiff ? `what the work changed in ${projectName(project)}` : `in ${projectName(project)}`;
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/markdown.ts
var format3 = 7;
function authorOf({ session, agent }) {
  return { session, ...agent === undefined ? {} : { agent } };
}
var ideaSeparator = `


`;
var attributesStart = ' {"';
var codeFence = /^ {0,3}(`{3,})[^`]*$/;
function oneLine2(text, what) {
  if (text.includes(`
`))
    throw new Error(`${what} must be one line, so it cannot hold a line break: ${JSON.stringify(text)}`);
  return text;
}
function headingText(text, what) {
  if (oneLine2(text, what).includes(attributesStart))
    throw new Error(`${what} cannot hold ${JSON.stringify(attributesStart.trim())}, which starts a heading's attributes in the stored Markdown: ${JSON.stringify(text)}`);
  return text;
}
function ideaText(text) {
  if (text.startsWith(`
`) || text.endsWith(`
`))
    throw new Error(`An idea cannot start or end with a line break: ${JSON.stringify(text)}`);
  if (/^~{3,}/m.test(text))
    throw new Error(`An idea cannot hold a line that starts with "~~~", which fences a drawing in the stored Markdown. Fence code with \`\`\`: ${JSON.stringify(text)}`);
  const tokens = tokensOf(text);
  if (tokens.some((token) => ("heading" in token)))
    throw new Error(`An idea cannot hold a line that starts with "#" outside a \`\`\` code block, which is a heading in the stored Markdown: ${JSON.stringify(text)}`);
  if (tokens.some((token) => ("line" in token) && !token.line.includes(`
`) && codeFence.test(token.line)))
    throw new Error(`An idea's \`\`\` code block must end with a \`\`\` line: ${JSON.stringify(text)}`);
  if (tokens.some((token, index) => isBlank(token) && isBlank(tokens[index + 1])))
    throw new Error(`An idea cannot hold two blank lines in a row outside a \`\`\` code block, which separate ideas in the stored Markdown: ${JSON.stringify(text)}`);
  return text;
}
function ideasIn(value) {
  if (Array.isArray(value))
    return value.flatMap(ideasIn);
  if (typeof value !== "object" || value === null)
    return [];
  const { idea } = value;
  return [...typeof idea === "string" ? [idea] : [], ...Object.values(value).flatMap(ideasIn)];
}
function refuseFileLinks(revisions) {
  const linked = revisions.flatMap((revision) => ideasIn(revision.content)).find((idea) => idea.includes("](attachment:"));
  if (linked !== undefined)
    throw new Error(`An idea cannot link a Board file with attachment:, because the inbox shows no files. Draw what the file shows instead: ${JSON.stringify(linked)}`);
}
function frontMatter(fields) {
  return ["---", ...Object.entries(fields).flatMap(([key, value]) => value === undefined ? [] : [`${key}: ${JSON.stringify(value)}`]), "---"].join(`
`);
}
function documentText(fields, blocks) {
  return `${frontMatter(fields)}
${blocks.join(`

`)}
`;
}
function heading(level, name, attributes) {
  return `${"#".repeat(level)} ${name}${attributes === undefined ? "" : ` ${JSON.stringify(attributes)}`}`;
}
function fenced(info, code) {
  const longest = Math.max(2, ...code.split(`
`).map((line) => /^~*/.exec(line)?.[0].length ?? 0));
  const fence = "~".repeat(longest + 1);
  return `${fence}${info}
${code}
${fence}`;
}
function treeText(drawing) {
  return treeOf(drawing).map(({ mark, line }) => `${mark} ${line}`.trimEnd()).join(`
`);
}
function drawingText(drawing) {
  if (drawing.kind === "example") {
    if (!/^[^\s~{]\S*$/.test(drawing.language))
      throw new Error(`An example's language must be one word, such as ts or text: ${JSON.stringify(drawing.language)}`);
    return fenced(drawing.language, drawing.code);
  }
  if (drawing.kind === "diagram")
    return fenced(`mermaid ${JSON.stringify({ drawn: drawing.drawn })}`, drawing.mermaid);
  if (drawing.kind === "page")
    return fenced(`page ${JSON.stringify({ title: drawing.title, height: drawing.height })}`, drawing.html);
  if (drawing.kind === "diff")
    return fenced(`diff ${JSON.stringify({ path: drawing.path })}`, diffOf(drawing));
  if (drawing.kind === "table" || drawing.kind === "api") {
    const { kind, ...attributes } = drawing;
    return fenced(`${kind} ${JSON.stringify(attributes)}`, drawing.kind === "table" ? diffOf(drawing) : treeText(drawing));
  }
  const files = fenced(`files ${JSON.stringify({ files: drawing.files.map(({ diff: _, ...file }) => file) })}`, treeText(drawing));
  const diffs = drawing.files.flatMap((file) => file.diff === undefined ? [] : [fenced(`diff ${JSON.stringify({ file: file.path })}`, file.diff)]);
  return [files, ...diffs].join(`

`);
}
function ideasText(ideas) {
  if (ideas.length === 0)
    return [];
  return [ideas.map(({ idea, drawing }) => [ideaText(idea), ...drawing === undefined ? [] : [drawingText(drawing)]].join(`

`)).join(ideaSeparator)];
}
function problemText(problem, level) {
  return [
    heading(level, `Problem: ${headingText(problem.title, "A Problem title")}`),
    ...ideasText(problem.ideas),
    ...problem.solution === undefined ? [] : solutionText(problem.solution, level + 1, "Solution"),
    ...(problem.problems ?? []).flatMap((each) => problemText(each, level + 1))
  ];
}
function solutionText(solution, level, label) {
  return [
    heading(level, `${label}: ${headingText(solution.title, `A ${label} title`)}`, solution.precedent === undefined ? undefined : { precedent: solution.precedent }),
    ...ideasText(solution.ideas),
    ...(solution.problems ?? []).flatMap((each) => problemText(each, level + 1))
  ];
}
function changeText(change) {
  return [
    heading(2, `Change: ${headingText(change.title, "A change title")}`),
    ...change.drawing === undefined ? [] : [drawingText(change.drawing)],
    ...change.evidence.length === 0 ? [] : [change.evidence.map((each) => `- ${oneLine2(each, "Evidence")}`).join(`
`)]
  ];
}
function contentText(content) {
  const title = heading(1, headingText(content.title, "The title"));
  if (content.kind === "question")
    return [title, content.why];
  const goal = `Goal: ${oneLine2(content.goal, "The goal")}`;
  if (content.kind === "proposal")
    return [title, goal, ...content.problems.flatMap((problem) => problemText(problem, 2))];
  if (content.kind === "options")
    return [title, goal, ...problemText(content.problem, 2), ...content.options.flatMap((option) => solutionText(option, 2, "Option"))];
  return [title, goal, ...content.changes.flatMap(changeText), ...(content.open ?? []).flatMap((problem) => problemText(problem, 2))];
}
function revisionText(item, index, itemFields) {
  const revision = item.revisions[index];
  if (revision === undefined)
    throw new Error(`The inbox item ${item.id} has no revision ${revisionNumber(index)}.`);
  return documentText({ format: item.format, kind: item.kind, revision: revisionNumber(index), by: authorOf(revision), at: revision.at, ...itemFields }, contentText(revision.content));
}
function itemMarkdown(item) {
  const withdrawal = item.withdrawal === undefined ? undefined : { ...item.withdrawal, revision: revisionNumber(item.withdrawal.revision) };
  return revisionText(item, item.revisions.length - 1, { project: item.project, origin: item.origin, subscribers: item.subscribers, delivers: item.delivers, updatedAt: item.updatedAt, withdrawal });
}
function revisionMarkdown(item, index) {
  return revisionText(item, index, {});
}
function quoted(words) {
  return words.split(`
`).map((line) => line === "" ? ">" : `> ${line}`).join(`
`);
}
function noteText(note, level, name) {
  return [heading(level, name, { path: note.path, revision: revisionNumber(note.revision), target: note.target, ...note.version === undefined ? {} : { version: note.version }, ...note.kept === undefined ? {} : { keptFrom: note.kept.from, keptAt: note.kept.at } }), quoted(note.words)];
}
function answerText(answer) {
  return [
    heading(2, answer.kind, { revision: revisionNumber(answer.revision), at: answer.at, ...answer.option === undefined ? {} : { option: answer.option }, ...answer.corrections === undefined ? {} : { corrections: answer.corrections.length } }),
    ...answer.words === undefined ? [] : [quoted(answer.words)],
    ...(answer.corrections ?? []).flatMap((note) => noteText(note, 3, "correction"))
  ];
}
function personMarkdown(person) {
  return documentText({ lastRead: revisionNumber(person.lastRead), ...person.snoozedUntil === undefined ? {} : { snoozedUntil: person.snoozedUntil }, ...person.removedAt === undefined ? {} : { removedAt: person.removedAt } }, [...person.answers.flatMap(answerText), ...person.notes.flatMap((note) => noteText(note, 2, "note"))]);
}
function documentOf(text, what) {
  const lines = text.split(`
`);
  const end = lines.indexOf("---", 1);
  if (lines[0] !== "---" || end === -1)
    throw new Error(`${what} has no front matter between two --- lines.`);
  const fields = Object.fromEntries(lines.slice(1, end).map((line) => {
    const at = line.indexOf(": ");
    if (at === -1)
      throw new Error(`${what}'s front matter line ${JSON.stringify(line)} is not "key: value".`);
    return [line.slice(0, at), scalarOf(line.slice(at + 2))];
  }));
  const body = lines.slice(end + 1).join(`
`);
  return { fields, body: body.endsWith(`
`) ? body.slice(0, -1) : body };
}
function scalarOf(text) {
  const value = text.trim();
  const quoted = /^'(.*)'$/.exec(value)?.[1];
  if (quoted !== undefined)
    return quoted.replaceAll("''", "'");
  if (value === "~")
    return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
function field(fields, key, what, isValid) {
  const value = fields[key];
  if (!isValid(value))
    throw new Error(`${what}'s front matter has no valid ${key}: ${JSON.stringify(value)}`);
  return value;
}
var isText = (value) => typeof value === "string";
var isCount = (value) => typeof value === "number" && Number.isInteger(value) && value >= 0;
var isObject2 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function tokensOf(text) {
  const lines = text.split(`
`);
  const tokens = [];
  for (let index = 0;index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const fence = /^(~{3,})(.*)$/.exec(line);
    if (fence !== null) {
      const closer = new RegExp(`^~{${fence[1]?.length ?? 3},}[ \\t]*$`);
      const end = lines.findIndex((each, at) => at > index && closer.test(each));
      if (end === -1)
        throw new Error(`The block that opens with ${JSON.stringify(line)} never closes.`);
      tokens.push({ info: fence[2] ?? "", code: lines.slice(index + 1, end).join(`
`) });
      index = end;
      continue;
    }
    const code = codeFence.exec(line)?.[1];
    const codeCloser = code === undefined ? undefined : new RegExp(`^ {0,3}\`{${code.length},}[ \\t]*$`);
    const codeEnd = codeCloser === undefined ? -1 : lines.findIndex((each, at) => at > index && codeCloser.test(each));
    if (codeEnd !== -1) {
      tokens.push({ line: lines.slice(index, codeEnd + 1).join(`
`) });
      index = codeEnd;
      continue;
    }
    const titled = /^(#+) (.*)$/.exec(line);
    tokens.push(titled === null ? { line } : { level: titled[1]?.length ?? 1, heading: titled[2] ?? "" });
  }
  return tokens;
}
var isFence = (token) => ("info" in token);
var isBlank = (token) => token !== undefined && ("line" in token) && token.line === "";
function trimmed(tokens) {
  const start = isBlank(tokens[0]) ? 1 : 0;
  const end = tokens.length > start && isBlank(tokens.at(-1)) ? -1 : undefined;
  return tokens.slice(start, end);
}
function attributed(text) {
  const at = text.indexOf(attributesStart);
  if (at === -1)
    return { name: text, attributes: {} };
  return { name: text.slice(0, at), attributes: JSON.parse(text.slice(at + 1)) };
}
function sectionsOf(tokens) {
  const first = tokens.findIndex((token) => ("heading" in token));
  const sections = [];
  for (let index = first === -1 ? tokens.length : first;index < tokens.length; ) {
    const token = tokens[index];
    const next = tokens.findIndex((each, at) => at > index && ("heading" in each));
    const end = next === -1 ? tokens.length : next;
    if (token === undefined || !("heading" in token))
      throw new Error("A section starts without a heading.");
    sections.push({ level: token.level, ...attributed(token.heading), body: trimmed(tokens.slice(index + 1, end)) });
    index = end;
  }
  return { lead: tokens.slice(0, first === -1 ? tokens.length : first), sections };
}
function textOf3(tokens, what) {
  return tokens.map((token) => {
    if (!("line" in token))
      throw new Error(`${what} holds a heading or a block where only text belongs.`);
    return token.line;
  }).join(`
`);
}
function codeDiffOf(path, hunk) {
  const [header = "", ...lines] = hunk.split(`
`);
  const start = Number(/^@@ -(\d+),/.exec(header)?.[1]);
  if (!Number.isInteger(start))
    throw new Error(`The diff of ${path} has no hunk header: ${JSON.stringify(header)}`);
  const firstChange = lines.findIndex((line) => !line.startsWith(" "));
  const lastChange = lines.findLastIndex((line) => !line.startsWith(" "));
  if (firstChange === -1)
    throw new Error(`The diff of ${path} changes no line.`);
  const changed = lines.slice(firstChange, lastChange + 1);
  const before = lines.slice(0, firstChange).map((line) => line.slice(1));
  return {
    kind: "diff",
    path,
    old: changed.filter((line) => line.startsWith("-")).map((line) => line.slice(1)).join(`
`),
    new: changed.filter((line) => line.startsWith("+")).map((line) => line.slice(1)).join(`
`),
    startLine: start + before.length,
    before,
    after: lines.slice(lastChange + 1).map((line) => line.slice(1))
  };
}
function drawingOf(fences) {
  const [first, ...rest] = fences;
  if (first === undefined)
    throw new Error("A drawing holds no block.");
  const { name, attributes } = attributed(first.info);
  const isPlain = !first.info.includes(attributesStart);
  if (!isPlain && name === "files") {
    const diffs = rest.map((fence) => ({ file: attributed(fence.info).attributes["file"], diff: fence.code }));
    const files = attributes["files"].map((file) => {
      if (diffs[0]?.file !== file.path)
        return file;
      const [next] = diffs.splice(0, 1);
      return { ...file, diff: next?.diff ?? "" };
    });
    if (diffs.length > 0)
      throw new Error(`A files drawing holds a diff of ${String(diffs[0]?.file)}, which it does not list.`);
    return { kind: "files", files };
  }
  if (rest.length > 0)
    throw new Error(`Only a files drawing is followed by more blocks, and ${JSON.stringify(first.info)} is not one.`);
  if (isPlain)
    return { kind: "example", language: first.info, code: first.code };
  if (name === "mermaid")
    return { kind: "diagram", mermaid: first.code, drawn: String(attributes["drawn"]) };
  if (name === "page")
    return { kind: "page", title: String(attributes["title"]), height: Number(attributes["height"]), html: first.code };
  if (name === "diff")
    return codeDiffOf(String(attributes["path"]), first.code);
  if (name === "table" || name === "api")
    return { kind: name, ...attributes };
  throw new Error(`A block named ${JSON.stringify(name)} is no drawing the inbox knows.`);
}
function ideasOf(tokens, what) {
  if (tokens.length === 0)
    return [];
  const groups = [[]];
  for (let index = 0;index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === undefined)
      continue;
    if (isBlank(token) && isBlank(tokens[index + 1])) {
      groups.push([]);
      index += 1;
      continue;
    }
    groups.at(-1)?.push(token);
  }
  return groups.map((group) => {
    const first = group.findIndex(isFence);
    if (first === -1)
      return { idea: textOf3(group, what) };
    if (!isBlank(group[first - 1]))
      throw new Error(`${what} has a drawing with no blank line above it.`);
    const fences = group.slice(first).filter((token) => !isBlank(token));
    if (!fences.every(isFence))
      throw new Error(`${what} has text below a drawing.`);
    return { idea: textOf3(group.slice(0, first - 1), what), drawing: drawingOf(fences) };
  });
}
function labeled(section, label) {
  const prefix = `${label}: `;
  if (!section.name.startsWith(prefix))
    throw new Error(`The heading ${JSON.stringify(section.name)} is not a ${label}.`);
  return section.name.slice(prefix.length);
}
function labelOf(section) {
  return section.name.slice(0, section.name.indexOf(": "));
}
function problemAt(sections, at) {
  const head = sections[at.index];
  if (head === undefined)
    throw new Error("A Problem heading is missing.");
  const title = labeled(head, "Problem");
  at.index += 1;
  let solution;
  const problems = [];
  for (let next = sections[at.index];next !== undefined && next.level > head.level; next = sections[at.index]) {
    if (next.level !== head.level + 1)
      throw new Error(`The heading ${JSON.stringify(next.name)} skips a level under the Problem "${title}".`);
    if (labelOf(next) === "Solution")
      solution = solutionAt(sections, at, "Solution");
    else
      problems.push(problemAt(sections, at));
  }
  return { title, ideas: ideasOf(head.body, `The Problem "${title}"`), ...solution === undefined ? {} : { solution }, ...problems.length === 0 ? {} : { problems } };
}
function solutionAt(sections, at, label) {
  const head = sections[at.index];
  if (head === undefined)
    throw new Error(`A ${label} heading is missing.`);
  const title = labeled(head, label);
  at.index += 1;
  const problems = [];
  for (let next = sections[at.index];next !== undefined && next.level > head.level; next = sections[at.index]) {
    if (next.level !== head.level + 1)
      throw new Error(`The heading ${JSON.stringify(next.name)} skips a level under the ${label} "${title}".`);
    problems.push(problemAt(sections, at));
  }
  const precedent = head.attributes["precedent"];
  return { title, ...typeof precedent === "string" ? { precedent } : {}, ideas: ideasOf(head.body, `The ${label} "${title}"`), ...problems.length === 0 ? {} : { problems } };
}
function changeOf(section) {
  const title = labeled(section, "Change");
  const fences = section.body.filter(isFence);
  const evidence = section.body.flatMap((token) => {
    if (isFence(token) || isBlank(token))
      return [];
    if (!("line" in token) || !token.line.startsWith("- "))
      throw new Error(`The change "${title}" holds text that is no evidence: ${JSON.stringify(token)}`);
    return [token.line.slice(2)];
  });
  return { title, ...fences.length === 0 ? {} : { drawing: drawingOf(fences) }, evidence };
}
function contentOf(kind, body) {
  if (kind === "question") {
    const split = body.indexOf(`

`);
    if (!body.startsWith("# ") || split === -1)
      throw new Error("A question starts with its title as a # heading and a blank line.");
    return { kind, title: body.slice(2, split), why: body.slice(split + 2) };
  }
  const { lead, sections } = sectionsOf(tokensOf(body));
  const [top, ...rest] = sections;
  if (lead.length > 0 || top === undefined || top.level !== 1)
    throw new Error("An item starts with its title as a # heading.");
  const goalLine = textOf3(top.body, "The goal");
  if (!goalLine.startsWith("Goal: "))
    throw new Error(`An item's title is followed by "Goal: ", not ${JSON.stringify(goalLine)}.`);
  const goal = goalLine.slice("Goal: ".length);
  const at = { index: 0 };
  const problems = [];
  const options = [];
  const changes = [];
  while (at.index < rest.length) {
    const section = rest[at.index];
    if (section === undefined || section.level !== 2)
      throw new Error(`The heading ${JSON.stringify(section?.name)} belongs under another heading.`);
    if (kind === "report" && labelOf(section) === "Change") {
      changes.push(changeOf(section));
      at.index += 1;
    } else if (kind === "options" && labelOf(section) === "Option")
      options.push(solutionAt(rest, at, "Option"));
    else
      problems.push(problemAt(rest, at));
  }
  if (kind === "proposal")
    return { kind, title: top.name, goal, problems };
  if (kind === "report")
    return { kind, title: top.name, goal, changes, ...problems.length === 0 ? {} : { open: problems } };
  const [problem] = problems;
  if (problem === undefined || problems.length > 1)
    throw new Error(`A choice holds one Problem, not ${problems.length}.`);
  return { kind, title: top.name, goal, problem: { title: problem.title, ideas: problem.ideas }, options };
}
function revisionOf2({ fields, body }, kind, what) {
  const by = field(fields, "by", what, isObject2);
  return { ...authorOf(by), content: contentOf(kind, body), at: field(fields, "at", what, isText), number: field(fields, "revision", what, isCount) };
}
function parseItem(id, text, earlier) {
  const what = `items/${id}.md`;
  const document2 = documentOf(text, what);
  const { fields } = document2;
  const kind = field(fields, "kind", what, (value) => value === "proposal" || value === "options" || value === "question" || value === "report");
  const { number: count, ...latest } = revisionOf2(document2, kind, what);
  const older = earlier.map((each, index) => revisionOf2(documentOf(each, `revisions/${id}/ file ${index + 1}`), kind, `revisions/${id}/ file ${index + 1}`)).filter(({ number }) => number < count);
  const sorted = [...older].sort((a, b) => a.number - b.number);
  if (sorted.length !== count - 1 || sorted.some(({ number }, index) => number !== index + 1))
    throw new Error(`${what} is revision ${count}, and revisions/${id}/ holds ${sorted.map(({ number }) => number).join(", ") || "none"} of the ${count - 1} before it.`);
  const withdrawal = fields["withdrawal"];
  const delivers = fields["delivers"] === undefined ? undefined : field(fields, "delivers", what, (value) => Array.isArray(value) && value.every(isText));
  return {
    format: field(fields, "format", what, isCount),
    id,
    kind,
    project: field(fields, "project", what, isText),
    origin: field(fields, "origin", what, isObject2),
    subscribers: field(fields, "subscribers", what, Array.isArray),
    revisions: [...sorted.map(({ number: _, ...revision }) => revision), latest],
    ...withdrawal === undefined ? {} : { withdrawal: { ...withdrawal, revision: withdrawal.revision - 1 } },
    ...delivers === undefined ? {} : { delivers },
    updatedAt: field(fields, "updatedAt", what, isText)
  };
}
function wordsOf2(body, what) {
  if (body.length === 0)
    return;
  return textOf3(body, what).split(`
`).map((line) => {
    if (!line.startsWith(">"))
      throw new Error(`${what} holds a line outside its quote: ${JSON.stringify(line)}`);
    return line.replace(/^> ?/, "");
  }).join(`
`);
}
function noteOf(section, what) {
  const { path, revision, target, version, keptFrom, keptAt } = section.attributes;
  const words = wordsOf2(section.body, what);
  if (typeof path !== "string" || typeof revision !== "number" || typeof target !== "string" || words === undefined)
    throw new Error(`${what} needs a path, a revision, a target, and quoted words.`);
  if (version !== undefined && typeof version !== "number")
    throw new Error(`${what} has a version that is no number.`);
  if (keptFrom !== undefined && (keptFrom !== "sidebar" && keptFrom !== "browser" || typeof keptAt !== "string"))
    throw new Error(`${what} keeps a copy with no surface or time.`);
  return { path, revision: revision - 1, target, words, ...version === undefined ? {} : { version }, ...keptFrom === undefined ? {} : { kept: { from: keptFrom, at: keptAt } } };
}
function parsePerson(id, text) {
  const what = `person/${id}.md`;
  const { fields, body } = documentOf(text, what);
  const { lead, sections } = sectionsOf(tokensOf(body));
  if (lead.some((token) => !isBlank(token)))
    throw new Error(`${what} holds text above its first heading.`);
  const answers = [];
  const notes = [];
  for (let index = 0;index < sections.length; index += 1) {
    const section = sections[index];
    const where = `${what} heading ${index + 1}, ${JSON.stringify(section?.name)},`;
    if (section === undefined || section.level !== 2)
      throw new Error(`${where} belongs under an answer.`);
    if (section.name === "note") {
      notes.push(noteOf(section, where));
      continue;
    }
    const { revision, at, option, corrections } = section.attributes;
    if (typeof revision !== "number" || typeof at !== "string")
      throw new Error(`${where} needs a revision and a time.`);
    const count = typeof corrections === "number" ? corrections : 0;
    const listed = sections.slice(index + 1, index + 1 + count);
    if (listed.length !== count || listed.some((each) => each.level !== 3 || each.name !== "correction"))
      throw new Error(`${where} names ${count} corrections, and ${listed.length} correction headings follow it.`);
    const words = wordsOf2(section.body, where);
    answers.push({
      kind: section.name,
      ...typeof option === "string" ? { option } : {},
      ...words === undefined ? {} : { words },
      ...corrections === undefined ? {} : { corrections: listed.map((each, at) => noteOf(each, `${what} heading ${index + at + 2}, "correction",`)) },
      revision: revision - 1,
      at
    });
    index += count;
  }
  const snoozedUntil = fields["snoozedUntil"] === undefined ? undefined : field(fields, "snoozedUntil", what, isText);
  const removedAt = fields["removedAt"] === undefined ? undefined : field(fields, "removedAt", what, isText);
  return { notes, answers, lastRead: field(fields, "lastRead", what, isCount) - 1, ...snoozedUntil === undefined ? {} : { snoozedUntil }, ...removedAt === undefined ? {} : { removedAt } };
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/store.ts
function storeIn(dataFolder, disk) {
  return { folder: dataFolder, items: `${dataFolder}/items`, revisions: `${dataFolder}/revisions`, person: `${dataFolder}/person`, changed: `${dataFolder}/changed`, deliveringSince: `${dataFolder}/delivering-since`, disk };
}
function serverPath(store) {
  return `${store.folder}/server.json`;
}
async function savedServer(store) {
  const saved = await storedIn(store, serverPath(store)) ?? {};
  const { port } = saved;
  return typeof port === "number" && Number.isInteger(port) && port > 0 && port < 65536 ? { port } : undefined;
}
function repositoriesPath(store) {
  return `${store.folder}/repositories.json`;
}
async function savedRepositories(store) {
  const text = await readIfStored(store.disk, repositoriesPath(store));
  try {
    const saved = JSON.parse(text ?? "{}");
    return typeof saved === "object" && saved !== null ? Object.fromEntries(Object.entries(saved).filter((entry) => typeof entry[1] === "string")) : {};
  } catch {
    return {};
  }
}
async function deliveryStart(store) {
  if (await store.disk.exists(store.deliveringSince))
    return (await store.disk.read(store.deliveringSince)).trim();
  const now = new Date().toISOString();
  await store.disk.write(store.deliveringSince, `${now}
`);
  return now;
}
function itemPath(store, id) {
  return `${store.items}/${id}.md`;
}
function revisionPath(store, id, index) {
  return `${store.revisions}/${id}/${revisionNumber(index)}.md`;
}
function personPath(store, id) {
  return `${store.person}/${id}.md`;
}
async function storedFiles(store, folder, extension = ".md") {
  if (!await store.disk.exists(folder))
    return [];
  return (await store.disk.list(folder)).filter((entry) => entry.isFile && entry.name.endsWith(extension)).map((entry) => ({ id: entry.name.slice(0, -extension.length), name: entry.name, stamp: `${entry.modifiedAt}:${entry.size}` }));
}
async function storedIn(store, path) {
  try {
    return JSON.parse(await store.disk.read(path));
  } catch {
    return;
  }
}
function reasonOf(error) {
  return error instanceof Error ? error.message : String(error);
}
var changedLine = "/changed";
async function lastLine(store) {
  return await store.disk.exists(store.changed) ? (await store.disk.read(store.changed)).trim() : "";
}
async function readIfStored(disk, path) {
  try {
    return await disk.read(path);
  } catch {
    return await disk.exists(path) ? disk.read(path) : undefined;
  }
}
async function storedItem(store, id) {
  const folder = `${store.revisions}/${id}`;
  const [earlier, text] = await Promise.all([
    storedFiles(store, folder).then((files) => Promise.all(files.map(({ name }) => store.disk.read(`${folder}/${name}`)))),
    store.disk.read(itemPath(store, id))
  ]);
  return parseItem(id, text, earlier);
}
async function storedPerson(store, id) {
  return parsePerson(id, await store.disk.read(personPath(store, id)));
}
async function readFresh(store, folder, known, read, { extension = ".md", isWanted = () => true } = {}) {
  const [stored, line] = await Promise.all([storedFiles(store, folder, extension), lastLine(store)]);
  const last = known.size === 0 || known.get(changedLine) === line ? undefined : line.split(" ")[1];
  const files = stored.filter(({ id }) => isWanted(id));
  const fresh = files.filter(({ id, stamp }) => id === last || known.get(id) !== stamp);
  const values = await Promise.all(fresh.map(({ id }) => read(id).then((value) => ({ id, value }), (error) => ({ id, reason: reasonOf(error) }))));
  return {
    read: values.flatMap((each) => ("value" in each) ? [[each.id, each.value]] : []),
    unreadable: values.flatMap((each) => ("reason" in each) ? [each] : []),
    stamps: new Map([...files.map(({ id, stamp }) => [id, stamp]), [changedLine, line]])
  };
}
async function readItems(store, known = new Map) {
  const { read, unreadable, stamps } = await readFresh(store, store.items, known, (id) => storedItem(store, id));
  return { items: read.map(([, item]) => item), unreadable, stamps };
}
async function readPerson(store, known = new Map) {
  const { read, unreadable, stamps } = await readFresh(store, store.person, known, (id) => storedPerson(store, id));
  return { person: Object.fromEntries(read), unreadable, stamps };
}
function vanished(known, fresh) {
  return [...known?.keys() ?? []].filter((id) => id !== changedLine && !fresh.has(id));
}
function oneAtATime() {
  let last = Promise.resolve();
  return (next) => {
    const done = last.then(next, next);
    last = done.catch(() => {
      return;
    });
    return done;
  };
}
function readerOf(store) {
  let known;
  const reported = new Set;
  const inTurn = oneAtATime();
  const readOnce = async (isEveryFile) => {
    const before = known;
    const [items, person] = await Promise.all([readItems(store, isEveryFile ? undefined : before?.items), readPerson(store, isEveryFile ? undefined : before?.person)]);
    known = { items: items.stamps, person: person.stamps };
    const lines = [...items.unreadable.map(({ id, reason }) => `items/${id}.md, which does not read as an inbox item: ${reason}`), ...person.unreadable.map(({ id, reason }) => `person/${id}.md, which does not read as a person file: ${reason}`)];
    const skipped = lines.filter((line) => !reported.has(line));
    for (const line of skipped)
      reported.add(line);
    return { items: items.items, person: person.person, gone: { items: vanished(before?.items, items.stamps), person: vanished(before?.person, person.stamps) }, skipped };
  };
  return { read: () => inTurn(() => readOnce(false)), readAll: () => inTurn(() => readOnce(true)) };
}
async function save(store, path, id, text, at = new Date().toISOString()) {
  await store.disk.write(path, text);
  await store.disk.write(store.changed, `${at} ${id} ${crypto.randomUUID()}
`);
}
function revisionFiles(store, item, written) {
  return item.revisions.slice(written, -1).map((_, offset) => [revisionPath(store, item.id, written + offset), revisionMarkdown(item, written + offset)]);
}
async function writeFiles(store, files) {
  for (const [path, text] of files)
    await store.disk.write(path, text);
}
async function writeItem(store, item, written) {
  const fresh = { ...item, updatedAt: new Date().toISOString() };
  const revisions = revisionFiles(store, fresh, written);
  const text = itemMarkdown(fresh);
  await writeFiles(store, revisions);
  await save(store, itemPath(store, fresh.id), fresh.id, text, fresh.updatedAt);
  return fresh;
}
var writes = new WeakMap;
function inWriteTurn(store, write) {
  const turns = writes.get(store.disk) ?? oneAtATime();
  writes.set(store.disk, turns);
  return turns(write);
}
async function takenIds(store) {
  return (await Promise.all([storedFiles(store, store.items), storedFiles(store, store.person)])).flat().map(({ id }) => id);
}
async function createItem(store, title, build, check) {
  const named = async () => build(newId(title, await takenIds(store)));
  refuseFileLinks((await named()).revisions);
  if (check !== undefined) {
    const item = await named();
    await check(item.id, itemMarkdown(item));
  }
  return inWriteTurn(store, async () => writeItem(store, await named(), 0));
}
async function itemOf(store, id) {
  if (!await store.disk.exists(itemPath(store, id)))
    throw new Error(`The inbox has nothing with the id ${id}. Call read with no id to list what is open.`);
  return storedItem(store, id);
}
async function personFileOf(store, item) {
  const text = await readIfStored(store.disk, personPath(store, item.id));
  return text === undefined ? personOf({}, item) : parsePerson(item.id, text);
}
async function updateItem(store, id, change, check) {
  const changed = async () => {
    const fresh = await itemOf(store, id);
    const item = change(fresh, await personFileOf(store, fresh));
    refuseFileLinks(item.revisions.slice(fresh.revisions.length));
    return { written: fresh.revisions.length - 1, item };
  };
  if (check !== undefined) {
    const { item } = await changed();
    await check(item.id, itemMarkdown(item));
  }
  return inWriteTurn(store, async () => {
    const { written, item } = await changed();
    return writeItem(store, item, written);
  });
}
function updatePerson(store, item, change) {
  return inWriteTurn(store, async () => {
    const fresh = await personFileOf(store, item);
    const person = change(fresh);
    if (JSON.stringify(person) !== JSON.stringify(fresh))
      await save(store, personPath(store, item.id), item.id, personMarkdown(person));
    return person;
  });
}
var longestId = 48;
function newId(title, taken) {
  const words = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const boundary = words.lastIndexOf("-", longestId);
  const cut = words.length <= longestId ? words : words.slice(0, boundary > 0 ? boundary : longestId);
  const slug = cut || "item";
  if (!taken.includes(slug))
    return slug;
  for (let index = 2;; index += 1)
    if (!taken.includes(`${slug}-${index}`))
      return `${slug}-${index}`;
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/progress.ts
class Invalid extends Error {
}
function validateSession(session) {
  if (!/^[\w-]+$/.test(session))
    throw new Invalid(`${JSON.stringify(session)} is not a session id, which holds only letters, digits, - and _.`);
  return session;
}
var isScripted = (block) => ("command" in block);
var longestInterval = Math.floor(2147483647 / 1000);
var line = (description) => ({ type: "string", pattern: "\\S", description });
var key = line('The name this block is set by, such as "tests". A later block with the same key replaces it, and a block with another key leaves it.');
var written = {
  type: "object",
  properties: {
    key,
    markdown: line('What the user sees, as Markdown with the tags replies draw, such as **Tests** <progress value="121" max="164"></progress> 121 of 164, <mark class="success">290 ms</mark>, a - [x] task list, or a table. Show a number over time as a sparkline of ▁▂▃▄▅▆▇█.')
  },
  required: ["key", "markdown"],
  additionalProperties: false
};
var scripted = {
  type: "object",
  properties: {
    key,
    command: line(`A shell command the inbox runs with /bin/sh -c in the session's folder, such as "bun test 2>&1 | bun scripts/progress.ts". Whatever it prints is the block's Markdown, so it composes rows, tables, <progress> bars, <mark> numbers, and sparklines freely. A failed run shows its error in place of the block.`),
    interval: {
      oneOf: [{ type: "integer", minimum: 1, maximum: longestInterval }, { const: "once" }],
      description: `The seconds between runs, from 1 to ${longestInterval}, or "once" to run it once. The command runs while the session runs, and never starts again while a run goes on.`
    }
  },
  required: ["key", "command", "interval"],
  additionalProperties: false
};
var block = { oneOf: [written, scripted] };
var progressInput = {
  type: "object",
  properties: {
    blocks: { type: "array", items: block, description: "The blocks to set. Each replaces the block with its key and leaves every other block, and a new key adds its block after the others. An empty list with nothing to remove clears every block." },
    remove: { type: "array", items: line("The key of a block to take away."), description: "The keys of the blocks to take away." }
  },
  required: ["blocks"],
  additionalProperties: false
};
var validator2 = new Validator(progressInput, "2020-12", false);
function validateBlocks(blocks) {
  const { valid, errors } = validator2.validate({ blocks });
  if (!valid)
    throw new Invalid(`The blocks are not valid:
${errors.map((error) => `- ${error.instanceLocation}: ${error.error}`).join(`
`)}`);
  const checked = blocks.map((each) => isScripted(each) ? { key: each.key, command: each.command, interval: each.interval } : { key: each.key, markdown: each.markdown });
  const twice = checked.find((each, index) => checked.findIndex((other) => other.key === each.key) !== index);
  if (twice !== undefined)
    throw new Invalid(`Two blocks have the key ${JSON.stringify(twice.key)}, so give each its own key.`);
  return checked;
}
function keysToRemove(remove) {
  if (remove === undefined)
    return [];
  if (!Array.isArray(remove) || remove.some((each) => typeof each !== "string"))
    throw new Invalid("remove lists the keys of the blocks to take away.");
  return remove;
}
function merged3(known, given, remove, at) {
  if (given.length === 0 && remove.length === 0)
    return [];
  const setNow = given.map((each) => isScripted(each) ? { ...each, markdown: "", at } : { ...each, at });
  const kept = known.filter((each) => !remove.includes(each.key)).map((each) => setNow.find((other) => other.key === each.key) ?? each);
  return [...kept, ...setNow.filter((each) => !kept.some((other) => other.key === each.key))];
}
var progressFolder = (store) => `${store.folder}/progress`;
function progressPath(store, session) {
  return `${progressFolder(store)}/${session}.json`;
}
function parseProgress(session, text) {
  const stored = JSON.parse(text);
  if (!isObject2(stored) || stored["session"] !== session || typeof stored["at"] !== "string")
    throw new Error(`it does not hold the progress of the session ${session}`);
  const fileAt = stored["at"];
  const given = (Array.isArray(stored["blocks"]) ? stored["blocks"] : []).filter((each) => isObject2(each) && typeof each["markdown"] === "string");
  const blocks = validateBlocks(given.map((each) => typeof each["command"] === "string" ? { key: each["key"], command: each["command"], interval: each["interval"] } : { key: each["key"], markdown: each["markdown"] }));
  return {
    session,
    blocks: blocks.map((each, index) => {
      const { at, markdown, ranAt } = given[index] ?? {};
      const stamp = typeof at === "string" ? at : fileAt;
      if (!isScripted(each))
        return { ...each, at: stamp };
      return { ...each, markdown: String(markdown), ...typeof ranAt === "string" ? { ranAt } : {}, at: stamp };
    }),
    at: fileAt
  };
}
function progressMarkdown(progress) {
  return progress.blocks.length === 0 ? "No progress is set." : progress.blocks.map((each) => each.markdown).filter((markdown) => markdown !== "").join(`

`);
}
async function storedProgress(store, session) {
  const path = progressPath(store, session);
  return await store.disk.exists(path) ? parseProgress(session, await store.disk.read(path)) : undefined;
}
async function saved(store, rename, progress) {
  const path = progressPath(store, progress.session);
  const partial = `${path}.${Math.random().toString(36).slice(2)}.tmp`;
  await store.disk.write(partial, `${JSON.stringify(progress)}
`);
  await rename(partial, path);
  return progress;
}
async function setProgress(store, rename, session, blocks, remove) {
  const given = validateBlocks(blocks);
  const removed = keysToRemove(remove);
  const known = (await storedProgress(store, validateSession(session)))?.blocks ?? [];
  const at = new Date().toISOString();
  return saved(store, rename, { session, blocks: merged3(known, given, removed, at), at });
}
async function setRun(store, rename, session, run) {
  const known = await storedProgress(store, session);
  const index = known?.blocks.findIndex((each) => each.key === run.key && each.at === run.at && isScripted(each)) ?? -1;
  if (known === undefined || index === -1)
    return;
  const at = new Date().toISOString();
  return saved(store, rename, { session, blocks: known.blocks.map((each, place) => place === index ? run : each), at });
}
function dueIn(block, now) {
  if (block.interval === "once" || block.ranAt === undefined)
    return;
  const left = Date.parse(block.ranAt) + block.interval * 1000 - now;
  return left > 0 ? left : undefined;
}
var codeSpan = (text) => {
  const fence = "`".repeat(Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length)) + 1);
  return `${fence}${text.startsWith("`") || text.endsWith("`") ? ` ${text} ` : text}${fence}`;
};
function failureOf(command, code) {
  const reason = code === 126 ? "not executable" : code === 127 ? "not found or missing dependency" : `exited unexpectedly with code ${code}`;
  return `<mark class="danger">Error</mark> Command ${codeSpan(command)} ${reason}`;
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/heard.ts
function marksIn(heard, id, start) {
  const known = heard[id];
  if (known === undefined)
    return { item: { at: start, count: 0 }, person: { at: start, count: 0 } };
  return "at" in known ? { item: known, person: known } : known;
}
function noteLines(answer) {
  return (answer.corrections ?? []).map((each) => `- ${each.target}${each.revision === answer.revision ? "" : ` (written on revision ${revisionNumber(each.revision)})`}${each.kept === undefined ? "" : ` (a kept copy from the ${each.kept.from === "sidebar" ? "Sidebar" : "browser"}, typed while the other surface changed the same note)`}: "${each.words}"`);
}
function messageOf2(item, answer, number) {
  const named = `"${item.revisions[answer.revision]?.content.title ?? current2(item).title}" (${item.id}), answer ${number}`;
  const words = answer.words === undefined ? "" : `: "${answer.words}"`;
  const withNotes = (said) => answer.corrections === undefined || answer.corrections.length === 0 ? said : [`${said}, with these notes:`, ...noteLines(answer), "Apply them as you go."].join(`
`);
  if (answer.kind === "approve")
    return withNotes(`Inbox: the user approved the proposal ${named}${words}`);
  if (answer.kind === "reject")
    return [withNotes(`Inbox: the user rejected ${item.kind === "options" ? "every option in" : `the ${item.kind}`} ${named}`), `To resubmit it, revise it with the inbox's revise tool, which reopens it for the user. Never file it again as a new item.`].join(`
`);
  if (answer.kind === "option")
    return withNotes(`Inbox: the user picked "${answer.option ?? ""}" in ${named}${words}`);
  if (answer.kind === "answer")
    return withNotes(`Inbox: the user answered ${named}${words}`);
  if (answer.kind === "acknowledge")
    return withNotes(`Inbox: the user marked the report ${named} done${words}`);
  return [`Inbox: the user requested changes to ${named}:`, ...noteLines(answer), `Revise it with the inbox's revise tool, which keeps the item open for the user.`].join(`
`);
}
function isPlainDone(answer) {
  return answer.kind === "acknowledge" && answer.words === undefined && (answer.corrections ?? []).length === 0;
}
function toldOf2(item, person, session, senders) {
  const revised = item.revisions.flatMap((revision, index) => index === 0 || revision.session === session ? [] : [{ kind: "note", file: "item", at: revision.at, text: `${senderOf2(revision, item.project, senders).title} revised "${revision.content.title}" (${item.id}) in the inbox.` }]);
  const answered = person.answers.flatMap((answer, index) => {
    if (isPlainDone(answer))
      return [];
    return [{ kind: "prompt", file: "person", at: answer.at, text: messageOf2(item, answer, index + 1) }];
  });
  const { withdrawal } = item;
  const withdrawn = withdrawal === undefined || withdrawal.by.session === session ? [] : [{ kind: "note", file: "item", at: withdrawal.at, text: `${senderOf2(withdrawal.by, item.project, senders).title} withdrew "${current2(item).title}" (${item.id}) from the inbox: ${withdrawal.words}` }];
  return [...revised, ...answered, ...withdrawn].sort((a, b) => a.at.localeCompare(b.at));
}
function isAfter(mark, told, earlier) {
  return told.at > mark.at || told.at === mark.at && earlier.filter((each) => each.file === told.file && each.at === mark.at).length >= mark.count;
}
function unheard(item, person, session, marks, senders) {
  const subscriber = item.subscribers.find((each) => each.session === session);
  if (subscriber === undefined)
    return [];
  const told = toldOf2(item, person, session, senders).filter((each) => each.at >= subscriber.since);
  return told.filter((each, index) => isAfter(marks[each.file], each, told.slice(0, index)));
}
function advanced(heard, id, told, start) {
  const marks = marksIn(heard, id, start);
  const mark = marks[told.file];
  return { ...heard, [id]: { ...marks, [told.file]: mark.at === told.at ? { at: told.at, count: mark.count + 1 } : { at: told.at, count: 1 } } };
}
function isUnheard(item, person, senders) {
  const sent = person.answers.at(-1);
  return sent !== undefined && !isPlainDone(sent) && !isFollowed(item, senders);
}
function unfollowedWarning(item) {
  return { message: `No running session follows "${current2(item).title}"`, description: "Your answer is kept with the item, and reaches its session when it resumes." };
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/board.ts
var channel = "inbox:items";
var idPrefix = "inbox:";
var followsKey = (session) => `follows.${session}`;
function labelStatusOf(item, person, deliveries, senders) {
  const status = statusOf2(item, person);
  if (status !== "open")
    return status;
  if (deliveries[item.id] !== undefined)
    return "delivered";
  return isFollowed(item, senders) ? "open" : "unfollowed";
}
function repositoryIn(item, repositories) {
  return repositories[item.project] ?? item.project;
}
function labelsOf(item, person, deliveries, senders, repositories) {
  const followers = [item.origin, ...item.subscribers].map((each) => [followsKey(each.session), ""]);
  return { kind: item.kind, status: labelStatusOf(item, person, deliveries, senders), project: repositoryIn(item, repositories), ...Object.fromEntries(followers) };
}
var keyShape = /^[a-z0-9][a-z0-9_.-]*$/;
function entryOf(each) {
  if (each.startsWith("!"))
    return [each.slice(1), undefined, true];
  const unequal = each.indexOf("!=");
  if (unequal >= 0)
    return [each.slice(0, unequal), each.slice(unequal + 2), true];
  const equals = each.indexOf("=");
  return equals < 0 ? [each, undefined, false] : [each.slice(0, equals), each.slice(equals + 1), false];
}
function wantedOf(filter) {
  const entries = Array.isArray(filter) ? filter.map(entryOf) : Object.entries(filter).map(([key, value]) => [key, value, false]);
  return entries.map(([key, value, negated]) => {
    if (!keyShape.test(key))
      throw new Error(`The label key "${key}" is not a key: a key is lowercase letters, numbers, _, ., and -, starting with a letter or number.`);
    return value === undefined ? { key, negated } : { key, values: value.split("|"), negated };
  });
}
function matches2(filter, own, root = own) {
  if (filter === undefined)
    return true;
  return wantedOf(filter).every(({ key, values, negated }) => negated !== [own[key], root[key]].some((value) => value !== undefined && (values === undefined || values.includes(value))));
}
var views = [
  { id: "needs-you", name: "Needs you", empty: "Nothing needs you." },
  { id: "reports", name: "Reports", empty: "No report waits for you." },
  { id: "session", name: "This session", empty: "Nothing this session follows is open." },
  { id: "project", name: "This project", empty: "Nothing about this project is open." },
  { id: "every", name: "Every project", empty: "Nothing is open in any project." },
  { id: "archive", name: "Archive", empty: "Nothing is archived yet." }
];
function viewOf(id) {
  const found = views.find((each) => each.id === id);
  if (found === undefined)
    throw new Error(`The inbox has no view ${id}.`);
  return found;
}
function offeredViews(here) {
  return views.filter((each) => (each.id !== "session" || here.session !== null) && (each.id !== "project" || here.repository !== null));
}
function queryOf(view, here) {
  if (view === "needs-you")
    return { channel: idPrefix, label: { status: "open", kind: "proposal|options|question" } };
  if (view === "reports")
    return { channel: idPrefix, label: { status: "open", kind: "report" } };
  if (view === "session")
    return { channel: idPrefix, label: [followsKey(here.session ?? ""), "status=open"] };
  if (view === "project")
    return { channel: idPrefix, label: { status: "open", project: here.repository ?? "" } };
  if (view === "archive")
    return { channel: idPrefix, label: ["status!=open"] };
  return { channel: idPrefix, label: { status: "open" } };
}
function inView(items, view, here, shelf) {
  const { label } = queryOf(view, here);
  const listed = items.filter((item) => matches2(label, labelsOf(item, personOf(shelf.person, item), shelf.deliveries, shelf.senders, shelf.repositories)));
  const at = (item) => closingOf(item, personOf(shelf.person, item))?.at ?? revisedAt(shelf.deliveries[item.id] ?? item);
  return view === "archive" ? listed.sort((a, b) => at(b).localeCompare(at(a))) : listed.sort((a, b) => revisedAt(b).localeCompare(revisedAt(a)));
}
function viewHolding(offered, from, id, itemsIn) {
  const holds = (view) => itemsIn(view).some((item) => item.id === id);
  if (holds(from))
    return from;
  return offered.find((each) => holds(each.id))?.id ?? from;
}
var person = "person";

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/sessions.ts
function sessionsPath(folder) {
  return `${folder}/sessions.json`;
}
function goalOf(metadata) {
  const own = metadata?.["inbox"];
  const goal = typeof own === "object" && own !== null && "goal" in own ? own.goal : undefined;
  return typeof goal === "string" ? goal : "";
}
function parseSessionsFile(text) {
  if (text === undefined)
    return;
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null || !("lease" in parsed) || !("sessions" in parsed))
      return;
    const { lease, sessions } = parsed;
    if (typeof lease !== "object" || lease === null || typeof lease.renewedAt !== "string" || typeof lease.durationMs !== "number" || typeof sessions !== "object" || sessions === null)
      return;
    return { lease, sessions };
  } catch {
    return;
  }
}
function leaseEndOf(file) {
  if (file === undefined)
    return;
  const renewed = Date.parse(file.lease.renewedAt);
  return Number.isNaN(renewed) ? undefined : renewed + file.lease.durationMs;
}
function isSynced(file, now) {
  const end = leaseEndOf(file);
  return end !== undefined && now < end;
}
function sendersIn(file, now) {
  if (file === undefined)
    return {};
  const synced = isSynced(file, now);
  return Object.fromEntries(Object.entries(file.sessions).map(([id, { title, color, isRunning }]) => [id, { title, ...color === undefined ? {} : { color }, ...isRunning === undefined || !synced && !isRunning ? {} : { isRunning } }]));
}
function goalTextsIn(file, now) {
  if (file === undefined || !isSynced(file, now))
    return {};
  return Object.fromEntries(Object.entries(file.sessions).flatMap(([id, facts]) => facts.isRunning === true && facts.goal !== undefined && facts.goal !== "" ? [[id, facts.goal]] : []));
}
function taskCountsIn(file, now) {
  if (file === undefined || !isSynced(file, now))
    return {};
  return Object.fromEntries(Object.entries(file.sessions).flatMap(([id, facts]) => facts.tasks === undefined ? [] : [[id, facts.tasks]]));
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/tasks.ts
var taskChannel = "inbox-tasks";
var states = { ready: "planned", waiting: "waiting after", claimed: "active", blocked: "waiting on you", completed: "done" };
function fieldsOf(task) {
  return task.task ?? { state: "ready", needs: [], claim: null, blocked: null, result: null, reason: null };
}
function stateOf(task) {
  return states[fieldsOf(task).state] ?? "dropped";
}
function countsOf(tasks) {
  const kept = tasks.filter((task) => stateOf(task) !== "dropped");
  return { done: kept.filter((task) => stateOf(task) === "done").length, tasks: kept.length, waitingOnYou: kept.filter((task) => stateOf(task) === "waiting on you").length };
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/tasks.ts
var leaseSeconds = 3600;
var renewMs = 20 * 60000;
function isClosed(task) {
  const state = stateOf(task);
  return state === "done" || state === "dropped";
}
function sessionOfActor(actor) {
  return actor.startsWith("person+") ? actor.slice("person+".length) : undefined;
}
function holderOf(task) {
  const { claim } = fieldsOf(task);
  return stateOf(task) === "active" && claim !== null && Date.parse(claim.until) > Date.now() ? sessionOfActor(claim.actor) : undefined;
}
function waitsOnOf(task) {
  return stateOf(task) === "waiting on you" ? task.labels["waits"] : undefined;
}
function tasksIn(mod, session = sessions.current.id) {
  return mod.state.memory.tasks[session] ?? [];
}
function taskIn(mod, id) {
  return Object.values(mod.state.memory.tasks).flat().find((each) => each.id === id);
}
function remember2(mod, session, tasks) {
  mod.state.memory.tasks = { ...mod.state.memory.tasks, [session]: [...tasks].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) };
}
async function loadTasks(mod, session = sessions.current.id) {
  const listed = [];
  for (let cursor;; ) {
    const page = await board.tasks.list({ channel: taskChannel, label: { session }, limit: 200, ...cursor === undefined ? {} : { cursor } });
    listed.push(...page.tasks);
    if (page.cursor === null || page.tasks.length === 0)
      break;
    cursor = page.cursor;
  }
  remember2(mod, session, listed);
  return listed;
}
var listed2 = new WeakMap;
function knownTasks(mod, session = sessions.current.id) {
  const known = listed2.get(mod) ?? new Map;
  listed2.set(mod, known);
  const held = known.get(session);
  if (held !== undefined)
    return held;
  const loading = loadTasks(mod, session);
  known.set(session, loading);
  loading.catch(() => known.delete(session));
  return loading;
}
function heard(mod, event) {
  if (event.type.startsWith("task.") && event.message !== undefined)
    changed(mod, event.message);
}
function changed(mod, task) {
  const session = task.labels["session"];
  if (session === undefined)
    return;
  remember2(mod, session, [...tasksIn(mod, session).filter((each) => each.id !== task.id), task]);
}
function answeredItem(mod, id) {
  const item = itemsIn(mod).find((each) => each.id === id);
  if (item === undefined)
    return;
  const person = personOf(mod.state.memory.person, item);
  return statusOf2(item, person) !== "open" || isWithAgent(item, person) ? item : undefined;
}
async function unblockAnswered(mod) {
  const answered = tasksIn(mod).filter((task) => {
    const on = waitsOnOf(task);
    return on !== undefined && answeredItem(mod, on) !== undefined;
  });
  for (const task of answered) {
    try {
      changed(mod, await board.tasks.unblock(task.id));
    } catch (error) {
      mod.log(`could not lift the wait of task ${task.id} on ${task.labels["waits"] ?? ""}, so the next load tries again: ${messageOf(error)}`);
    }
  }
}
function keepClaim(mod, claim) {
  mod.state.session.claims = { ...mod.state.session.claims, [claim.task.id]: claim };
  changed(mod, claim.task);
}
function dropClaim(mod, id) {
  mod.state.session.claims = Object.fromEntries(Object.entries(mod.state.session.claims).filter(([each]) => each !== id));
}
async function renewClaims(mod) {
  for (const claim of Object.values(mod.state.session.claims)) {
    const renewed = await board.tasks.renew(claim, leaseSeconds).catch((error) => {
      mod.log(`could not renew the claim on task ${claim.task.id}, so another session may take it once it lapses: ${messageOf(error)}`);
      return null;
    });
    if (renewed === null)
      dropClaim(mod, claim.task.id);
    else
      keepClaim(mod, renewed);
  }
}
async function tell(text, session = sessions.current) {
  await session.send({ type: await session.turn() === undefined ? Prompt : Note, text });
}
async function tellHolder(task, text) {
  const holder = holderOf(task) ?? task.labels["session"] ?? sessions.current.id;
  await tell(text, holder === sessions.current.id ? sessions.current : await sessions.get(SessionId.parse(holder)));
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/actions.ts
function author() {
  const { id, agentType } = sessions.current;
  return { session: id, ...agentType === undefined ? {} : { agent: agentType } };
}
function storeOf(mod) {
  return storeIn(mod.dataFolder, fs);
}
var held = new WeakMap;
function itemsIn(mod) {
  return held.get(mod.state) ?? [];
}
function setItems(mod, items) {
  held.set(mod.state, items);
  mod.state.memory.itemsRevision += 1;
}
function remember3(mod, items) {
  if (items.length === 0)
    return;
  const newest = new Map(itemsIn(mod).map((item) => [item.id, item]));
  const fresh = items.filter((item) => {
    const known = newest.get(item.id);
    return known === undefined || known.updatedAt <= item.updatedAt && JSON.stringify(known) !== JSON.stringify(item);
  });
  if (fresh.length === 0)
    return;
  for (const item of fresh)
    newest.set(item.id, item);
  setItems(mod, [...newest.values()]);
  count(mod);
}
function rememberPerson(mod, id, person) {
  mod.state.memory.person = { ...mod.state.memory.person, [id]: person };
  count(mod);
}
function personIn(mod, item) {
  return personOf(mod.state.memory.person, item);
}
var deliveriesKept = new WeakMap;
function deliveriesIn(mod) {
  const items = itemsIn(mod);
  const kept = deliveriesKept.get(items);
  if (kept !== undefined)
    return kept;
  const deliveries = deliveriesOf(items);
  deliveriesKept.set(items, deliveries);
  return deliveries;
}
function senderIn(mod, item, author) {
  return senderOf2(author, item.project, mod.state.memory.senders);
}
async function learnRepositories(mod) {
  const saved = await savedRepositories(storeOf(mod));
  if (Object.entries(saved).some(([project, repository]) => mod.state.memory.repositories[project] !== repository))
    mod.state.memory.repositories = { ...mod.state.memory.repositories, ...saved };
  const { project } = sessions.current;
  if (mod.state.memory.repositories[project] !== undefined)
    return count(mod);
  const repository = await repositoryOf(process.run, project, (line) => mod.log(line));
  mod.state.memory.repositories = { ...mod.state.memory.repositories, [project]: repository };
  count(mod);
}
async function setGoal(mod, text) {
  await sessions.current.update({ metadata: { goal: text } });
}
var sessionsFiles = new WeakMap;
async function learnSessions(mod) {
  try {
    applySessions(mod, parseSessionsFile(await readIfStored(fs, sessionsPath(mod.dataFolder))));
  } catch (error) {
    mod.log(`could not read sessions.json, so items keep the session titles and running states read before: ${messageOf(error)}`);
  }
}
function applySessions(mod, file) {
  sessionsFiles.get(mod)?.expiry?.stop();
  const now = Date.now();
  const end = leaseEndOf(file);
  const expiry = end !== undefined && end > now ? mod.after(Math.max(1, end - now), () => applySessions(mod, file)) : undefined;
  sessionsFiles.set(mod, { file, expiry });
  const { memory } = mod.state;
  const senders = sendersIn(file, now);
  if (JSON.stringify(senders) !== JSON.stringify(memory.senders))
    memory.senders = senders;
  const goalTexts = goalTextsIn(file, now);
  if (JSON.stringify(goalTexts) !== JSON.stringify(memory.goalTexts))
    memory.goalTexts = goalTexts;
  const taskCounts = taskCountsIn(file, now);
  if (JSON.stringify(taskCounts) !== JSON.stringify(memory.taskCounts))
    memory.taskCounts = taskCounts;
  count(mod);
}
var surfaced = new WeakMap;
function hasSurfaces(mod) {
  const known = surfaced.get(mod);
  if (known !== undefined)
    return known;
  const read = sessions.current.surfaces().then((shown) => shown.length > 0, (error) => {
    mod.log(`could not read which Claude apps show this session, so it files none of the user's words, refuses no stop, and never starts the inbox program: ${messageOf(error)}`);
    return false;
  });
  surfaced.set(mod, read);
  return read;
}
var readers = new WeakMap;
function readerIn(mod) {
  const known = readers.get(mod);
  if (known !== undefined)
    return known;
  const reader = readerOf(storeOf(mod));
  readers.set(mod, reader);
  return reader;
}
async function remembered(mod, fresh) {
  remember3(mod, fresh.items);
  if (fresh.gone.items.length > 0)
    setItems(mod, itemsIn(mod).filter((item) => !fresh.gone.items.includes(item.id)));
  const known = mod.state.memory.person;
  const changedPerson = Object.entries(fresh.person).filter(([id, each]) => JSON.stringify(known[id]) !== JSON.stringify(each));
  if (changedPerson.length > 0 || fresh.gone.person.length > 0)
    mod.state.memory.person = Object.fromEntries(Object.entries({ ...mod.state.memory.person, ...fresh.person }).filter(([id]) => !fresh.gone.person.includes(id)));
  count(mod);
  await learnRepositories(mod);
  for (const line of fresh.skipped)
    mod.log(`skipped ${line}`);
  deliver(mod);
  unblockAnswered(mod);
}
function rememberProgress(mod, progress) {
  const known = mod.state.memory.progress;
  if (progress.session !== sessions.current.id || known?.session === progress.session && known.at > progress.at)
    return;
  mod.state.memory.progress = progress;
  runScripts(mod, progress);
}
var rename = (from, to) => ran(["mv", "-f", from, to]);
var progressWrites = new WeakMap;
function writingProgress(mod, write) {
  const next = (progressWrites.get(mod) ?? Promise.resolve()).catch(() => {
    return;
  }).then(write);
  progressWrites.set(mod, next);
  return next;
}
async function recorded(mod, session, run) {
  const progress = await writingProgress(mod, () => setRun(storeOf(mod), rename, session, run));
  if (progress !== undefined)
    rememberProgress(mod, progress);
}
var scripts = new WeakMap;
function runScripts(mod, progress) {
  const running = scripts.get(mod) ?? new Map;
  scripts.set(mod, running);
  const set = progress.blocks.filter((each) => isScripted(each));
  for (const [key, script] of running) {
    if (set.some((each) => each.key === key && each.at === script.at))
      continue;
    script.stop();
    running.delete(key);
  }
  for (const block of set)
    if (running.get(block.key)?.at !== block.at)
      running.set(block.key, scheduled(mod, progress.session, block));
}
function scheduled(mod, session, block) {
  let isRunning = false;
  const timers = [];
  const run = async () => {
    if (isRunning)
      return;
    isRunning = true;
    try {
      const markdown = await printed(block.command);
      await recorded(mod, session, { ...block, markdown, ranAt: new Date().toISOString() });
    } catch (error) {
      mod.log(`could not run the ${block.key} progress block's command ${JSON.stringify(block.command)}: ${messageOf(error)}`);
    } finally {
      isRunning = false;
    }
  };
  const repeat = () => {
    if (block.interval !== "once")
      timers.push(mod.every(block.interval * 1000, run));
  };
  const due = dueIn(block, Date.now());
  if (due === undefined) {
    (block.markdown === "" ? Promise.resolve() : recorded(mod, session, { ...block, markdown: "" })).then(run);
    repeat();
  } else {
    timers.push(mod.after(due, () => {
      repeat();
      return run();
    }));
  }
  return { at: block.at, stop: () => timers.forEach((timer) => timer.stop()) };
}
async function printed(command) {
  const child = process.spawn(["/bin/sh", "-c", command]);
  let stdout = "";
  for await (const piece of child)
    if (piece.stream === "stdout")
      stdout += piece.text;
  const { code } = await child.result;
  return code === 0 ? stdout.trimEnd() : failureOf(command, code ?? 1);
}
async function loadProgress(mod, session) {
  try {
    const progress = await storedProgress(storeOf(mod), session);
    if (progress !== undefined)
      rememberProgress(mod, progress);
  } catch (error) {
    mod.log(`could not read progress/${session}.json, so the inbox keeps the progress it read before: ${messageOf(error)}`);
  }
}
var progressWatches = new WeakMap;
function followProgress(mod) {
  const session = sessions.current.id;
  const path = progressPath(storeOf(mod), session);
  const followed = progressWatches.get(mod);
  if (followed?.path !== path) {
    followed?.watch.remove();
    progressWatches.set(mod, { path, watch: fs.onChange({ path }, () => loadProgress(mod, session)) });
  }
  return loadProgress(mod, session);
}
function loadOwnTasks(mod) {
  return knownTasks(mod).catch((error) => mod.log(`could not list this session's tasks, so the inbox keeps the ones read before: ${messageOf(error)}`));
}
async function load(mod) {
  await Promise.all([readerIn(mod).read().then((fresh) => remembered(mod, fresh)), loadOwnTasks(mod)]);
}
async function loadAll(mod) {
  await Promise.all([readerIn(mod).readAll().then((fresh) => remembered(mod, fresh)), followProgress(mod), loadOwnTasks(mod)]);
}
function goalTextIn(mod, session = sessions.current.id) {
  const own = session === sessions.current.id ? goalOf(sessions.current.metadata) : "";
  return (own === "" ? mod.state.memory.goalTexts[session] ?? "" : own).trim();
}
async function ran(argv) {
  const done = await process.run(argv);
  if (done.exitCode !== 0)
    throw new Error(`${argv.join(" ")} exited ${done.exitCode}: ${done.stderr.trim()}`);
}
function hereIn(mod) {
  const { id, project } = sessions.current;
  return { session: id, repository: mod.state.memory.repositories[project] ?? project };
}
var viewsKept = new WeakMap;
function viewed(mod, view = mod.state.session.view) {
  const items = itemsIn(mod);
  const { person, senders, repositories } = mod.state.memory;
  const here = hereIn(mod);
  const known = viewsKept.get(items);
  const kept = known !== undefined && known.person === person && known.senders === senders && known.repositories === repositories ? known : { person, senders, repositories, views: new Map };
  viewsKept.set(items, kept);
  const key = `${view} ${here.session} ${here.repository}`;
  const found = kept.views.get(key);
  if (found !== undefined)
    return found;
  const listed = inView(items, view, here, { person, deliveries: deliveriesIn(mod), senders, repositories });
  kept.views.set(key, listed);
  return listed;
}
function listedIn(mod) {
  return ofKind(viewed(mod), mod.state.session.kind);
}
function count(mod) {
  const listed = [...viewed(mod, "needs-you"), ...viewed(mod, "reports")];
  const { marks } = mod.state.memory;
  const unread = listed.filter((item) => isUnread(item, personIn(mod, item))).length + marks.length;
  const total = listed.length + marks.length;
  const known = mod.state.memory.inboxCount;
  if (known.listed !== total || known.unread !== unread)
    mod.state.memory.inboxCount = { listed: total, unread };
}
function shownIn(mod) {
  const { viewing } = mod.state.session;
  return viewing === null ? undefined : itemsIn(mod).find((item) => item.id === viewing);
}
function widenTo(mod, id) {
  mod.state.session.view = viewHolding(offeredViews(hereIn(mod)), mod.state.session.view, id, (view) => viewed(mod, view));
}
async function create(mod, title, build, check) {
  const item = await createItem(storeOf(mod), title, build, check);
  remember3(mod, [item]);
  return item;
}
async function change(mod, id, update, check) {
  const item = await updateItem(storeOf(mod), id, update, check);
  remember3(mod, [item]);
  return item;
}
function find(mod, id) {
  const item = itemsIn(mod).find((each) => each.id === id);
  if (item === undefined)
    throw new Error(`The inbox has nothing with the id ${id}. Call read with no id to list what is open.`);
  return item;
}
var deliveryStarts = new WeakMap;
var delivering = new WeakMap;
async function startDelivery(mod) {
  deliveryStarts.set(mod, await deliveryStart(storeOf(mod)));
}
function nextUnheard(mod, id, start) {
  const item = itemsIn(mod).find((each) => each.id === id);
  if (item === undefined)
    return;
  return unheard(item, personIn(mod, item), sessions.current.id, marksIn(mod.state.session.heard, id, start), mod.state.memory.senders)[0];
}
async function deliverItem(mod, id, sending) {
  const start = deliveryStarts.get(mod);
  if (sending.has(id) || start === undefined)
    return;
  sending.add(id);
  try {
    for (let told = nextUnheard(mod, id, start);told !== undefined; told = nextUnheard(mod, id, start)) {
      const sentTo = sessions.current.id;
      await sessions.current.send({ type: told.kind === "prompt" ? Prompt : Note, text: told.text });
      if (sessions.current.id !== sentTo)
        return;
      mod.state.session.heard = advanced(mod.state.session.heard, id, told, start);
    }
  } catch (error) {
    mod.log(`could not deliver ${id}, so the next load tries again: ${messageOf(error)}`);
  } finally {
    sending.delete(id);
  }
}
async function deliver(mod) {
  const sending = delivering.get(mod) ?? new Set;
  delivering.set(mod, sending);
  await Promise.all(itemsIn(mod).map((item) => deliverItem(mod, item.id, sending)));
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/tree.ts
function letter(index) {
  const own = String.fromCharCode(65 + index % 26);
  return index < 26 ? own : `${letter(Math.floor(index / 26) - 1)}${own}`;
}
function numberUnder(parent, index) {
  if (parent === "")
    return `${index + 1}`;
  return /\d$/.test(parent) ? `${parent}${letter(index)}` : `${parent}${index + 1}`;
}
function problems(list, parentPath, parentNumber, offset = 0, part = "p") {
  return list.map((problem, index) => ({
    type: "problem",
    path: parentPath === "" ? `${part}${index}` : `${parentPath}.${part}${index}`,
    number: numberUnder(parentNumber, offset + index),
    problem
  }));
}
var openPart = "u";
var changePart = "c";
function childrenOf(node) {
  if (node.type === "change")
    return [];
  if (node.type === "problem") {
    const { solution, problems: nested = [] } = node.problem;
    return [
      ...solution === undefined ? [] : [{ type: "solution", path: `${node.path}.s`, number: node.number, label: "Solution", solution }],
      ...problems(nested, node.path, node.number, solution?.problems?.length ?? 0)
    ];
  }
  return problems(node.solution.problems ?? [], node.path, node.number);
}
function rootsOf(content) {
  if (content.kind === "question")
    return [];
  if (content.kind === "proposal")
    return problems(content.problems, "", "");
  if (content.kind === "options")
    return content.options.map((solution, index) => ({ type: "solution", path: `o${index}`, number: `${index + 1}`, label: "Option", solution }));
  return [
    ...content.changes.map((change, index) => ({ type: "change", path: `${changePart}${index}`, number: `${index + 1}`, change })),
    ...problems(content.open ?? [], "", "", 0, openPart)
  ];
}
function ideasOf2(node) {
  if (node.type === "change")
    return [];
  return node.type === "problem" ? node.problem.ideas : node.solution.ideas;
}
function evidenceOf(node) {
  return node.type === "change" ? node.change.evidence : [];
}
function ideaPath(parent, index) {
  return `${parent}.i${index}`;
}
function drawingPath(idea) {
  return `${idea}.d`;
}
var evidencePart = "e";
function evidencePath(node) {
  return `${node}.${evidencePart}`;
}
function startsFolded(path) {
  const parts = path.split(".");
  const last = parts.at(-1) ?? "";
  return last === evidencePart || parts.length > 1 && last.startsWith("p");
}
var unrevised = { changed: new Set, removed: new Map, was: new Map };
var wordsOf3 = (text) => new Set(text.toLowerCase().match(/[a-z0-9']+/g) ?? []);
function isSimilar(was, now) {
  const before = wordsOf3(was);
  const after = wordsOf3(now);
  const shared = [...before].filter((word) => after.has(word)).length;
  return shared * 2 >= Math.max(before.size, after.size);
}
function align(was, now, keyOf) {
  const a = was.map(keyOf);
  const b = now.map(keyOf);
  const longest = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  const at = (i, j) => longest[i]?.[j] ?? 0;
  for (let i = a.length - 1;i >= 0; i -= 1)
    for (let j = b.length - 1;j >= 0; j -= 1)
      (longest[i] ?? [])[j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const pairs = [];
  const added = [];
  const removed = [];
  let gapWas = [];
  let gapNow = [];
  let i = 0;
  let j = 0;
  const closeGap = () => {
    const edited = Math.min(gapWas.length, gapNow.length);
    for (let k = 0;k < edited; k += 1) {
      const o = gapWas[k] ?? 0;
      const n = gapNow[k] ?? 0;
      if (isSimilar(a[o] ?? "", b[n] ?? ""))
        pairs.push([o, n]);
      else {
        removed.push([o, n]);
        added.push(n);
      }
    }
    removed.push(...gapWas.slice(edited).map((o) => [o, j]));
    added.push(...gapNow.slice(edited));
    gapWas = [];
    gapNow = [];
  };
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      closeGap();
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if (at(i + 1, j) >= at(i, j + 1))
      gapWas.push(i++);
    else
      gapNow.push(j++);
  }
  while (i < a.length)
    gapWas.push(i++);
  while (j < b.length)
    gapNow.push(j++);
  closeGap();
  return { pairs, added, removed };
}
var under = (parent, part) => parent === "" ? part : `${parent}.${part}`;
function revisedSince(before, now) {
  if (before === undefined)
    return unrevised;
  const changed = new Set;
  const removed = new Map;
  const was = new Map;
  const remove = (oldPath, at) => removed.set(at, [...removed.get(at) ?? [], oldPath]);
  const words = (path, old, fresh) => {
    if (old === fresh)
      return;
    changed.add(path);
    was.set(path, old);
  };
  const ideas = (oldParent, newParent, old, fresh) => {
    const aligned = align(old, fresh, (each) => each.idea);
    for (const [o, n] of aligned.pairs) {
      const path = ideaPath(newParent, n);
      words(path, old[o]?.idea ?? "", fresh[n]?.idea ?? "");
      if (JSON.stringify(old[o]) !== JSON.stringify(fresh[n]))
        changed.add(path);
    }
    aligned.added.forEach((n) => changed.add(ideaPath(newParent, n)));
    aligned.removed.forEach(([o, at]) => remove(ideaPath(oldParent, o), ideaPath(newParent, at)));
  };
  const addNode = (node) => {
    changed.add(node.path);
    ideasOf2(node).forEach((_, n) => changed.add(ideaPath(node.path, n)));
    childrenOf(node).forEach(addNode);
  };
  const addProblem = (path, problem) => addNode({ type: "problem", path, number: "", problem });
  const addSolution = (path, solution) => addNode({ type: "solution", path, number: "", label: "Solution", solution });
  const list = (oldParent, newParent, part, old, fresh, titleOf, compare, add) => {
    const aligned = align(old, fresh, titleOf);
    for (const [o, n] of aligned.pairs) {
      const was = old[o];
      const now = fresh[n];
      if (was !== undefined && now !== undefined)
        compare(under(oldParent, `${part}${o}`), under(newParent, `${part}${n}`), was, now);
    }
    aligned.added.forEach((n) => {
      const now = fresh[n];
      if (now !== undefined)
        add(under(newParent, `${part}${n}`), now);
    });
    aligned.removed.forEach(([o, at]) => remove(under(oldParent, `${part}${o}`), under(newParent, `${part}${at}`)));
  };
  const solution = (oldPath, newPath, old, fresh) => {
    words(newPath, old.title, fresh.title);
    if (old.precedent !== fresh.precedent)
      changed.add(newPath);
    ideas(oldPath, newPath, old.ideas, fresh.ideas);
    problems(oldPath, newPath, old.problems ?? [], fresh.problems ?? []);
  };
  const problem = (oldPath, newPath, old, fresh) => {
    words(newPath, old.title, fresh.title);
    ideas(oldPath, newPath, old.ideas, fresh.ideas);
    if (old.solution !== undefined && fresh.solution !== undefined)
      solution(`${oldPath}.s`, `${newPath}.s`, old.solution, fresh.solution);
    else if (fresh.solution !== undefined)
      addSolution(`${newPath}.s`, fresh.solution);
    else if (old.solution !== undefined)
      remove(`${oldPath}.s`, `${newPath}.s`);
    problems(oldPath, newPath, old.problems ?? [], fresh.problems ?? []);
  };
  const problems = (oldParent, newParent, old, fresh) => list(oldParent, newParent, "p", old, fresh, (each) => each.title, problem, addProblem);
  words("title", before.title, now.title);
  if (before.kind === "question" && now.kind === "question")
    words("why", before.why, now.why);
  if (before.kind !== "question" && now.kind !== "question")
    words("goal", before.goal, now.goal);
  if (before.kind === "proposal" && now.kind === "proposal")
    problems("", "", before.problems, now.problems);
  if (before.kind === "options" && now.kind === "options") {
    words("problem", before.problem.title, now.problem.title);
    ideas("problem", "problem", before.problem.ideas, now.problem.ideas);
    list("", "", "o", before.options, now.options, (each) => each.title, solution, addSolution);
  }
  if (before.kind === "report" && now.kind === "report") {
    list("", "", changePart, before.changes, now.changes, (each) => each.title, (_, newPath, was, fresh) => {
      words(newPath, was.title, fresh.title);
      if (JSON.stringify(was) !== JSON.stringify(fresh))
        changed.add(newPath);
    }, (path) => void changed.add(path));
    list("", "", openPart, before.open ?? [], now.open ?? [], (each) => each.title, problem, addProblem);
  }
  return { changed, removed, was };
}
function changesInside(changed, path) {
  return [...changed].some((each) => each.startsWith(`${path}.`));
}
var isPart = (path) => /^[pou]\d/.test(path);
function isRevised({ changed, removed }) {
  return [...changed].some(isPart) || removed.size > 0;
}
function isChanged({ changed, removed }, path) {
  return changed.has(path) || changesInside(changed, path) || changesInside(removed.keys(), path);
}
function isUnchanged(revised, path) {
  return isRevised(revised) && !isChanged(revised, path);
}
function foldKey(item, path) {
  return `${item.id}:${revisionOf(item)}:${path}`;
}
var foldingPart = new RegExp(`^(?:[pou]\\d+|problem|d|${evidencePart})$`);
function folds(path) {
  return foldingPart.test(path.split(".").at(-1) ?? "");
}
function foldingOwnerOf(path) {
  const parts = path.split(".").slice(0, -1);
  while (parts.length > 0 && !foldingPart.test(parts.at(-1) ?? ""))
    parts.pop();
  return parts.join(".");
}
function opensAt(revised, path) {
  const owner = foldingOwnerOf(path);
  if (!isRevised(revised) || owner !== "" && !isChanged(revised, owner))
    return !startsFolded(path);
  return path.endsWith(".d") ? revised.changed.has(path.slice(0, -".d".length)) : isChanged(revised, path);
}
function readingOf(item, person, folds) {
  const before = person.lastRead < 0 ? undefined : item.revisions[person.lastRead]?.content;
  return { item, person, before, folds, revised: revisedSince(before, current2(item)) };
}
function isUnfolded({ item, revised, folds: saved }, path, isFoldedAtFirst = false) {
  return !folds(path) || (saved[foldKey(item, path)] ?? (!isFoldedAtFirst && opensAt(revised, path)));
}
function foldedLine({ revised, person }, path, summary) {
  return isUnchanged(revised, path) ? `${summary} · unchanged since revision ${revisionNumber(person.lastRead)}` : summary;
}
function isDrawingUnchanged({ revised }, path) {
  return isUnchanged(revised, path.slice(0, -".d".length));
}
function unseenAt({ revised }, path) {
  if (revised.changed.has(path))
    return "changed";
  return isChanged(revised, path) ? "changed inside" : undefined;
}
function rootGroups(content) {
  const roots = rootsOf(content);
  const parts = content.kind === "report" ? [changePart, openPart] : content.kind === "options" ? ["o"] : ["p"];
  return parts.map((part) => ({ part, nodes: roots.filter((node) => node.path.replace(/\d+$/, "") === part) }));
}
function isLeftOpen(node) {
  return node.path.startsWith(openPart) && !node.path.includes(".");
}
function kindOfNode(node) {
  if (node.type === "solution")
    return node.label;
  return node.type === "problem" ? "Problem" : "Change";
}
function headingOf(node) {
  return `${kindOfNode(node)} ${node.number}`;
}
function titleOf2(node) {
  if (node.type === "change")
    return node.change.title;
  return node.type === "problem" ? node.problem.title : node.solution.title;
}
function nameOf3(node) {
  return `${headingOf(node)}: ${titleOf2(node)}`;
}
function tally(node) {
  const own = ideasOf2(node);
  return childrenOf(node).map(tally).reduce((sum, each) => ({ ideas: sum.ideas + each.ideas, drawings: sum.drawings + each.drawings }), { ideas: own.length, drawings: own.filter((idea) => idea.drawing !== undefined).length });
}
function summaryOf(node) {
  const { ideas, drawings } = tally(node);
  const counts = [plural(ideas, "idea"), ...drawings === 0 ? [] : [plural(drawings, "drawing")]].join(", ");
  const children = childrenOf(node);
  const solution = children.find((child) => child.type === "solution");
  const nested = children.filter((child) => child.type === "problem").map(headingOf);
  return [...solution === undefined ? [] : [`${headingOf(solution)} · ${titleOf2(solution)}`], counts, ...nested].join(" · ");
}
var longestQuote = 60;
function quoteOf(idea) {
  const words = idea.idea.replace(/\s+/g, " ").trim();
  return `"${words.length <= longestQuote ? words : `${words.slice(0, longestQuote - 1).trimEnd()}…`}"`;
}
function titlePath(content, path) {
  if (path === "")
    return "the whole item";
  if (path === "goal")
    return wording.goal;
  if (path === "why")
    return wording.whyItMatters;
  const parts = path.split(".");
  if (content.kind === "options" && parts[0] === "problem") {
    const named = `${wording.problem}: ${content.problem.title}`;
    const idea = parts[1] === undefined ? undefined : content.problem.ideas[Number(parts[1].slice(1))];
    if (idea === undefined)
      return named;
    return parts[2] === "d" && idea.drawing !== undefined ? `${named} › ${drawingLabel(idea.drawing)}` : `${named} › ${quoteOf(idea)}`;
  }
  let nodes = rootsOf(content);
  let walked = "";
  let parent;
  for (const [index, part] of parts.entries()) {
    if (parent !== undefined && part === evidencePart)
      return `${nameOf3(parent)} › ${wording.evidence}`;
    if (parent?.type === "change" && part === "d" && parent.change.drawing !== undefined)
      return `${nameOf3(parent)} › ${drawingLabel(parent.change.drawing)}`;
    if (parent !== undefined && part.startsWith("i")) {
      const idea = ideasOf2(parent)[Number(part.slice(1))];
      if (idea === undefined)
        return nameOf3(parent);
      return parts[index + 1] === "d" && idea.drawing !== undefined ? `${nameOf3(parent)} › ${drawingLabel(idea.drawing)}` : `${nameOf3(parent)} › ${quoteOf(idea)}`;
    }
    walked = walked === "" ? part : `${walked}.${part}`;
    const node = nodes.find((each) => each.path === walked);
    if (node === undefined)
      break;
    parent = node;
    nodes = childrenOf(node);
  }
  return parent === undefined ? "the whole item" : nameOf3(parent);
}
function nodesUnder(nodes) {
  return nodes.flatMap((node) => [node, ...nodesUnder(childrenOf(node))]);
}
function ideaAt(content, nodes, path) {
  const [, parent = "", index = ""] = /^(.*)\.i(\d+)$/.exec(path) ?? [];
  const owner = nodes.find((node) => node.path === parent);
  const ideas = owner !== undefined ? ideasOf2(owner) : content.kind === "options" && parent === "problem" ? content.problem.ideas : [];
  return ideas[Number(index)];
}
function partAt(content, path) {
  const nodes = nodesUnder(rootsOf(content));
  if (/\.i\d+$/.test(path)) {
    const found = ideaAt(content, nodes, path);
    return found === undefined ? undefined : { kind: "idea", words: found.idea };
  }
  const node = nodes.find((each) => each.path === path);
  return node === undefined ? undefined : { kind: kindOfNode(node), words: titleOf2(node) };
}
function withRemoved({ before, revised }, slot, parts, removedPart) {
  const removedAt = (at) => (revised.removed.get(at) ?? []).flatMap((path) => {
    const part = before === undefined ? undefined : partAt(before, path);
    return part === undefined ? [] : [removedPart(part, path)];
  });
  return [...parts.flatMap((part, index) => [...removedAt(slot(index)), part]), ...removedAt(slot(parts.length))];
}
function hasPath(content, path) {
  if (path === "" || path === "goal" || path === "why")
    return true;
  const owner = path.endsWith(`.${evidencePart}`) || path.endsWith(".d") ? path.slice(0, path.lastIndexOf(".")) : path;
  return partAt(content, owner) !== undefined;
}
function noteOn(item, person, path) {
  if (!hasPath(current2(item), path))
    return;
  return person.notes.findLast((note) => note.path === path && note.kept === undefined && note.revision <= revisionOf(item));
}
function earlierNotes(item, person) {
  return person.notes.filter((note) => note.kept !== undefined || noteOn(item, person, note.path) !== note);
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/answers.ts
class Moved extends Error {
}

class NotOffered extends Error {
}
function isOffered(item, person, given) {
  const offered = actionsOf(item, person, { hasNext: false, isCommenting: false }).map(({ does }) => does);
  if (given.kind === "answer")
    return offered.includes("answer");
  return offered.some((does) => typeof does === "object" && does.kind === given.kind && does.option === given.option);
}
function answeredWith(item, person, seen, given) {
  const status = statusOf2(item, person);
  if (status !== "open")
    throw new Moved(`"${current2(item).title}" was ${status} while you read it.`);
  if (revisionOf(item) !== seen)
    throw new Moved(`"${current2(item).title}" was revised while you read it. Read the new revision, then answer.`);
  if (!isOffered(item, person, given))
    throw new NotOffered(given.kind === "correct" ? "Write a note before you request changes." : `"${current2(item).title}" does not offer ${given.kind}${given.option === undefined ? "" : ` "${given.option}"`}.`);
  const words = given.words?.trim();
  if (given.kind === "answer" && (words === undefined || words === ""))
    throw new NotOffered("Write an answer before you send it.");
  const { notes } = person;
  return { ...person, notes: [], lastRead: seen, answers: [...person.answers, { ...given, ...words === undefined ? {} : { words }, ...notes.length === 0 ? {} : { corrections: notes }, revision: seen, at: new Date().toISOString() }] };
}
async function answer(store, id, seen, given) {
  const item = await itemOf(store, id);
  return updatePerson(store, item, (person) => answeredWith(item, person, seen, given));
}
function stillOpen(item, person) {
  const status = statusOf2(item, person);
  if (status !== "open")
    throw new Moved(`"${current2(item).title}" was ${status} while you wrote the note.`);
  return person;
}
function withNote(item, person, path, revision, words, { base, from }) {
  if (revision > revisionOf(item))
    throw new Moved(`"${current2(item).title}" has no revision ${revisionNumber(revision)}.`);
  const said = words.trim();
  if (said.length > noteLimit)
    throw new NotOffered(`A note holds at most ${noteLimit.toLocaleString("en-US")} characters.`);
  const open = stillOpen(item, person);
  const stored = noteOn(item, open, path) ?? open.notes.findLast((note) => note.path === path && note.revision <= revision && note.kept === undefined);
  if ((stored?.version ?? 0) !== base) {
    if (said === "" || said === stored?.words)
      return open;
    return { ...open, notes: [...open.notes.filter((note) => note.path !== path || note.revision !== revision || note.kept?.from !== from), { path, revision, target: stored?.target ?? titlePath(current2(item), path), words: said, kept: { from, at: new Date().toISOString() } }] };
  }
  const others = open.notes.filter((note) => note !== stored);
  const at = hasPath(current2(item), path) ? revisionOf(item) : stored?.revision ?? revision;
  return { ...open, notes: said === "" ? others : [...others, { path, revision: at, target: at === revisionOf(item) ? titlePath(current2(item), path) : stored?.target ?? titlePath(current2(item), path), words: said, version: base + 1 }] };
}
function withoutNote(item, person, path, revision, kept) {
  return { ...person, notes: stillOpen(item, person).notes.filter((note) => note.path !== path || note.revision !== revision || note.kept?.from !== kept) };
}
async function setNote(store, item, path, revision, words, writer) {
  const fresh = await itemOf(store, item.id);
  return updatePerson(store, fresh, (person) => withNote(fresh, person, path, revision, words, writer));
}
async function dropNote(store, item, path, revision, kept) {
  const fresh = await itemOf(store, item.id);
  return updatePerson(store, fresh, (person) => withoutNote(fresh, person, path, revision, kept));
}
function readTo(person, seen) {
  return { ...person, lastRead: Math.max(person.lastRead, seen) };
}
function markRead(store, item, seen) {
  return updatePerson(store, item, (fresh) => readTo(fresh, seen));
}
function actionsOf(item, person, { hasNext, isCommenting }) {
  if (statusOf2(item, person) !== "open")
    return [];
  const content = current2(item);
  const count = person.notes.length;
  const withNotes = count === 0 ? "" : ` with ${plural(count, "note")}`;
  const request = count === 0 ? [] : [{ id: "request", label: `Request changes (${count})`, hotkey: "r", isPrimary: true, does: { kind: "correct" } }];
  const closing = content.kind === "proposal" ? [{ id: "approve", label: `Approve${withNotes}`, hotkey: "a", isPrimary: count === 0, does: { kind: "approve" } }] : content.kind === "report" ? [{ id: "done", label: `${wording.done}${withNotes}`, hotkey: "e", isPrimary: count === 0, does: { kind: "acknowledge" } }] : content.kind === "options" ? content.options.map((option, index) => ({ id: `option${index}`, label: `Pick option ${index + 1}${withNotes}`, ...index < 9 ? { hotkey: `${index + 1}` } : {}, isPrimary: false, does: { kind: "option", option: option.title } })) : [{ id: "answer", label: wording.answer, hotkey: "a", isPrimary: count === 0, does: "answer" }];
  const reject = content.kind === "report" ? [] : [{ id: "reject", label: `Reject${withNotes}`, hotkey: "x", isPrimary: false, does: { kind: "reject" } }];
  const isCommented = person.notes.some((note) => note.path === "" && note.revision === revisionOf(item));
  const comment = isCommented || isCommenting ? [] : [{ id: "comment", label: "Comment", hotkey: "m", isPrimary: false, does: "comment" }];
  const next = hasNext ? [{ id: "next", label: "Next →", hotkey: "n", isPrimary: false, does: "next" }] : [];
  return [...request, ...closing, ...reject, ...comment, ...next];
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/answers.ts
var sending = new Set;
async function answer2(mod, id, seen, given) {
  if (sending.has(id))
    return;
  sending.add(id);
  try {
    await notesWritten(mod, id);
    const item = find(mod, id);
    const next = nextAfter(listedIn(mod), item);
    const person = await answer(storeOf(mod), id, seen, given);
    rememberPerson(mod, id, person);
    if (given.kind === "correct")
      stopEditing(mod, id);
    else {
      forget(mod, id);
      if (mod.state.session.viewing === id)
        mod.state.session.viewing = next?.id ?? null;
    }
    if (!isUnheard(item, person, mod.state.memory.senders))
      return;
    const { message, description } = unfollowedWarning(item);
    mod.toast.warning(message, { description });
  } catch (error) {
    if (!(error instanceof Moved || error instanceof NotOffered))
      throw error;
    mod.toast.warning(error.message);
  } finally {
    sending.delete(id);
  }
}
async function noted(mod, id, person) {
  try {
    const stored = await person;
    rememberPerson(mod, id, stored);
    return stored;
  } catch (error) {
    if (!(error instanceof Moved) && !(error instanceof NotOffered))
      throw error;
    mod.toast.warning(error.message);
    return;
  }
}
var writersOf = new WeakMap;
function noteWriters(mod) {
  const known = writersOf.get(mod) ?? new Map;
  writersOf.set(mod, known);
  return known;
}
function noteKeyOf(item, path) {
  return `${item.id}:${path}`;
}
function openNote(mod, item, path) {
  const key = noteKeyOf(item, path);
  const stored = noteOn(item, personIn(mod, item), path);
  if (!noteWriters(mod).has(key))
    noteWriters(mod).set(key, { running: null, latest: undefined, base: stored?.version ?? 0 });
  mod.state.session.fieldText = { ...mod.state.session.fieldText, [noteInputKey(key)]: stored?.words ?? "" };
  setEditing(mod, key);
}
function keepNote(mod, item, path, words) {
  const key = noteKeyOf(item, path);
  const writer = noteWriters(mod).get(key) ?? { running: null, latest: undefined, base: noteOn(item, personIn(mod, item), path)?.version ?? 0 };
  noteWriters(mod).set(key, writer);
  writer.latest = words.slice(0, noteLimit);
  writer.running ??= drain(mod, item.id, path, writer).finally(() => writer.running = null);
  return writer.running;
}
async function drain(mod, id, path, writer) {
  const key = `${id}:${path}`;
  while (writer.latest !== undefined) {
    const words = writer.latest;
    writer.latest = undefined;
    const item = find(mod, id);
    const person = await noted(mod, id, setNote(storeOf(mod), item, path, revisionOf(item), words, { base: writer.base, from: "sidebar" }));
    if (person === undefined)
      return;
    const stored = noteOn(find(mod, id), person, path);
    const isKept = (stored?.words ?? "") !== words.trim();
    if (isKept && writer.latest !== undefined)
      continue;
    writer.base = stored?.version ?? 0;
    if (!isKept)
      continue;
    mod.state.session.fieldText = { ...mod.state.session.fieldText, [noteInputKey(key)]: stored?.words ?? "" };
    if (words.trim() !== "")
      mod.state.session.keptCopies = [...new Set([...mod.state.session.keptCopies, key])];
  }
}
function notesWritten(mod, id) {
  return Promise.all([...noteWriters(mod)].flatMap(([key, writer]) => key.startsWith(`${id}:`) && writer.running !== null ? [writer.running] : []));
}
async function dropNote2(mod, item, dropped) {
  await noted(mod, item.id, dropNote(storeOf(mod), item, dropped.path, dropped.revision, dropped.kept?.from));
}
async function markRead2(mod, item) {
  rememberPerson(mod, item.id, await markRead(storeOf(mod), item, revisionOf(item)));
}
async function view(mod, id, onScreen) {
  const left = shownIn(mod);
  mod.state.session.viewing = id;
  if (left === undefined || left.id === id)
    return;
  setEditing(mod, null);
  forgetTyped(mod, answerInputKey(left.id));
  if (onScreen)
    await markRead2(mod, left);
}
function back(mod) {
  return view(mod, null, true);
}
async function follow(mod, id) {
  widenTo(mod, id);
  await view(mod, id, true);
}
function filterKind(mod, kind) {
  mod.state.session.kind = kind;
  mod.state.session.selected = [];
}
function filterView(mod, view) {
  mod.state.session.view = view;
  mod.state.session.selected = [];
}
function selectedIn(mod) {
  const { selected } = mod.state.session;
  return listedIn(mod).filter((item) => selected.includes(item.id));
}
function toggleSelected(mod, id) {
  const kept = selectedIn(mod).map((item) => item.id);
  mod.state.session.selected = kept.includes(id) ? kept.filter((each) => each !== id) : [...kept, id];
}
function selectAll(mod, isSelected) {
  mod.state.session.selected = isSelected ? listedIn(mod).map((item) => item.id) : [];
}
function clearSelected(mod) {
  mod.state.session.selected = [];
}
async function eachSelected(mod, items, change) {
  const changed = await Promise.allSettled(items.map(async (item) => rememberPerson(mod, item.id, await change(item))));
  mod.state.session.selected = [];
  const failed = changed.flatMap((each) => each.status === "rejected" ? [each.reason] : []);
  const unexpected = failed.find((error) => !(error instanceof Moved));
  if (unexpected !== undefined)
    throw unexpected;
  if (failed.length > 0)
    mod.toast.warning(failed.map(messageOf).join(`
`));
}
function doneSelected(mod) {
  const reports = selectedIn(mod).filter((item) => item.kind === "report");
  return eachSelected(mod, reports, (item) => answer(storeOf(mod), item.id, revisionOf(item), { kind: "acknowledge" }));
}
function readSelected(mod) {
  return eachSelected(mod, selectedIn(mod), (item) => markRead(storeOf(mod), item, revisionOf(item)));
}
function noteInputKey(key) {
  return `words:${key}`;
}
function answerInputKey(id) {
  return `answer:${id}`;
}
function setEditing(mod, key) {
  mod.state.session.editing = key;
}
function isWriting(mod) {
  const { editing, typed } = mod.state.session;
  const shown = shownIn(mod);
  return editing !== null || shown !== undefined && (typed[answerInputKey(shown.id)] ?? "") !== "";
}
function setTyped(mod, inputKey, text) {
  mod.state.session.typed = { ...mod.state.session.typed, [inputKey]: text };
}
function forgetTyped(mod, inputKey) {
  if (!(inputKey in mod.state.session.typed))
    return;
  mod.state.session.typed = Object.fromEntries(Object.entries(mod.state.session.typed).filter(([key]) => key !== inputKey));
}
function stopEditing(mod, id) {
  if (mod.state.session.editing?.startsWith(`${id}:`) === true)
    setEditing(mod, null);
}
function forget(mod, id) {
  stopEditing(mod, id);
  forgetTyped(mod, answerInputKey(id));
  mod.state.session.folds = Object.fromEntries(Object.entries(mod.state.session.folds).filter(([key]) => !key.startsWith(`${id}:`)));
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/timed.ts
var slowMs = 200;
function timed(mod, name, run) {
  return (...args) => {
    const started = performance.now();
    const result = run(...args);
    const held = performance.now() - started;
    if (held > slowMs)
      mod.log(`inbox held the hooks worker ${Math.round(held)} ms in ${name}`, { level: "warning" });
    return result;
  };
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/gates.ts
var checklistTools = /^(TaskCreate|TaskUpdate|TaskList|TaskGet|TodoWrite)$/;
var checklistRefusal = "Claude Code's checklist is off in this session, because the user reads your tasks in the inbox. Keep them there: the inbox's plan tool adds tasks, its start tool takes one, finish ends it with evidence, wait waits on the user's answer, drop drops it with the reason, and read with your session id lists them.";
function heldIn(mod) {
  return tasksIn(mod).filter((task) => stateOf(task) === "active" && mod.state.session.claims[task.id] !== undefined);
}
var stops = new WeakMap;
function stopAnswer(mod, turn) {
  const held = heldIn(mod);
  const key = `${turn} ${held.map((task) => task.id).join(" ")}`;
  if (held.length === 0 || stops.get(mod) === key)
    return;
  stops.set(mod, key);
  return {
    refuse: [
      "You cannot stop yet. These tasks are still active:",
      ...held.map((task) => `- ${task.id}: ${task.text}`),
      "End each with the inbox's finish tool and its evidence, its wait tool on the inbox item you asked the user, or its drop tool with the reason.",
      "If you stop again with these left open, that stop passes and they stay open in the inbox."
    ].join(`
`)
  };
}
function taskLine(task) {
  const on = waitsOnOf(task);
  return `- ${task.id} ${stateOf(task)}${on === undefined ? "" : ` on ${on}`}: ${task.text}`;
}
function goalNote(mod) {
  const goal = goalTextIn(mod);
  const open = tasksIn(mod).filter((task) => !isClosed(task));
  if (goal === "" && open.length === 0)
    return;
  return ["Inbox: this session's goal and your open tasks.", `Goal: ${goal === "" ? "(none set)" : goal}`, ...open.length === 0 ? [] : ["Open tasks:", ...open.map(taskLine)]].join(`
`);
}
var noting = new WeakMap;
function afterNote(mod) {
  return noting.get(mod) ?? Promise.resolve();
}
function installGates(mod) {
  const noted = async () => {
    await knownTasks(mod).catch((error) => mod.log(`could not list this session's tasks, so the note shows the ones read before: ${messageOf(error)}`));
    const note = goalNote(mod);
    return note === undefined ? undefined : { note };
  };
  sessions.current.agents.beforeSessionStart(() => {
    const answer = noted();
    noting.set(mod, answer.catch(() => {
      return;
    }));
    return answer;
  });
  hasSurfaces(mod).then((isShown) => {
    if (!isShown)
      return;
    sessions.current.agents.beforeTurnEnd(timed(mod, "beforeTurnEnd", (turn) => turn.failure === undefined && turn.prompt.task === undefined ? stopAnswer(mod, turn.prompt.id) : undefined));
    sessions.current.agents.beforeToolCall({ name: checklistTools }, () => ({ refuse: checklistRefusal }));
  });
}
var waiting = new WeakMap;
function toastWaiting(mod, open, isFirstLoad = false) {
  const now = tasksIn(mod).flatMap((task) => {
    const on = waitsOnOf(task);
    const item = on === undefined ? undefined : itemsIn(mod).find((each) => each.id === on);
    return item === undefined ? [] : [{ task, item }];
  });
  const keys = new Set(now.map(({ task }) => task.id));
  const before = isFirstLoad ? keys : waiting.get(mod) ?? keys;
  waiting.set(mod, keys);
  for (const { task, item } of now) {
    if (before.has(task.id))
      continue;
    mod.toast.info(`"${task.text}" waits on you`, { description: current2(item).title, action: { label: "Open", onClick: () => void open(mod, item.id) } });
  }
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/fields.ts
function wordsIn(text, what) {
  const words = text.trim();
  if (words === "")
    throw new Error(`${what} needs words.`);
  return words;
}
async function changeGoal(mod, text) {
  const words = wordsIn(text, "A goal");
  await setGoal(mod, words);
  await tell(`Inbox: the user set this session's goal: ${JSON.stringify(words)}`, sessions.current);
}
async function correct(task, text) {
  const words = wordsIn(text, "A correction");
  await tellHolder(task, `Inbox: the user corrected task ${task.id}, "${task.text}": ${JSON.stringify(words)}`);
}
async function act(mod, action) {
  try {
    await action();
    return true;
  } catch (error) {
    mod.toast.warning(messageOf(error));
    return false;
  }
}
function isUnfolded2(mod, key) {
  return mod.state.session.unfolded.includes(key);
}
function toggleUnfolded(mod, key) {
  const { unfolded } = mod.state.session;
  mod.state.session.unfolded = unfolded.includes(key) ? unfolded.filter((each) => each !== key) : [...unfolded, key];
}
function closeField(mod) {
  const field = mod.state.session.openField;
  if (field === null)
    return;
  mod.state.session.openField = null;
  mod.state.session.typed = Object.fromEntries(Object.entries(mod.state.session.typed).filter(([key]) => key !== field && !key.startsWith(`${field}:`)));
}
async function toggleField(mod, field, focus, inputKey = field) {
  const isOpen = mod.state.session.openField === field;
  closeField(mod);
  if (isOpen)
    return;
  mod.state.session.openField = field;
  await focus(inputKey);
}
async function submitField(mod, action) {
  if (await act(mod, action))
    closeField(mod);
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/links.tsx
var itemLink = /\]\((http:\/\/127\.0\.0\.1:\d+\/items\/([^)\s/?#]+))\)/g;
function itemLinks(source) {
  if (!source.includes("/items/"))
    return [];
  return [...source.matchAll(itemLink)].map(([, href = "", id = ""]) => ({ href, id: decodeURIComponent(id) }));
}
var scheme = "inbox:";
function LinkedBlock({ props, onOpen }) {
  const links = itemLinks(props.source);
  if (links.length === 0)
    return /* @__PURE__ */ h(props.Default, null);
  const text = links.reduce((source, { href, id }) => source.replaceAll(`](${href})`, `](${scheme}${encodeURIComponent(id)})`), props.source);
  const pressable = links.map(({ id }) => `${scheme}${encodeURIComponent(id)}`);
  return /* @__PURE__ */ h(Markdown, {
    key: `item-links:${props.source}`,
    text,
    pressableLinks: pressable,
    onLinkPress: ({ href }) => onOpen(decodeURIComponent(href.slice(scheme.length)))
  });
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/chat.tsx
var progressTool = "mcp__inbox__progress";
function markdownOf(output) {
  if (typeof output === "string")
    return output;
  return Array.isArray(output) ? output.map((each) => typeof each === "object" && each !== null && ("text" in each) && typeof each.text === "string" ? each.text : "").join("") : undefined;
}
function progressOf2(tool, output, isErrored) {
  return tool === progressTool && !isErrored ? markdownOf(output) : undefined;
}
function ProgressCard({ markdown, isTitled }) {
  const body = /* @__PURE__ */ h(Box, null, /* @__PURE__ */ h(Box, {
    width: 5,
    flexShrink: 0
  }, /* @__PURE__ */ h(Text, {
    dimColor: true
  }, "  ⎿  ")), /* @__PURE__ */ h(Box, {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: "column"
  }, /* @__PURE__ */ h(Markdown, {
    key: "progress",
    text: markdown
  })));
  if (!isTitled)
    return body;
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Text, null, /* @__PURE__ */ h(Text, {
    color: "success"
  }, "⏺"), " ", /* @__PURE__ */ h(Text, {
    bold: true
  }, "Progress")), body);
}
function ProgressCall({ tool, output, isErrored, isExpanded, Default }) {
  const progress = isExpanded === true ? undefined : progressOf2(tool, output, isErrored);
  return progress === undefined ? /* @__PURE__ */ h(Default, null) : /* @__PURE__ */ h(ProgressCard, {
    markdown: progress,
    isTitled: true
  });
}
function ProgressResult({ tool, output, isErrored, isExpanded, Default }) {
  return isExpanded !== true && progressOf2(tool, output, isErrored) !== undefined ? /* @__PURE__ */ h(Box, null) : /* @__PURE__ */ h(Default, null);
}
function ProgressGroup({ calls, isExpanded, Default }) {
  const progress = isExpanded ? undefined : calls.map((call) => progressOf2(call.tool, call.output, call.isErrored)).findLast((each) => each !== undefined);
  if (progress === undefined)
    return /* @__PURE__ */ h(Default, null);
  const card = /* @__PURE__ */ h(ProgressCard, {
    markdown: progress,
    isTitled: true
  });
  if (calls.every((call) => call.tool === progressTool))
    return card;
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Default, null), card);
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/views/file.tsx
var fileView = {
  id: "file",
  title: "File",
  render: (mod) => {
    const shown = mod.state.session.file;
    if (shown === null)
      return /* @__PURE__ */ h(Text, {
        dimColor: true
      }, "Press a file in an inbox item to see it here.");
    const { project, path, view } = shown;
    return /* @__PURE__ */ h(Box, {
      flexDirection: "column",
      gap: 1
    }, /* @__PURE__ */ h(Box, {
      flexDirection: "column"
    }, /* @__PURE__ */ h(Text, {
      bold: true
    }, path), /* @__PURE__ */ h(Text, {
      dimColor: true
    }, whereLine(project, view.status === "read" && view.isDiff))), view.status === "failed" ? /* @__PURE__ */ h(Text, {
      color: "error",
      wrap: "wrap"
    }, view.error) : /* @__PURE__ */ h(Code, {
      key: `file:${project}:${path}`,
      source: view.text,
      path,
      ...view.isDiff ? { format: "diff" } : { startLine: 1 }
    }));
  }
};
async function viewOf2(project, path, diff) {
  if (diff !== undefined)
    return { status: "read", text: diff, isDiff: true };
  try {
    return { status: "read", text: await fs.read(`${project}/${path}`), isDiff: false };
  } catch (error) {
    return { status: "failed", error: `${path} could not be read: ${messageOf(error)}` };
  }
}
async function showFile(mod, shownIn, project, path, diff) {
  mod.state.session.file = { project, path, view: await viewOf2(project, path, diff) };
  await shownIn.open({ focus: true });
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/marks.ts
var markKind = "jordan";
function fieldsOf2(task) {
  return task.task;
}
function isMark(task) {
  const fields = fieldsOf2(task);
  return fields?.state === "blocked" && fields.blocked?.kind === markKind && fields.for === person;
}
var postOf = (message) => ({ text: message.text, by: message.author.name, at: message.createdAt });
function markOf(thread) {
  const { message, replies } = thread;
  const latest = replies.at(-1);
  const owner = message.labels["owner"];
  const byOwner = [message, ...replies].find((each) => each.by.profile === owner);
  return {
    id: message.id,
    channel: message.channel,
    owner,
    ownerName: (byOwner ?? message).author.name,
    question: fieldsOf2(message)?.blocked?.reason ?? "",
    at: (latest ?? message).createdAt,
    first: postOf(message),
    earlier: Math.max(replies.length - 1, 0),
    latest: latest === undefined ? undefined : postOf(latest)
  };
}
function newestFirst(marks) {
  return [...marks].sort((a, b) => b.at.localeCompare(a.at));
}
async function marksOf(board) {
  const blocked = [];
  for (let cursor;; ) {
    const page = await board.tasksList({ state: "blocked", for: person, limit: 200, ...cursor === undefined ? {} : { cursor } });
    blocked.push(...page.tasks);
    if (page.cursor === null || page.tasks.length === 0)
      break;
    cursor = page.cursor;
  }
  const marks = await Promise.all(blocked.filter(isMark).map(async (task) => markOf(await board.thread(task.id))));
  return newestFirst(marks);
}
async function marksAfter(marks, event, read) {
  const { message } = event;
  if (message === undefined)
    return;
  const id = message.thread;
  const others = marks.filter((mark) => mark.id !== id);
  const isTask = event.type.startsWith("task.");
  if (isTask && isMark(message))
    return newestFirst([...others, markOf(await read(id))]);
  if (others.length === marks.length)
    return;
  if (isTask)
    return others;
  return newestFirst([...others, markOf(await read(id))]);
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/marks.ts
var cmodBoard = {
  tasksList: (query) => board.tasks.list(query),
  thread: (id) => board.thread(id)
};
async function inboxProgram() {
  const [found] = await providers("inbox/Inbox");
  if (found === undefined)
    throw new Error("The inbox program is not running on this computer, and it posts your answer to the Board as you. cmod starts it with the inbox mod.");
  return found;
}
function marksIn2(mod) {
  return mod.state.memory.marks;
}
function keep(mod, marks) {
  mod.state.memory.marks = newestFirst(marks);
  count(mod);
}
async function loadMarks(mod) {
  keep(mod, await marksOf(cmodBoard));
}
async function heardMark(mod, event) {
  const after = await marksAfter(marksIn2(mod), event, (id) => board.thread(id));
  if (after !== undefined)
    keep(mod, after);
}
async function sendMark(mod, mark, text) {
  keep(mod, marksIn2(mod).filter((each) => each.id !== mark.id));
  try {
    await (await inboxProgram()).answerMark(mark.id, text);
  } catch (error) {
    keep(mod, [...marksIn2(mod).filter((each) => each.id !== mark.id), mark]);
    mod.toast.error("Your answer did not reach the thread", { description: messageOf(error) });
  }
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/components/chip.tsx
var tones = {
  label: { color: "inverseText", backgroundColor: "inactive" },
  folded: { color: "text", backgroundColor: "subtle" },
  unseen: { color: "inverseText", backgroundColor: "warning" }
};
function chip(label, tone) {
  return /* @__PURE__ */ h(Text, {
    bold: true,
    ...tones[tone]
  }, ` ${label} `);
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/components/drawing.tsx
var changeColors = { add: "success", edit: "text", remove: "error" };
function stats(diffs) {
  if (diffs.length === 0)
    return [];
  const totals = statsOf(diffs);
  return [
    /* @__PURE__ */ h(Text, null, /* @__PURE__ */ h(Text, {
      color: "success"
    }, `+${totals.added}`), /* @__PURE__ */ h(Text, null, " "), /* @__PURE__ */ h(Text, {
      color: "error"
    }, `−${totals.removed}`))
  ];
}
function counted(changes) {
  return changeCounts(changes).map(({ change, count }) => /* @__PURE__ */ h(Text, {
    color: changeColors[change]
  }, `${count} ${changeWords[change]}`));
}
function opener(key, path, onPress) {
  return /* @__PURE__ */ h(Button, {
    plain: true,
    key,
    onPress
  }, /* @__PURE__ */ h(Text, {
    color: "suggestion"
  }, path));
}
function drawingSubject(drawing, project, keyPrefix, onFile) {
  if (drawing.kind === "files") {
    const diffs = drawing.files.flatMap((file) => file.diff === undefined ? [] : [file.diff]);
    return [/* @__PURE__ */ h(Text, null, projectName(project)), ...counted(drawing.files.map((file) => file.change)), ...stats(diffs)];
  }
  if (drawing.kind === "api")
    return [opener(`${keyPrefix}open`, drawing.path, () => onFile(drawing.path, undefined)), ...counted(drawing.changes.map((change) => change.change))];
  if (drawing.kind === "diff")
    return [opener(`${keyPrefix}open`, drawing.path, () => onFile(drawing.path, undefined)), /* @__PURE__ */ h(Text, {
      dimColor: true
    }, lineRange(drawing)), ...stats([diffOf(drawing)])];
  if (drawing.kind === "table")
    return [/* @__PURE__ */ h(Text, null, drawing.table), ...counted(drawing.columns.map((column) => column.change))];
  if (drawing.kind === "diagram")
    return [/* @__PURE__ */ h(Text, null, diagramKindOf(drawing))];
  if (drawing.kind === "page")
    return [/* @__PURE__ */ h(Text, null, drawing.title)];
  return [/* @__PURE__ */ h(Text, {
    dimColor: true
  }, drawing.language)];
}
function flowRows(mermaid) {
  const graph = parseMermaid(mermaid);
  const rows = [];
  const seen = new Set;
  const label = (id) => graph.nodes.get(id)?.label ?? id;
  const visit = (id, lead, rest) => {
    seen.add(id);
    rows.push({ prefix: lead, text: label(id) });
    const edges = graph.edges.filter((edge) => edge.source === id);
    edges.forEach((edge, index) => {
      const isBranch = edges.length > 1;
      const isLast = index === edges.length - 1;
      const head = isBranch ? `${rest}${isLast ? "└─ " : "├─ "}` : rest;
      const body = isBranch ? `${rest}${isLast ? "   " : "│  "}` : rest;
      const said = edge.label?.trim() ?? "";
      if (said !== "")
        rows.push({ prefix: head, text: isBranch ? said : `│ ${said}` });
      const at = said === "" ? head : body;
      if (seen.has(edge.target))
        return void rows.push({ prefix: at, text: `→ ${label(edge.target)}, above` });
      rows.push({ prefix: at, text: "▼" });
      visit(edge.target, body, body);
    });
  };
  const targets = new Set(graph.edges.map((edge) => edge.target));
  const starts = [...graph.nodes.keys()].filter((id) => !targets.has(id));
  for (const id of [...starts, ...graph.nodes.keys()]) {
    if (seen.has(id))
      continue;
    if (rows.length > 0)
      rows.push({ prefix: "", text: "" });
    visit(id, "", "");
  }
  return rows;
}
function sequenceRows(lines) {
  const diagram = parseSequenceDiagram([...lines]);
  const name = (id) => diagram.actors.find((actor) => actor.id === id)?.label ?? id;
  const depth = (index) => "  ".repeat(diagram.blocks.filter((block) => block.startIndex < index && index <= block.endIndex).length);
  const notes = (after) => diagram.notes.filter((note) => note.afterIndex === after).map((note) => ({ prefix: depth(after + 1), text: `note on ${note.actorIds.map(name).join(", ")}: ${note.text}` }));
  return [
    ...notes(-1),
    ...diagram.messages.flatMap((message, index) => [
      ...diagram.blocks.filter((block) => block.startIndex === index).map((block) => ({ prefix: depth(index), text: `${block.type} ${block.label}`.trim() })),
      ...diagram.blocks.flatMap((block) => block.dividers.filter((divider) => divider.index === index).map((divider) => ({ prefix: depth(index).slice(2), text: `${block.type === "par" ? "and" : "else"} ${divider.label}`.trim() }))),
      { prefix: depth(index), text: `${name(message.from)} ${message.lineStyle === "dashed" ? "⇢" : "→"} ${name(message.to)}: ${message.label}` },
      ...notes(index)
    ])
  ];
}
var relationArrows = {
  inheritance: ["◁──", "──▷"],
  composition: ["◆──", "──◆"],
  aggregation: ["◇──", "──◇"],
  association: ["<──", "──>"],
  dependency: ["<┄┄", "┄┄>"],
  realization: ["◁┄┄", "┄┄▷"]
};
function memberText(member) {
  const name = member.isMethod ? `${member.name}(${member.params ?? ""})` : member.name;
  return `${member.visibility === "" ? "" : `${member.visibility} `}${name}${member.type === undefined ? "" : `: ${member.type}`}`;
}
function classRows(lines) {
  const diagram = parseClassDiagram([...lines]);
  const label = (id) => diagram.classes.find((each) => each.id === id)?.label ?? id;
  return [
    ...diagram.classes.flatMap((each) => [
      { prefix: "", text: each.annotation === undefined ? each.label : `${each.label}  <<${each.annotation}>>` },
      ...[...each.attributes, ...each.methods].map((member) => ({ prefix: "  ", text: memberText(member) }))
    ]),
    ...diagram.relationships.map((relation) => {
      const ends = [relation.fromCardinality, relation.toCardinality].map((each) => each === undefined ? "" : ` ${each}`);
      return { prefix: "", text: `${label(relation.from)}${ends[0]} ${relationArrows[relation.type][relation.markerAt === "from" ? 0 : 1]}${ends[1]} ${label(relation.to)}${relation.label === undefined ? "" : `: ${relation.label}`}` };
    })
  ];
}
var cardinalityWords = { one: "one", "zero-one": "zero or one", many: "one or more", "zero-many": "zero or more" };
function entityRows(lines) {
  const diagram = parseErDiagram([...lines]);
  const label = (id) => diagram.entities.find((each) => each.id === id)?.label ?? id;
  return [
    ...diagram.entities.flatMap((entity) => [
      { prefix: "", text: entity.label },
      ...entity.attributes.map((attribute) => ({ prefix: "  ", text: [`${attribute.name}: ${attribute.type}`, ...attribute.keys, ...attribute.comment === undefined ? [] : [attribute.comment]].join("  ") }))
    ]),
    ...diagram.relationships.map((relation) => ({ prefix: "", text: `${label(relation.entity1)} ${relation.label} ${label(relation.entity2)}, ${cardinalityWords[relation.cardinality1]} to ${cardinalityWords[relation.cardinality2]}` }))
  ];
}
function outlineRows(mermaid) {
  const lines = mermaid.split(`
`).map((line) => line.trim()).filter((line) => line !== "" && !line.startsWith("%%"));
  const header = lines[0]?.toLowerCase() ?? "";
  const source = lines.map((line) => ({ prefix: "", text: line }));
  try {
    if (header === "sequencediagram")
      return sequenceRows(lines);
    if (header === "classdiagram")
      return classRows(lines);
    if (header === "erdiagram")
      return entityRows(lines);
    if (/^(graph|flowchart|statediagram)/.test(header))
      return flowRows(mermaid);
    return source;
  } catch {
    return source;
  }
}
function widthOf(text) {
  return Math.max(0, ...text.split(`
`).map((line) => [...line].length));
}
function Diagram({ mermaid, drawn, columns, keyPrefix }) {
  if (widthOf(drawn) <= columns)
    return /* @__PURE__ */ h(Lines, {
      text: drawn,
      keyPrefix
    });
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    key: keyPrefix
  }, outlineRows(mermaid).map((row, index) => /* @__PURE__ */ h(Box, {
    key: `${keyPrefix}r${index}`
  }, /* @__PURE__ */ h(Text, null, row.prefix), /* @__PURE__ */ h(Box, {
    flexShrink: 1
  }, /* @__PURE__ */ h(Text, {
    wrap: "wrap"
  }, row.text === "" ? " " : row.text)))));
}
function Lines({ text, keyPrefix }) {
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    key: keyPrefix
  }, text.split(`
`).map((line, index) => /* @__PURE__ */ h(Text, {
    key: `${keyPrefix}l${index}`,
    wrap: "truncate-end"
  }, line === "" ? " " : line)));
}
var markColors = { "+": "success", "-": "error", " ": undefined };
function Marked({ rows, keyPrefix, onFile }) {
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    key: keyPrefix
  }, rows.map(({ mark, line, path, diff }, index) => {
    const color = markColors[mark];
    const text = /* @__PURE__ */ h(Text, {
      wrap: "wrap",
      ...color === undefined ? {} : { color }
    }, `${mark} ${line}`);
    return path === undefined ? /* @__PURE__ */ h(Box, {
      key: `${keyPrefix}r${index}`
    }, text) : /* @__PURE__ */ h(Button, {
      plain: true,
      key: `${keyPrefix}open:${path}`,
      onPress: () => onFile(path, diff)
    }, text);
  }));
}
function DrawingView({ drawing, columns, keyPrefix, onFile }) {
  if (drawing.kind === "files" || drawing.kind === "api")
    return /* @__PURE__ */ h(Marked, {
      rows: treeOf(drawing),
      keyPrefix,
      onFile
    });
  if (drawing.kind === "diff")
    return /* @__PURE__ */ h(Code, {
      key: keyPrefix,
      source: diffOf(drawing),
      path: drawing.path,
      format: "diff"
    });
  if (drawing.kind === "table")
    return /* @__PURE__ */ h(Code, {
      key: keyPrefix,
      source: diffOf(drawing),
      language: "typescript",
      format: "diff"
    });
  if (drawing.kind === "diagram")
    return /* @__PURE__ */ h(Diagram, {
      mermaid: drawing.mermaid,
      drawn: drawing.drawn,
      columns,
      keyPrefix
    });
  if (drawing.kind === "page")
    return /* @__PURE__ */ h(Text, {
      dimColor: true
    }, `${drawing.title}: press o to try it in the browser.`);
  if (drawing.language === "diff")
    return /* @__PURE__ */ h(Marked, {
      rows: diffRowsOf(drawing.code),
      keyPrefix,
      onFile
    });
  return /* @__PURE__ */ h(Code, {
    key: keyPrefix,
    source: drawing.code,
    language: drawing.language
  });
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/components/item.tsx
var frameColumns = 10;
var noteRoom = 3;
function keyOf(item, path) {
  return `${item.id}:${path}`;
}
function toggleFold(shared, path, startsFolded = false) {
  shared.mod.state.session.folds = { ...shared.mod.state.session.folds, [foldKey(shared.item, path)]: !isUnfolded(shared, path, startsFolded) };
}
async function toggleNote(shared, path) {
  const key = keyOf(shared.item, path);
  if (shared.mod.state.session.editing === key)
    return setEditing(shared.mod, null);
  openNote(shared.mod, shared.item, path);
  await shared.focus(noteInputKey(key));
}
function NoteReveal({ shared, noteKey, right = 0 }) {
  return /* @__PURE__ */ h(Box, {
    position: "absolute",
    right,
    top: 0,
    display: "none",
    hover: { display: "flex" }
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: `note:${noteKey}`,
    onPress: () => toggleNote(shared, noteKey.slice(shared.item.id.length + 1))
  }, /* @__PURE__ */ h(Text, {
    color: "suggestion"
  }, "✎")));
}
function Note2({ shared, path, label = wording.note }) {
  const { mod, item, person } = shared;
  const key = keyOf(item, path);
  const note = noteOn(item, person, path);
  if (mod.state.session.editing === key) {
    const inputKey = noteInputKey(key);
    const words = mod.state.session.fieldText[inputKey] ?? note?.words ?? "";
    return /* @__PURE__ */ h(Box, {
      flexDirection: "column"
    }, /* @__PURE__ */ h(Text, {
      bold: true
    }, label), mod.state.session.keptCopies.includes(key) ? /* @__PURE__ */ h(Text, {
      dimColor: true,
      wrap: "wrap"
    }, wording.keptHere) : null, /* @__PURE__ */ h(Input, {
      key: inputKey,
      placeholder: notePlaceholder(label),
      submitLabel: "done",
      rows: 4,
      value: words,
      onInput: (typed) => keepNote(mod, item, path, typed),
      onSubmit: async (typed) => {
        await keepNote(mod, item, path, typed);
        setEditing(mod, null);
      }
    }), (note?.words.length ?? 0) >= noteLimit ? /* @__PURE__ */ h(Text, {
      dimColor: true
    }, wording.noteLimitReached) : null);
  }
  if (note === undefined)
    return null;
  return /* @__PURE__ */ h(Button, {
    plain: true,
    key: `edit:${key}`,
    onPress: () => toggleNote(shared, path)
  }, /* @__PURE__ */ h(Text, {
    color: "suggestion"
  }, "✎ "), /* @__PURE__ */ h(Text, {
    italic: true
  }, note.words));
}
var sessionColors = { red: "#ff6b80", blue: "#5f87ff", green: "#5fd787", yellow: "#ffd75f", purple: "#af87ff", orange: "#ff8700", pink: "#ff87d7", cyan: "#5fd7d7" };
function sender({ title, color: named }) {
  const color = named === undefined ? undefined : sessionColors[named];
  return /* @__PURE__ */ h(Text, {
    bold: true,
    ...color === undefined ? {} : { color }
  }, title);
}
function Prose({ text, partKey }) {
  return /* @__PURE__ */ h(Markdown, {
    key: `text:${partKey}`,
    text: text.trim()
  });
}
var quoted2 = (text) => text.split(`
`).map((line) => line === "" ? ">" : `> ${line}`).join(`
`);
var callout = (kind, title, body) => quoted2(`[!${kind}] ${title}
${body}`);
var folded2 = (summary, body) => `<details><summary>${summary}</summary>

${body.trim()}

</details>`;
function Badge2({ unseen }) {
  return chip(unseen, "unseen");
}
function Mark({ shared, path }) {
  const unseen = unseenAt(shared, path);
  return unseen === undefined || unseen === "changed" && shared.revised.was.has(path) ? null : /* @__PURE__ */ h(Badge2, {
    unseen
  });
}
function RemovedPart({ part, path, shared, space }) {
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    marginTop: space,
    paddingRight: noteRoom
  }, /* @__PURE__ */ h(Markdown, {
    key: `removed:${keyOf(shared.item, path)}`,
    text: callout("WARNING", wording.removedSince, part.words)
  }));
}
function fenced2(language, code) {
  const fence = "`".repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map(([run]) => run.length + 1)));
  return `${fence}${language}
${code}
${fence}`;
}
function removedSpaced(shared, space) {
  return (part, path) => /* @__PURE__ */ h(RemovedPart, {
    part,
    path,
    shared,
    space
  });
}
function Was({ shared, path }) {
  const was = shared.revised.was.get(path);
  return was === undefined ? null : /* @__PURE__ */ h(Markdown, {
    key: `was:${keyOf(shared.item, path)}`,
    text: callout("NOTE", wording.changedSince, folded2(wording.saidBefore, was))
  });
}
function Heading2({ shared, path, label, title, summary, precedent, status }) {
  const { item } = shared;
  const key = keyOf(item, path);
  const isOpen = isUnfolded(shared, path);
  const labeled = chip(label, isOpen ? "label" : "folded");
  return /* @__PURE__ */ h(Box, {
    key: `heading:${key}`,
    flexDirection: "column",
    paddingRight: noteRoom
  }, /* @__PURE__ */ h(Box, {
    columnGap: 1,
    flexWrap: "wrap"
  }, folds(path) ? /* @__PURE__ */ h(Button, {
    plain: true,
    key: `fold:${key}`,
    hover: { inverse: true },
    onPress: () => toggleFold(shared, path)
  }, labeled) : labeled, status === undefined ? null : chip(status, "label"), /* @__PURE__ */ h(Mark, {
    shared,
    path
  })), /* @__PURE__ */ h(Text, {
    bold: true,
    underline: true,
    wrap: "wrap"
  }, title), precedent === undefined ? null : /* @__PURE__ */ h(Text, {
    dimColor: true,
    wrap: "wrap"
  }, precedentLine(precedent)), /* @__PURE__ */ h(Was, {
    shared,
    path
  }), isOpen ? null : /* @__PURE__ */ h(Text, {
    dimColor: true,
    wrap: "wrap"
  }, foldedLine(shared, path, summary)), /* @__PURE__ */ h(Note2, {
    shared,
    path
  }), /* @__PURE__ */ h(NoteReveal, {
    shared,
    noteKey: key
  }));
}
function DrawingPart({ drawing, path, shared }) {
  const { item } = shared;
  const key = keyOf(item, path);
  const keyPrefix = `drawing:${key}`;
  if (drawing.kind === "example") {
    return /* @__PURE__ */ h(Box, {
      flexDirection: "column",
      key: `panel:${key}`,
      paddingRight: noteRoom
    }, /* @__PURE__ */ h(Mark, {
      shared,
      path
    }), /* @__PURE__ */ h(Prose, {
      text: fenced2(drawing.language, drawing.code),
      partKey: key
    }), /* @__PURE__ */ h(Note2, {
      shared,
      path
    }), /* @__PURE__ */ h(NoteReveal, {
      shared,
      noteKey: key
    }));
  }
  const isFile = drawing.kind === "files";
  const isOpen = isUnfolded(shared, path, isFile);
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Box, {
    key: `panel:${key}`,
    flexDirection: "column",
    borderStyle: "round",
    borderColor: "inactive",
    hover: { borderColor: "text" }
  }, /* @__PURE__ */ h(Box, {
    columnGap: 1,
    backgroundColor: "subtle",
    paddingLeft: 1,
    paddingRight: noteRoom,
    flexWrap: "wrap"
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: `fold:${key}`,
    onPress: () => toggleFold(shared, path, isFile)
  }, chip(kindOf(drawing), isOpen ? "label" : "folded")), /* @__PURE__ */ h(Mark, {
    shared,
    path
  }), [...drawingSubject(drawing, item.project, keyPrefix, shared.onFile), ...!isOpen && isDrawingUnchanged(shared, path) ? [/* @__PURE__ */ h(Text, {
    dimColor: true
  }, wording.unchanged)] : []].flatMap((part, index) => index === 0 ? [part] : [/* @__PURE__ */ h(Text, {
    dimColor: true
  }, "·"), part]), /* @__PURE__ */ h(NoteReveal, {
    shared,
    noteKey: key,
    right: 1
  })), isOpen ? /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    paddingX: 1,
    paddingY: 1
  }, /* @__PURE__ */ h(DrawingView, {
    drawing,
    columns: shared.drawingColumns,
    keyPrefix,
    onFile: shared.onFile
  })) : null), /* @__PURE__ */ h(Note2, {
    shared,
    path
  }));
}
function Evidence({ node, shared }) {
  const checks = evidenceOf(node);
  if (checks.length === 0)
    return null;
  const key = keyOf(shared.item, evidencePath(node.path));
  return /* @__PURE__ */ h(Box, {
    key: `evidence:${key}`,
    flexDirection: "column",
    paddingRight: noteRoom
  }, /* @__PURE__ */ h(Prose, {
    text: folded2(wording.evidence, checks.map((check) => `- ${check.trim()}`).join(`
`)),
    partKey: key
  }), /* @__PURE__ */ h(Note2, {
    shared,
    path: evidencePath(node.path)
  }), /* @__PURE__ */ h(NoteReveal, {
    shared,
    noteKey: key
  }));
}
function IdeaView({ idea, path, shared }) {
  const key = keyOf(shared.item, path);
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Box, {
    key: `idea:${key}`,
    flexDirection: "column",
    paddingRight: noteRoom
  }, /* @__PURE__ */ h(Mark, {
    shared,
    path
  }), /* @__PURE__ */ h(Prose, {
    text: idea.idea,
    partKey: key
  }), /* @__PURE__ */ h(Was, {
    shared,
    path
  }), /* @__PURE__ */ h(Note2, {
    shared,
    path
  }), /* @__PURE__ */ h(NoteReveal, {
    shared,
    noteKey: key
  })), idea.drawing === undefined ? null : /* @__PURE__ */ h(DrawingPart, {
    drawing: idea.drawing,
    path: drawingPath(path),
    shared
  }));
}
function Ideas({ ideas, parent, shared }) {
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1
  }, withRemoved(shared, (index) => ideaPath(parent, index), ideas.map((idea, index) => /* @__PURE__ */ h(IdeaView, {
    idea,
    path: ideaPath(parent, index),
    shared
  })), removedSpaced(shared, 0)));
}
var partSpace = 2;
function NodeView({ node, shared }) {
  const precedent = node.type === "solution" ? node.solution.precedent : undefined;
  const status = isLeftOpen(node) ? wording.leftOpen : undefined;
  const children = childrenOf(node);
  const view = (child) => /* @__PURE__ */ h(NodeView, {
    node: child,
    shared
  });
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    key: `node:${keyOf(shared.item, node.path)}`,
    marginTop: partSpace
  }, /* @__PURE__ */ h(Heading2, {
    shared,
    path: node.path,
    label: headingOf(node),
    title: titleOf2(node),
    summary: summaryOf(node),
    precedent,
    status
  }), isUnfolded(shared, node.path) ? /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    marginTop: 1
  }, /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1
  }, ideasOf2(node).length === 0 ? null : /* @__PURE__ */ h(Ideas, {
    ideas: ideasOf2(node),
    parent: node.path,
    shared
  }), node.type === "change" && node.change.drawing !== undefined ? /* @__PURE__ */ h(DrawingPart, {
    drawing: node.change.drawing,
    path: drawingPath(node.path),
    shared
  }) : null, /* @__PURE__ */ h(Evidence, {
    node,
    shared
  })), withRemoved(shared, () => `${node.path}.s`, [], removedSpaced(shared, partSpace)), children.filter((child) => child.type === "solution").map(view), withRemoved(shared, (index) => `${node.path}.p${index}`, children.filter((child) => child.type === "problem").map(view), removedSpaced(shared, partSpace))) : null);
}
function Section({ label, mark, children }) {
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Box, {
    columnGap: 1,
    flexWrap: "wrap"
  }, chip(label, "label"), mark), children);
}
function Labeled({ shared, path, label, text, status }) {
  const key = keyOf(shared.item, path);
  return /* @__PURE__ */ h(Box, {
    key: `lead:${key}`,
    flexDirection: "column",
    paddingRight: noteRoom
  }, /* @__PURE__ */ h(Section, {
    label,
    mark: [status ?? null, /* @__PURE__ */ h(Mark, {
      shared,
      path
    })]
  }, /* @__PURE__ */ h(Prose, {
    text,
    partKey: key
  }), /* @__PURE__ */ h(Was, {
    shared,
    path
  }), /* @__PURE__ */ h(Note2, {
    shared,
    path
  })), /* @__PURE__ */ h(NoteReveal, {
    shared,
    noteKey: key
  }));
}
function Lead({ shared }) {
  const content = current2(shared.item);
  if (content.kind === "question")
    return /* @__PURE__ */ h(Labeled, {
      shared,
      path: "why",
      label: wording.whyItMatters,
      text: content.why
    });
  if (content.kind !== "options")
    return /* @__PURE__ */ h(Labeled, {
      shared,
      path: "goal",
      label: wording.goal,
      text: content.goal
    });
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Labeled, {
    shared,
    path: "goal",
    label: wording.goal,
    text: content.goal
  }), /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    marginTop: 2
  }, /* @__PURE__ */ h(Heading2, {
    shared,
    path: "problem",
    label: wording.problem,
    title: content.problem.title,
    summary: plural(content.problem.ideas.length, "idea")
  }), isUnfolded(shared, "problem") ? /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    marginTop: 1
  }, /* @__PURE__ */ h(Ideas, {
    ideas: content.problem.ideas,
    parent: "problem",
    shared
  })) : null));
}
function Sent({ item, person }) {
  if (!isWithAgent(item, person))
    return null;
  return /* @__PURE__ */ h(Section, {
    label: wording.sent
  }, sentCorrections(item, person).map((correction) => /* @__PURE__ */ h(Text, {
    wrap: "wrap"
  }, /* @__PURE__ */ h(Text, {
    color: "suggestion"
  }, "✎ "), /* @__PURE__ */ h(Text, {
    italic: true
  }, `${correction.target}: ${correction.words}`))));
}
function Closing({ mod, item, person }) {
  const closing = closingOf(item, person);
  if (closing === undefined)
    return null;
  return /* @__PURE__ */ h(Section, {
    label: closedLine(closing, Date.now())
  }, closingLines(item, closing, mod.state.memory.senders).map((line) => /* @__PURE__ */ h(Text, {
    wrap: "wrap"
  }, line)));
}
function ThreadLink({ mod, from, to }) {
  const status = threadStatusOf(to, personIn(mod, to), mod.state.memory.senders, deliveriesIn(mod));
  return /* @__PURE__ */ h(Box, {
    key: `thread-area:${from.id}:${to.id}`
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: `thread:${from.id}:${to.id}`,
    hover: { inverse: true },
    onPress: () => follow(mod, to.id)
  }, /* @__PURE__ */ h(Text, {
    dimColor: true
  }, `${kindName(to)} · `), /* @__PURE__ */ h(Text, {
    color: "suggestion",
    wrap: "wrap"
  }, current2(to).title), status === undefined ? null : /* @__PURE__ */ h(Text, {
    dimColor: true
  }, ` · ${status.word}`)));
}
function Thread({ mod, item }) {
  const { deliveredBy, delivers } = threadOf(item, itemsIn(mod), deliveriesIn(mod));
  if (deliveredBy === undefined && delivers.length === 0)
    return null;
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: partSpace
  }, deliveredBy === undefined ? null : /* @__PURE__ */ h(Section, {
    label: wording.deliveredBy
  }, /* @__PURE__ */ h(ThreadLink, {
    mod,
    from: item,
    to: deliveredBy
  })), delivers.length === 0 ? null : /* @__PURE__ */ h(Section, {
    label: wording.delivers
  }, delivers.map((each) => /* @__PURE__ */ h(ThreadLink, {
    mod,
    from: item,
    to: each
  }))));
}
function EarlierNotes({ shared }) {
  const { mod, item, person } = shared;
  const earlier = earlierNotes(item, person);
  if (earlier.length === 0)
    return null;
  return /* @__PURE__ */ h(Section, {
    label: wording.earlierNotes
  }, /* @__PURE__ */ h(Text, {
    dimColor: true,
    wrap: "wrap"
  }, wording.earlierNotesHint), earlier.map((note) => note.kept === undefined && mod.state.session.editing === keyOf(item, note.path) ? /* @__PURE__ */ h(Box, {
    key: `gone:${item.id}:${note.path}`,
    flexDirection: "column"
  }, /* @__PURE__ */ h(Text, {
    dimColor: true,
    wrap: "wrap"
  }, wording.pathGone(revisionNumber(revisionOf(item)), revisionNumber(note.revision))), /* @__PURE__ */ h(Note2, {
    shared,
    path: note.path,
    label: note.target
  })) : /* @__PURE__ */ h(Button, {
    plain: true,
    key: `drop:${item.id}:${note.revision}:${note.path}:${note.kept?.from ?? ""}`,
    onPress: () => dropNote2(mod, item, note)
  }, /* @__PURE__ */ h(Text, {
    color: "suggestion"
  }, "✎ "), /* @__PURE__ */ h(Text, {
    italic: true
  }, `${note.target}${note.kept === undefined ? "" : ` (${wording.keptCopy(note.kept.from, note.kept.at)})`}: ${note.words}`))));
}
function actionButton(action, onPress) {
  return /* @__PURE__ */ h(Button, {
    key: action.id,
    ...action.hotkey === undefined ? {} : { hotkey: action.hotkey },
    onPress
  }, /* @__PURE__ */ h(Text, {
    ...action.isPrimary ? { color: "claude" } : {}
  }, action.label), action.hotkey === undefined ? null : /* @__PURE__ */ h(Text, {
    dimColor: true
  }, `  ${action.hotkey}`));
}
function Actions({ shared, next }) {
  const { mod, item, person } = shared;
  const seen = revisionOf(item);
  const commentKey = keyOf(item, "");
  const answerKey = keyOf(item, "answer");
  const answerInput = answerInputKey(item.id);
  const actions = actionsOf(item, person, { hasNext: next !== undefined, isCommenting: mod.state.session.editing === commentKey });
  const answering = actions.find(({ does }) => does === "answer");
  const buttons = actions.map((action) => {
    const { does } = action;
    if (does === "answer")
      return null;
    if (does === "comment")
      return actionButton(action, () => toggleNote(shared, ""));
    if (does !== "next")
      return actionButton(action, () => answer2(mod, item.id, seen, does));
    return next === undefined ? null : /* @__PURE__ */ h(Tooltip, {
      text: `${kindName(next)}: ${current2(next).title}`
    }, actionButton(action, () => view(mod, next.id, true)));
  });
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1
  }, answering === undefined ? null : /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    alignItems: "flex-start"
  }, actionButton(answering, () => {
    setEditing(mod, answerKey);
    return shared.focus(answerInput);
  }), /* @__PURE__ */ h(Input, {
    key: answerInput,
    placeholder: wording.answerPlaceholder,
    submitLabel: "send",
    rows: 4,
    onInput: (words) => setTyped(mod, answerInput, words),
    onSubmit: (words) => answer2(mod, item.id, seen, { kind: "answer", words })
  })), /* @__PURE__ */ h(Note2, {
    shared,
    path: "",
    label: wording.comment
  }), /* @__PURE__ */ h(Box, {
    gap: 1,
    flexWrap: "wrap"
  }, buttons));
}
function Bar({ children }) {
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1,
    backgroundColor: "subtle",
    paddingX: 2,
    paddingY: 1
  }, children);
}
function Card({ children }) {
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    borderStyle: "round",
    borderColor: "inactive",
    width: "100%"
  }, children);
}
function ItemView({ mod, item, place, columns, onFile, focus, next }) {
  const content = current2(item);
  const person = personIn(mod, item);
  const shared = { ...readingOf(item, person, mod.state.session.folds), mod, onFile, focus, drawingColumns: columns - frameColumns };
  const itemKey = keyOf(item, "");
  return /* @__PURE__ */ h(Card, null, /* @__PURE__ */ h(Box, {
    key: `card:${itemKey}`,
    flexDirection: "column",
    gap: 1,
    backgroundColor: "subtle",
    paddingX: 2,
    paddingY: 1
  }, /* @__PURE__ */ h(Text, {
    wrap: "wrap"
  }, /* @__PURE__ */ h(Text, {
    bold: true,
    ...needsAnswer(item) ? { color: "claude" } : { dimColor: true }
  }, kindName(item)), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, " from "), sender(senderIn(mod, item, item.origin)), place === undefined ? null : /* @__PURE__ */ h(Text, {
    dimColor: true
  }, ` · ${place}`)), /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Text, {
    bold: true,
    wrap: "wrap"
  }, content.title), /* @__PURE__ */ h(Was, {
    shared,
    path: "title"
  }))), /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    paddingX: 2,
    paddingY: 1
  }, /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: partSpace
  }, /* @__PURE__ */ h(Closing, {
    mod,
    item,
    person
  }), /* @__PURE__ */ h(Thread, {
    mod,
    item
  }), /* @__PURE__ */ h(Sent, {
    item,
    person
  }), /* @__PURE__ */ h(EarlierNotes, {
    shared
  }), /* @__PURE__ */ h(Lead, {
    shared
  })), rootGroups(content).flatMap(({ part, nodes }) => withRemoved(shared, (index) => `${part}${index}`, nodes.map((node) => /* @__PURE__ */ h(NodeView, {
    node,
    shared
  })), removedSpaced(shared, partSpace)))), /* @__PURE__ */ h(Bar, null, /* @__PURE__ */ h(Actions, {
    shared,
    next
  })));
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/components/mark.tsx
var threadPath = (mark) => `/c/${encodeURIComponent(mark.channel)}?thread=${encodeURIComponent(mark.id)}`;
function MarkRow({ mod, mark, now }) {
  const open = () => void view(mod, mark.id, true);
  return /* @__PURE__ */ h(Box, {
    key: `row:${mark.id}`,
    flexDirection: "column",
    paddingX: 1,
    hover: { backgroundColor: "subtle" }
  }, /* @__PURE__ */ h(Box, {
    justifyContent: "space-between",
    columnGap: 1
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: `view:${mark.id}`,
    onPress: open
  }, /* @__PURE__ */ h(Text, {
    color: "suggestion"
  }, "● "), /* @__PURE__ */ h(Text, {
    bold: true,
    color: "claude"
  }, mark.channel), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, ` · ${mark.ownerName}`)), /* @__PURE__ */ h(Box, {
    flexShrink: 0
  }, /* @__PURE__ */ h(Text, {
    dimColor: true
  }, ago(mark.at, now)))), /* @__PURE__ */ h(Box, {
    paddingLeft: 2
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: `view-question:${mark.id}`,
    onPress: open
  }, /* @__PURE__ */ h(Text, {
    bold: true,
    wrap: "wrap"
  }, mark.question))));
}
function MarkView({ mod, mark, focus }) {
  const input = answerInputKey(mark.id);
  const send = async (words) => {
    if (words.trim() === "")
      return;
    await back(mod);
    await sendMark(mod, mark, words.trim());
  };
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1,
    paddingX: 1
  }, /* @__PURE__ */ h(Text, {
    dimColor: true
  }, `${mark.channel} · #${mark.id} · ${mark.ownerName}`), /* @__PURE__ */ h(Text, {
    bold: true,
    color: "claude",
    wrap: "wrap"
  }, mark.question), /* @__PURE__ */ h(Markdown, {
    key: `mark:${mark.id}:first`,
    text: mark.first.text
  }), mark.latest === undefined ? null : /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1
  }, mark.earlier === 0 ? null : /* @__PURE__ */ h(Text, {
    dimColor: true
  }, `${plural(mark.earlier, "earlier post")} in the thread`), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, `${mark.latest.by} · ${ago(mark.latest.at, Date.now())}`), /* @__PURE__ */ h(Markdown, {
    key: `mark:${mark.id}:latest`,
    text: mark.latest.text
  })), /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    alignItems: "flex-start"
  }, /* @__PURE__ */ h(Button, {
    key: `answer-focus:${mark.id}`,
    hotkey: "a",
    onPress: () => focus(input)
  }, /* @__PURE__ */ h(Text, {
    color: "claude"
  }, wording.answer), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, "  a")), /* @__PURE__ */ h(Input, {
    key: input,
    placeholder: wording.answerPlaceholder,
    submitLabel: "send",
    rows: 4,
    onInput: (words) => setTyped(mod, input, words),
    onSubmit: send
  })));
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/views/inbox.tsx
var checkColumns = 4;
function check(isChecked) {
  return isChecked ? "[x]" : "[ ]";
}
function marksListed(mod, view = mod.state.session.view) {
  return view === "needs-you" && mod.state.session.kind === null ? marksIn2(mod) : [];
}
function ViewMenu({ mod }) {
  return /* @__PURE__ */ h(Select, {
    key: "view",
    options: offeredViews(hereIn(mod)).map((each) => ({ value: each.id, label: `${each.name} ${viewed(mod, each.id).length + (each.id === "needs-you" ? marksIn2(mod).length : 0)}` })),
    value: mod.state.session.view,
    onSelect: (value) => filterView(mod, value)
  });
}
function KindTabs({ mod }) {
  const all = viewed(mod);
  const { kind } = mod.state.session;
  const shown = kinds2.filter((each) => each === kind || all.some((item) => item.kind === each));
  const marks = mod.state.session.view === "needs-you" ? marksIn2(mod).length : 0;
  const tabs = [{ key: "all", label: `${wording.all} ${all.length + marks}` }, ...shown.map((each) => ({ key: each, label: `${kindTabNames[each]} ${ofKind(all, each).length}` }))];
  return /* @__PURE__ */ h(Tabs, {
    tabs,
    selected: kind ?? "all",
    onSelect: (key) => filterKind(mod, key === "all" ? null : key)
  });
}
function SelectAll({ mod, listed }) {
  if (listed.length === 0)
    return null;
  return /* @__PURE__ */ h(Box, {
    key: "select-all-area"
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: "select-all",
    hover: { inverse: true },
    onPress: () => selectAll(mod, true)
  }, /* @__PURE__ */ h(Text, {
    dimColor: true
  }, `${check(false)} ${wording.selectAll}`)));
}
function Selection({ mod, chosen }) {
  const reports = chosen.filter((item) => item.kind === "report").length;
  return /* @__PURE__ */ h(Box, {
    columnGap: 3,
    flexWrap: "wrap"
  }, /* @__PURE__ */ h(Box, {
    key: "select-none-area"
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: "select-none",
    hover: { inverse: true },
    onPress: () => clearSelected(mod)
  }, /* @__PURE__ */ h(Text, {
    bold: true
  }, `${check(true)} ${chosen.length} ${wording.selected}`))), reports === 0 ? null : /* @__PURE__ */ h(Button, {
    key: "done-selected",
    hotkey: "e",
    onPress: () => doneSelected(mod)
  }, /* @__PURE__ */ h(Text, {
    color: "claude"
  }, `${wording.done} ${plural(reports, "report")}`), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, "  e")), /* @__PURE__ */ h(Button, {
    key: "read-selected",
    hotkey: "i",
    onPress: () => readSelected(mod)
  }, /* @__PURE__ */ h(Text, null, wording.markRead), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, "  i")));
}
function BrowserButton({ mod, path, label = "Open in browser", onBrowser }) {
  return /* @__PURE__ */ h(Button, {
    key: "browser",
    hotkey: "o",
    onPress: () => void onBrowser(mod, path)
  }, /* @__PURE__ */ h(Text, {
    color: "suggestion"
  }, label), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, "  o"));
}
function Header({ mod, listed, onBrowser }) {
  const chosen = selectedIn(mod);
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1,
    paddingX: 1
  }, chosen.length > 0 ? /* @__PURE__ */ h(Selection, {
    mod,
    chosen
  }) : /* @__PURE__ */ h(Box, {
    justifyContent: "space-between",
    columnGap: 2,
    flexWrap: "wrap"
  }, /* @__PURE__ */ h(Box, {
    columnGap: 2,
    flexWrap: "wrap"
  }, /* @__PURE__ */ h(ViewMenu, {
    mod
  }), /* @__PURE__ */ h(SelectAll, {
    mod,
    listed
  })), /* @__PURE__ */ h(BrowserButton, {
    mod,
    path: "/",
    onBrowser
  })), /* @__PURE__ */ h(KindTabs, {
    mod
  }));
}
function Row({ mod, item, now }) {
  const person = personIn(mod, item);
  const deliveries = deliveriesIn(mod);
  const isArchived = labelStatusOf(item, person, deliveries, mod.state.memory.senders) !== "open";
  const status = cardStatusOf(item, person, mod.state.memory.senders, deliveries);
  const thread = threadLine(item);
  const isNew = !isArchived && isUnread(item, person);
  const isSelected = mod.state.session.selected.includes(item.id);
  const open = () => void view(mod, item.id, true);
  const meta = [status?.word, thread].filter((part) => part !== undefined);
  const isDoneable = !isArchived && item.kind === "report";
  return /* @__PURE__ */ h(Box, {
    key: `row:${item.id}`,
    flexDirection: "column",
    paddingX: 1,
    hover: { backgroundColor: "subtle" },
    ...isSelected ? { backgroundColor: "subtle" } : {}
  }, /* @__PURE__ */ h(Box, {
    justifyContent: "space-between",
    columnGap: 1
  }, /* @__PURE__ */ h(Box, {
    columnGap: 1,
    flexShrink: 1
  }, isArchived ? /* @__PURE__ */ h(Text, null, " ".repeat(checkColumns - 1)) : /* @__PURE__ */ h(Button, {
    plain: true,
    key: `select:${item.id}`,
    hover: { bold: true },
    onPress: () => toggleSelected(mod, item.id)
  }, /* @__PURE__ */ h(Text, {
    dimColor: !isSelected
  }, check(isSelected))), /* @__PURE__ */ h(Button, {
    plain: true,
    key: `view:${item.id}`,
    onPress: open
  }, /* @__PURE__ */ h(Text, {
    color: "suggestion"
  }, isNew ? "● " : "  "), /* @__PURE__ */ h(Text, {
    bold: needsAnswer(item) && !isArchived,
    ...needsAnswer(item) && !isArchived ? { color: "claude" } : { dimColor: true }
  }, kindName(item)), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, " · "), sender(senderIn(mod, item, item.origin)), meta.length === 0 ? null : /* @__PURE__ */ h(Text, {
    dimColor: true
  }, ` · ${meta.join(" · ")}`))), /* @__PURE__ */ h(Box, {
    flexShrink: 0
  }, /* @__PURE__ */ h(Text, {
    dimColor: true
  }, ago(cardTime(item, person, deliveries), now))), isDoneable ? /* @__PURE__ */ h(Box, {
    position: "absolute",
    right: 0,
    top: 0,
    display: "none",
    hover: { display: "flex" },
    backgroundColor: "subtle",
    paddingLeft: 1
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: `done:${item.id}`,
    hover: { inverse: true },
    onPress: () => answer2(mod, item.id, revisionOf(item), { kind: "acknowledge" })
  }, /* @__PURE__ */ h(Text, {
    color: "claude"
  }, wording.done))) : null), /* @__PURE__ */ h(Box, {
    paddingLeft: checkColumns + 2
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: `view-title:${item.id}`,
    onPress: open
  }, /* @__PURE__ */ h(Text, {
    bold: isNew,
    dimColor: isArchived,
    wrap: "wrap"
  }, current2(item).title))));
}
function Rows({ mod, items, marks }) {
  const now = Date.now();
  const deliveries = deliveriesIn(mod);
  const rows = [...marks.map((mark) => ({ at: mark.at, row: /* @__PURE__ */ h(MarkRow, {
    mod,
    mark,
    now
  }) })), ...items.map((item) => ({ at: cardTime(item, personIn(mod, item), deliveries), row: /* @__PURE__ */ h(Row, {
    mod,
    item,
    now
  }) }))];
  const ordered = marks.length === 0 ? rows : [...rows].sort((a, b) => b.at.localeCompare(a.at));
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1
  }, ordered.map(({ row }) => row));
}
function Empty({ mod }) {
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    alignItems: "center",
    paddingY: 1
  }, /* @__PURE__ */ h(Text, {
    bold: true,
    color: "success"
  }, `✓ ${wording.inboxZero}`), /* @__PURE__ */ h(Text, {
    wrap: "wrap"
  }, viewOf(mod.state.session.view).empty), /* @__PURE__ */ h(Text, {
    dimColor: true,
    wrap: "wrap"
  }, wording.emptyHint));
}
function ListView({ mod, onBrowser }) {
  const listed = listedIn(mod);
  const marks = marksListed(mod);
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1
  }, /* @__PURE__ */ h(Header, {
    mod,
    listed,
    onBrowser
  }), listed.length === 0 && marks.length === 0 ? /* @__PURE__ */ h(Empty, {
    mod
  }) : /* @__PURE__ */ h(Rows, {
    mod,
    items: listed,
    marks
  }));
}
function ItemPage({ mod, shown, columns, onFile, onBrowser, focus }) {
  const listed = listedIn(mod);
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1
  }, /* @__PURE__ */ h(Box, {
    justifyContent: "space-between",
    columnGap: 2,
    paddingX: 1
  }, /* @__PURE__ */ h(Button, {
    key: "back",
    hotkey: "u",
    onPress: () => back(mod)
  }, /* @__PURE__ */ h(Text, null, `← ${wording.inbox}`), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, "  u")), /* @__PURE__ */ h(BrowserButton, {
    mod,
    path: `/items/${encodeURIComponent(shown.id)}`,
    onBrowser
  })), /* @__PURE__ */ h(ItemView, {
    mod,
    item: shown,
    place: positionLine(listed, shown, personIn(mod, shown), deliveriesIn(mod), Date.now()),
    columns,
    onFile: (path, diff) => onFile(mod, shown.project, path, diff),
    focus,
    next: nextAfter(listed, shown)
  }));
}
function MarkPage({ mod, mark, onBrowser, focus }) {
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    gap: 1
  }, /* @__PURE__ */ h(Box, {
    justifyContent: "space-between",
    columnGap: 2,
    paddingX: 1
  }, /* @__PURE__ */ h(Button, {
    key: "back",
    hotkey: "u",
    onPress: () => back(mod)
  }, /* @__PURE__ */ h(Text, null, `← ${viewOf("needs-you").name}`), /* @__PURE__ */ h(Text, {
    dimColor: true
  }, "  u")), /* @__PURE__ */ h(BrowserButton, {
    mod,
    path: threadPath(mark),
    label: "Open thread in browser",
    onBrowser
  })), /* @__PURE__ */ h(MarkView, {
    mod,
    mark,
    focus
  }));
}
function inboxView(onFile, onBrowser, focus) {
  return {
    id: "inbox",
    title: wording.inbox,
    render: (mod, { columns }) => {
      const { viewing } = mod.state.session;
      const mark = marksIn2(mod).find((each) => each.id === viewing);
      if (mark !== undefined)
        return /* @__PURE__ */ h(MarkPage, {
          mod,
          mark,
          onBrowser,
          focus
        });
      const shown = shownIn(mod);
      return shown === undefined ? /* @__PURE__ */ h(ListView, {
        mod,
        onBrowser
      }) : /* @__PURE__ */ h(ItemPage, {
        mod,
        shown,
        columns,
        onFile,
        onBrowser,
        focus
      });
    }
  };
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/components/fold.tsx
function Fold({ mod, foldKey, label }) {
  const isOpen = isUnfolded2(mod, foldKey);
  return /* @__PURE__ */ h(Box, {
    key: `${foldKey}-area`
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: foldKey,
    hover: { inverse: true },
    onPress: () => toggleUnfolded(mod, foldKey)
  }, /* @__PURE__ */ h(Text, {
    dimColor: true,
    wrap: isOpen ? "wrap" : "truncate-end"
  }, `${isOpen ? "▾" : "▸"} ${label}`)));
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/views/tasks.tsx
var goalField = "tasks:goal";
var wordColumns = 8;
var indent = 2;
var words = { active: "Active", "waiting on you": "Waiting", "waiting after": "Waiting", planned: "Planned", done: "Done", dropped: "Dropped" };
var looks = { active: { bold: true }, "waiting on you": { bold: true, color: "claude" }, "waiting after": { dimColor: true }, planned: { dimColor: true }, done: { color: "success" }, dropped: { dimColor: true } };
function detailOf(mod, task) {
  const on = waitsOnOf(task);
  const item = on === undefined ? undefined : itemsIn(mod).find((each) => each.id === on);
  if (item !== undefined)
    return `on you: ${current2(item).title}`;
  if (stateOf(task) !== "waiting after")
    return;
  return `after: ${fieldsOf(task).needs.map((id) => taskIn(mod, id)?.text ?? id).join(", ")}`;
}
function Aside({ mod, task, onOpen }) {
  const state = stateOf(task);
  const on = waitsOnOf(task);
  if (on !== undefined)
    return /* @__PURE__ */ h(Button, {
      key: `open:${task.id}`,
      label: "Open",
      onPress: () => void onOpen(mod, on)
    });
  if (state === "done")
    return /* @__PURE__ */ h(Fold, {
      mod,
      foldKey: `evidence:${task.id}`,
      label: "✓ evidence"
    });
  if (state === "dropped")
    return /* @__PURE__ */ h(Fold, {
      mod,
      foldKey: `reason:${task.id}`,
      label: "reason"
    });
  return null;
}
function Unfolded({ mod, task }) {
  const { result, reason } = fieldsOf(task);
  const state = stateOf(task);
  if (state === "dropped" && isUnfolded2(mod, `reason:${task.id}`)) {
    return /* @__PURE__ */ h(Text, {
      dimColor: true,
      wrap: "wrap"
    }, reason ?? "");
  }
  if (state !== "done" || !isUnfolded2(mod, `evidence:${task.id}`))
    return null;
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, (result ?? "").split(`
`).map((each) => /* @__PURE__ */ h(Text, {
    wrap: "wrap"
  }, `• ${each}`)));
}
function Correction({ mod, task, focus }) {
  const field = `tasks:correct:${task.id}`;
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Box, null, /* @__PURE__ */ h(Button, {
    key: `${field}:open`,
    label: "Correct…",
    onPress: () => toggleField(mod, field, focus)
  })), mod.state.session.openField === field ? /* @__PURE__ */ h(Input, {
    key: field,
    placeholder: "What to change, in your words",
    submitLabel: "send",
    rows: 3,
    onSubmit: (text) => submitField(mod, () => correct(task, text))
  }) : null);
}
function TaskRow({ mod, task, onOpen, focus }) {
  const state = stateOf(task);
  const detail = detailOf(mod, task);
  const foldKey = `task:${task.id}`;
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Box, {
    justifyContent: "space-between",
    columnGap: 2
  }, /* @__PURE__ */ h(Box, {
    columnGap: 1,
    flexShrink: 1
  }, /* @__PURE__ */ h(Box, {
    width: wordColumns,
    minWidth: wordColumns,
    flexShrink: 0
  }, /* @__PURE__ */ h(Text, {
    ...looks[state]
  }, words[state])), /* @__PURE__ */ h(Box, {
    key: `${foldKey}-area`,
    flexShrink: 1
  }, /* @__PURE__ */ h(Button, {
    plain: true,
    key: foldKey,
    hover: { inverse: true },
    onPress: () => toggleUnfolded(mod, foldKey)
  }, /* @__PURE__ */ h(Text, {
    wrap: "wrap",
    dimColor: state === "done" || state === "dropped"
  }, task.text)))), /* @__PURE__ */ h(Box, {
    flexShrink: 0
  }, /* @__PURE__ */ h(Aside, {
    mod,
    task,
    onOpen
  }))), /* @__PURE__ */ h(Box, {
    flexDirection: "column",
    paddingLeft: wordColumns + 1
  }, detail === undefined ? null : /* @__PURE__ */ h(Text, {
    dimColor: true,
    wrap: "wrap"
  }, detail), /* @__PURE__ */ h(Unfolded, {
    mod,
    task
  }), isUnfolded2(mod, foldKey) ? /* @__PURE__ */ h(Correction, {
    mod,
    task,
    focus
  }) : null));
}
function Goal({ mod, focus }) {
  const goal = goalTextIn(mod);
  const save = (text) => submitField(mod, () => changeGoal(mod, text));
  if (mod.state.session.openField === goalField) {
    return /* @__PURE__ */ h(Box, {
      flexDirection: "column",
      gap: 1
    }, /* @__PURE__ */ h(Input, {
      key: goalField,
      value: goal,
      placeholder: "What this session is for",
      submitLabel: "save",
      rows: 3,
      onInput: (text) => setTyped(mod, goalField, text),
      onSubmit: save
    }), /* @__PURE__ */ h(Box, null, /* @__PURE__ */ h(Button, {
      key: "tasks:goal:save",
      label: `Save and tell ${sessions.current.agentType ?? "Claude"}`,
      onPress: () => save(mod.state.session.typed[goalField] ?? goal)
    })));
  }
  return /* @__PURE__ */ h(Box, {
    justifyContent: "space-between",
    columnGap: 2
  }, /* @__PURE__ */ h(Box, {
    flexShrink: 1
  }, /* @__PURE__ */ h(Text, {
    wrap: "wrap",
    ...goal === "" ? { dimColor: true } : {}
  }, goal === "" ? "No goal yet" : goal)), /* @__PURE__ */ h(Button, {
    key: "tasks:goal:edit",
    label: "Edit goal",
    onPress: () => toggleField(mod, goalField, focus)
  }));
}
function Header2({ mod, columns }) {
  const { title } = senderOf2({ session: sessions.current.id }, sessions.current.project, mod.state.memory.senders);
  const { done, tasks } = countsOf(tasksIn(mod));
  return /* @__PURE__ */ h(Box, {
    flexDirection: "column"
  }, /* @__PURE__ */ h(Box, {
    justifyContent: "space-between",
    columnGap: 2
  }, /* @__PURE__ */ h(Box, {
    flexShrink: 1
  }, /* @__PURE__ */ h(Text, {
    bold: true,
    wrap: "truncate-end"
  }, `Tasks · ${title}`)), tasks === 0 ? null : /* @__PURE__ */ h(Text, {
    dimColor: true
  }, `${done} of ${tasks} done`)), tasks === 0 ? null : /* @__PURE__ */ h(Progress, {
    value: done / tasks * 100,
    width: columns
  }));
}
function tasksView(onOpen, focus) {
  return {
    id: "tasks",
    title: "Tasks",
    render: (mod, { columns }) => {
      const tasks = tasksIn(mod);
      const progress = mod.state.memory.progress;
      return /* @__PURE__ */ h(Box, {
        flexDirection: "column",
        gap: 1
      }, /* @__PURE__ */ h(Header2, {
        mod,
        columns
      }), /* @__PURE__ */ h(Goal, {
        mod,
        focus
      }), tasks.length === 0 ? /* @__PURE__ */ h(Text, {
        dimColor: true,
        wrap: "wrap"
      }, "No tasks yet. They show here as Claude plans the work.") : /* @__PURE__ */ h(Box, {
        flexDirection: "column"
      }, tasks.map((task) => /* @__PURE__ */ h(TaskRow, {
        mod,
        task,
        onOpen,
        focus
      }))), progress === null || progress.blocks.length === 0 ? null : /* @__PURE__ */ h(Box, {
        flexDirection: "column"
      }, /* @__PURE__ */ h(Text, {
        bold: true
      }, "Progress"), /* @__PURE__ */ h(Box, {
        paddingLeft: indent
      }, /* @__PURE__ */ h(Markdown, {
        key: "progress",
        text: progressMarkdown(progress)
      }))));
    }
  };
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/state.ts
var initialState = {
  memory: { itemsRevision: 0, person: {}, repositories: {}, senders: {}, progress: null, tasks: {}, goalTexts: {}, taskCounts: {}, inboxCount: { listed: 0, unread: 0 }, marks: [] },
  session: { view: "session", kind: null, viewing: null, selected: [], folds: {}, editing: null, typed: {}, fieldText: {}, keptCopies: [], file: null, heard: {}, claims: {}, unfolded: [], openField: null }
};

// node_modules/@cmodjs/core/jobs/tool.js
import { Validator as Validator2 } from "./cmod-vendor.js";
var toolName = /^[A-Za-z0-9_-]{1,64}$/;
function tool(options) {
  const { name, description, inputSchema, isDeferred, execute } = options;
  return (job) => {
    const { mod, announce, reserveName } = job;
    const { claude, router, report } = engineOf(mod);
    if (!toolName.test(name))
      throw new Error(`${mod.name}: "${name}" is not a tool name. Use 1 to 64 letters, digits, "_", or "-".`);
    const properties = inputSchema?.properties ?? {};
    const reserved = reservedKeys.filter((key) => Object.hasOwn(properties, key));
    if (reserved.length > 0)
      throw new Error(`${mod.name}: the ${name} tool's inputSchema has the property ${reserved.join(", ")}, which Claude Code keeps for itself. Rename it.`);
    const named = reserveName("tool", name, `${mod.name}: the tool ${name} is already added. Give each tool its own name.`);
    const validator = new Validator2(inputSchema ?? { type: "object" }, "2020-12", false);
    let registered;
    claude.tool.register({ name, description, ...inputSchema === undefined ? {} : { inputSchema }, ...isDeferred === undefined ? {} : { isDeferred } }).then((answer) => {
      registered = answer.tool;
    }, (error) => {
      report({ id: `tool:${name}`, message: `The ${name} tool is not added`, error });
    });
    announce(`the ${name} tool`);
    const answering = router.add("tool.call", async (e, next) => {
      if (e.tool !== registered)
        return next(e);
      const input = toolInputOf(e);
      const { valid, errors } = validator.validate(input);
      if (!valid)
        return { deny: `The ${name} tool input is not valid:
${errors.map((error) => `- ${error.instanceLocation}: ${error.error}`).join(`
`)}` };
      try {
        return { result: resultOf2(await withinDeadline(mod, toolDeadline, `the ${name} tool`, () => execute(input, mod))) };
      } catch (error) {
        return { deny: `The ${name} tool failed: ${messageOf(error)}` };
      }
    });
    return {
      name: `mcp__${claude.plugin.name}__${name}`,
      remove() {
        answering.remove();
        named.remove();
      }
    };
  };
}
function resultOf2(value) {
  if (value === undefined || typeof value === "string")
    return value;
  if (Array.isArray(value) && value.every((block) => typeof block === "object" && block !== null && ("type" in block)))
    return value;
  return JSON.stringify(value);
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/declarations.ts
var modifier = String.raw`(?:export|default|declare|public|protected|internal|static|async|abstract|final|sealed|open|override|readonly|inline|pub(?:\([^)]*\))?|unsafe|extern)\s+`;
var keyword = String.raw`(?:function\*?|class|interface|type|enum|struct|trait|impl|fn|func|def|const|let|var|val|module|namespace|protocol|object|record|union|macro_rules!)`;
var anywhere = new Set(["def", "fn", "func"]);
var declared2 = new RegExp(String.raw`^(\s*)((?:${modifier})*)(${keyword})\s+([A-Za-z_$][\w$]*)`);
var method = new RegExp(String.raw`^\s+((?:${modifier}|get\s+|set\s+)*)\*?([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(`);
var statements = new Set(["if", "for", "while", "switch", "catch", "return", "function", "with", "elif", "else", "do", "try", "await", "yield", "new", "throw", "super", "typeof", "match"]);
function declarationsOf(text) {
  return text.split(`
`).flatMap((source, index) => {
    const name = nameOf4(source);
    return name === undefined ? [] : [{ name, header: headerOf(source), line: index + 1 }];
  });
}
function nameOf4(source) {
  if (/\bprivate\b/.test(source))
    return;
  const found = declared2.exec(source);
  if (found !== null) {
    const [, indent = "", , kind = "", name] = found;
    return indent === "" || anywhere.has(kind) ? name : undefined;
  }
  const member = method.exec(source);
  if (member === null || !/[{:]\s*$/.test(source) || source.includes("="))
    return;
  const name = member[2] ?? "";
  return statements.has(name) || name.startsWith("#") ? undefined : name;
}
function headerOf(source) {
  const line = source.trim();
  return line.endsWith("{") ? `${line} … }` : line;
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/items/pages.ts
var longestPage = 512000;
var loadAttributes = ["src", "srcset", "poster", "data", "action", "formaction"];
var remoteUrl = String.raw`(?:https?:)?\/\/[^\s"'<>)]+`;
var loads = [
  new RegExp(String.raw`\b(?:${loadAttributes.join("|")})\s*=\s*["']?\s*(${remoteUrl})`, "gi"),
  new RegExp(String.raw`<link\b[^>]*\bhref\s*=\s*["']?\s*(${remoteUrl})`, "gi"),
  new RegExp(String.raw`url\(\s*["']?\s*(${remoteUrl})`, "gi"),
  new RegExp(String.raw`@import\s+["']\s*(${remoteUrl})`, "gi")
];
var plainLink = new RegExp(String.raw`<a\b[^>]*\bhref\s*=\s*["']?\s*((?:http:)?\/\/[^\s"'<>]+)`, "gi");
var viewportHeight = /\b(?:html|body)\b[^{}]*\{[^}]*\b(?:min-|max-)?height\s*:\s*(?:\d*\.?\d+(?:d|s|l)?vh|100%)/i;
function found(pattern, html) {
  return [...html.matchAll(pattern)].flatMap((match) => match[1] === undefined ? [] : [match[1]]);
}
function pageRefusals(html) {
  const tooLong = html.length > longestPage ? [`The page holds ${html.length} characters, and a page holds at most ${longestPage}.`] : [];
  const loaded = [...new Set(loads.flatMap((pattern) => found(pattern, html)))].map((url) => `The page loads ${url}, and a page reaches no network. Inline it, an image as a data: URI.`);
  const linked = [...new Set(found(plainLink, html))].map((url) => `The page links to ${url}, and a page opens only https: links.`);
  const sized = viewportHeight.test(html) ? ["The page sizes html or body with vh or height: 100%, which loops in a frame that fits its page. Let the content set the height."] : [];
  return [...tooLong, ...loaded, ...linked, ...sized];
}
var light = {
  background: "#fafafa",
  foreground: "#040404",
  muted: "#f0f0f0",
  "muted-foreground": "#646464",
  card: "#f0f0f0",
  "card-foreground": "#040404",
  popover: "#fafafa",
  "popover-foreground": "#040404",
  secondary: "#f0f0f0",
  "secondary-foreground": "#040404",
  border: "#d9d9d9",
  input: "#d9d9d9",
  ring: "rgba(4, 4, 4, 0.14)",
  primary: "#040404",
  "primary-foreground": "#fafafa",
  accent: "#e3e3e3",
  "accent-foreground": "#040404",
  destructive: "#c70000",
  warning: "#d97706",
  success: "#10b981",
  info: "#3b82f6",
  "code-background": "#f0f0f0",
  "chart-1": "#0d9488",
  "chart-2": "#d97706",
  "chart-3": "#9333ea",
  "chart-4": "#e11d48",
  "chart-5": "#65a30d",
  "chart-6": "#040404"
};
var dark = {
  background: "#040404",
  foreground: "#fafafa",
  muted: "#161616",
  "muted-foreground": "#909090",
  card: "#161616",
  "card-foreground": "#fafafa",
  popover: "#040404",
  "popover-foreground": "#fafafa",
  secondary: "#161616",
  "secondary-foreground": "#fafafa",
  border: "#252525",
  input: "#252525",
  ring: "rgba(250, 250, 250, 0.22)",
  primary: "#fafafa",
  "primary-foreground": "#040404",
  accent: "#1b1b1b",
  "accent-foreground": "#fafafa",
  destructive: "#ff7b72",
  warning: "#fbbf24",
  success: "#10b981",
  info: "#3b82f6",
  "code-background": "#161616",
  "chart-1": "#2dd4bf",
  "chart-2": "#fbbf24",
  "chart-3": "#c084fc",
  "chart-4": "#fb7185",
  "chart-5": "#a3e635",
  "chart-6": "#fafafa"
};
var fonts = "--radius: 4px; --font-sans: 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace; --font-mono: 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace;";
var declared3 = (palette) => Object.entries(palette).map(([name, value]) => `--${name}: ${value};`).join(" ");
var theme = `<style data-inbox-theme>:root { color-scheme: light dark; ${declared3(light)} ${fonts} } @media (prefers-color-scheme: dark) { :root { ${declared3(dark)} } } html, body { margin: 0; background: var(--background); color: var(--foreground); font-family: var(--font-sans); }</style>`;
var pagePolicy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
var policy = `<meta http-equiv="Content-Security-Policy" content="${pagePolicy}">`;

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/completion.ts
var contextLines = 3;
async function completeContent(content, project) {
  const refusals = [];
  const reader = codeReader(project);
  const ideas = (declared, here) => inOrder(declared, async ({ drawing, ...rest }) => {
    refusals.push(...longList(rest.idea, here));
    return { ...rest, ...drawing === undefined ? {} : { drawing: await completeDrawing(drawing, reader, here, refusals, false) } };
  });
  const solution = async (declared, where) => {
    const { problems, ...rest } = declared;
    const here = `${where} › ${declared.title}`;
    refusals.push(...unshown(declared, here));
    return {
      ...rest,
      ideas: await ideas(declared.ideas, here),
      ...problems === undefined ? {} : { problems: await inOrder(problems, (each) => problem(each, here)) }
    };
  };
  const problem = async (declared, where) => {
    const { solution: declaredSolution, problems, ...rest } = declared;
    const here = `${where} › ${declared.title}`;
    return {
      ...rest,
      ideas: await ideas(declared.ideas, here),
      ...declaredSolution === undefined ? {} : { solution: await solution(declaredSolution, here) },
      ...problems === undefined ? {} : { problems: await inOrder(problems, (each) => problem(each, here)) }
    };
  };
  const shipped = async ({ drawing, ...rest }, where) => ({
    ...rest,
    ...drawing === undefined ? {} : { drawing: await completeDrawing(drawing, reader, `${where} › ${rest.title}`, refusals, true) }
  });
  const completed = await completeKind(content, problem, solution, shipped);
  if (refusals.length > 0)
    throw new Error(`The inbox refused it:
${refusals.map((line) => `- ${line}`).join(`
`)}`);
  return completed;
}
var longestList = 4;
function longList(idea, here) {
  let items = 0;
  let run = 0;
  let isFenced = false;
  for (const line of idea.split(`
`)) {
    if (/^\s*(```|~~~)/.test(line))
      isFenced = !isFenced;
    if (isFenced || line.trim() === "" || /^\s+\S/.test(line))
      continue;
    run = /^([-*+]|\d+[.)])\s/.test(line) ? run + 1 : 0;
    items = Math.max(items, run);
  }
  if (items <= longestList)
    return [];
  return [`${here}: an idea lists ${items} items. Keep a list to ${longestList} items of one kind. Give each point of a longer list its own idea, and draw steps that happen in order as a diagram.`];
}
function unshown(solution, here) {
  if (solution.ideas.some((idea) => idea.drawing !== undefined))
    return [];
  return [`${here}: shows nothing. Put a drawing under the idea it shows: the files, public API, stored data, diagram, or example that proves it.`];
}
async function completeKind(content, problem, solution, shipped) {
  if (content.kind === "question")
    return content;
  if (content.kind === "proposal")
    return { ...content, problems: await inOrder(content.problems, (each) => problem(each, content.title)) };
  if (content.kind === "options")
    return { ...content, problem: await problem(content.problem, content.title), options: await inOrder(content.options, (each) => solution(each, content.title)) };
  const { open, ...rest } = content;
  return {
    ...rest,
    changes: await inOrder(content.changes, (each) => shipped(each, content.title)),
    ...open === undefined ? {} : { open: await inOrder(open, (each) => problem(each, content.title)) }
  };
}
async function inOrder(list, complete) {
  const done = [];
  for (const each of list)
    done.push(await complete(each));
  return done;
}
function codeReader(project) {
  const path = (file) => `${project}/${file}`;
  const git = async (args) => (await process.run(["git", "-C", project, ...args])).stdout;
  return {
    exists: (file) => fs.exists(path(file)),
    text: (file) => fs.read(path(file)),
    declarations: async (file, revision) => declarationsOf(revision === undefined ? await fs.read(path(file)) : await git(["show", `${revision}:${file}`])),
    isCommitted: async (file) => (await git(["ls-tree", "HEAD", "--", file])).trim() !== "",
    async diff(file, change) {
      const tracked = await git(["diff", "HEAD", "--", file]);
      return hunksOf(tracked === "" && change === "add" ? await git(["diff", "--no-index", "--", "/dev/null", file]) : tracked);
    }
  };
}
function fileRefusal(path, change, exists, isDone) {
  if (isDone) {
    if (change === "remove" && exists)
      return `${path} still exists, so it was not removed.`;
    if (change !== "remove" && !exists)
      return `${path} does not exist, so it was not ${change === "add" ? "added" : "edited"}.`;
    return;
  }
  if (change === "add" && exists)
    return `${path} already exists, so it cannot be added. Mark it edit.`;
  if (change !== "add" && !exists)
    return `${path} does not exist, so it cannot be ${change === "edit" ? "edited" : "removed"}.`;
  return;
}
async function completeDrawing(drawing, code, where, refusals, isDone) {
  const refuse = (reason) => void (reason === undefined ? undefined : refusals.push(`${where}: ${reason}`));
  if (drawing.kind === "page") {
    const { path, html: given, ...shown } = drawing;
    const html = given ?? (path !== undefined && await code.exists(path) ? await code.text(path) : undefined);
    if (html === undefined)
      refuse(`${String(path)} does not exist, so the page cannot be read from it.`);
    for (const reason of pageRefusals(html ?? ""))
      refuse(reason);
    return { ...shown, html: html ?? "" };
  }
  if (drawing.kind === "files") {
    const files = await inOrder(drawing.files, async (file) => {
      refuse(fileRefusal(file.path, file.change, await code.exists(file.path), isDone));
      if (isDone && file.change === "remove" && !await code.isCommitted(file.path))
        refuse(`${file.path} is not in the last commit, so the work removed nothing there.`);
      const diff = isDone ? await code.diff(file.path, file.change) : "";
      return diff === "" ? file : { ...file, diff };
    });
    return { kind: "files", files };
  }
  if (drawing.kind === "api") {
    const exists = await code.exists(drawing.path);
    const isNew = drawing.changes.every((change) => change.change === (isDone ? "remove" : "add"));
    if (!exists && !isNew)
      refuse(`${drawing.path} does not exist, so its signatures ${isDone ? "did not" : "cannot"} change.`);
    const declarations = exists ? await code.declarations(drawing.path) : [];
    const before = isDone && drawing.changes.some((change) => change.change !== "add") ? await code.declarations(drawing.path, "HEAD") : declarations;
    const names = new Set(declarations.map((declaration) => declaration.name));
    const declared = `It declares ${[...names].join(", ") || "nothing public"}.`;
    const changes = await inOrder(drawing.changes, async (change) => {
      const shouldExist = isDone ? change.change !== "remove" : change.change !== "add";
      if (exists && shouldExist && !names.has(change.name))
        refuse(`${drawing.path} declares no ${change.name}. ${declared}`);
      if (exists && isDone && change.change === "remove" && names.has(change.name))
        refuse(`${drawing.path} still declares ${change.name}, so it was not removed.`);
      if (change.change !== "remove" && change.signature === undefined)
        refuse(`${change.name} needs its signature, because it is ${change.change === "add" ? "added" : "edited"}.`);
      const was = change.change === "add" ? undefined : before.find((declaration) => declaration.name === change.name);
      const now = isDone ? declarations.find((declaration) => declaration.name === change.name)?.header : undefined;
      return { ...change, ...now === undefined ? {} : { signature: now }, ...was === undefined ? {} : { was } };
    });
    return { kind: "api", path: drawing.path, changes, declarations };
  }
  if (drawing.kind === "diff") {
    const old = linesOf(drawing.old);
    const fresh = drawing.new === "" ? [] : linesOf(drawing.new);
    const normalized = { ...drawing, old: old.join(`
`), new: fresh.join(`
`) };
    if (!await code.exists(drawing.path)) {
      refuse(`${drawing.path} does not exist, so its lines ${isDone ? "did not" : "cannot"} change.`);
      return { ...normalized, startLine: 1, before: [], after: [] };
    }
    if (isDone && fresh.length === 0) {
      refuse(`${drawing.path}: a report finds a diff by its new lines, so keep the line next to the deleted ones in both old and new.`);
      return { ...normalized, startLine: 1, before: [], after: [] };
    }
    const lines = linesOf(await code.text(drawing.path));
    const held = isDone ? fresh : old;
    const which = isDone ? "new" : "old";
    const matches = held.length === 0 ? [] : lines.flatMap((_, index) => held.every((line, offset) => lines[index + offset] === line) ? [index] : []);
    if (matches.length !== 1) {
      refuse(matches.length === 0 ? `${drawing.path} does not hold the ${which} lines as whole lines. Copy them from the file as they are now.` : `${drawing.path} holds the ${which} lines ${matches.length} times, at lines ${matches.map((index) => index + 1).join(", ")}. Add the lines around them so they match once.`);
      return { ...normalized, startLine: 1, before: [], after: [] };
    }
    const [at = 0] = matches;
    return {
      ...normalized,
      startLine: at + 1,
      before: lines.slice(Math.max(0, at - contextLines), at),
      after: lines.slice(at + held.length, at + held.length + contextLines)
    };
  }
  if (drawing.kind === "table") {
    for (const column of drawing.columns)
      if (column.change === "edit" && column.was === undefined)
        refuse(`${drawing.table}: ${column.name} needs was, its type before the change, because it is edited.`);
    return drawing;
  }
  if (drawing.kind === "diagram") {
    try {
      return { ...drawing, drawn: drawnDiagram(drawing.mermaid) };
    } catch (error) {
      refuse(`the diagram is not Mermaid the inbox can draw: ${messageOf(error)}. It draws flowcharts, sequence, state, class, and ER diagrams.`);
      return { ...drawing, drawn: "" };
    }
  }
  return drawing;
}
function hunksOf(diff) {
  const start = diff.search(/^@@ /m);
  return start === -1 ? "" : diff.slice(start).trimEnd();
}
function linesOf(text) {
  const unified = text.replace(/\r\n/g, `
`);
  return (unified.endsWith(`
`) ? unified.slice(0, -1) : unified).split(`
`);
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/templates.ts
var taskLine2 = /^- \[ \] (.*?)( \(required\))?$/;
function templatePaths(project, name) {
  return [`${project}/.claude/cmods/inbox/templates/${name}.md`, `~/.claude/cmods/inbox/templates/${name}.md`];
}
function parseTemplate(markdown, path) {
  const tasks = markdown.split(`
`).flatMap((line) => {
    const [, title, mark] = taskLine2.exec(line.trimEnd()) ?? [];
    return title === undefined || title.trim() === "" ? [] : [{ title: title.trim(), isRequired: mark !== undefined }];
  });
  if (tasks.length === 0)
    throw new Error(`${path} holds no task line, such as "- [ ] Run the suite (required)".`);
  return tasks;
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/schemas.ts
var change2 = { type: "string", enum: ["add", "remove", "edit"] };
var line2 = (description) => ({ type: "string", pattern: "\\S", description });
var heading2 = (description) => line2(`${description} It cannot hold a line break, or a space followed by {", which starts a heading's attributes in the stored Markdown.`);
var drawing2 = {
  oneOf: [
    {
      type: "object",
      description: "A file tree: the files the Solution adds, removes, or edits. In a report, the inbox keeps each file's diff from git, and the user opens it from the file.",
      properties: {
        kind: { const: "files" },
        files: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: { path: line2("Relative to the project."), change: change2, note: line2("Why the file changes, under nine words.") },
            required: ["path", "change", "note"],
            additionalProperties: false
          }
        }
      },
      required: ["kind", "files"],
      additionalProperties: false
    },
    {
      type: "object",
      description: "A public API change in one file. The inbox draws the file's other public declarations and every caller a changed or removed one has, from the code.",
      properties: {
        kind: { const: "api" },
        path: line2("Relative to the project."),
        changes: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              name: line2("The declaration as the code names it."),
              change: change2,
              signature: line2("The whole new signature. Required unless the declaration is removed."),
              note: line2("What the change does, under nine words.")
            },
            required: ["name", "change", "note"],
            additionalProperties: false
          }
        }
      },
      required: ["kind", "path", "changes"],
      additionalProperties: false
    },
    {
      type: "object",
      description: "A change to lines of one file. The inbox finds the lines the file holds now and draws the lines around them: the old lines in a proposal, the new lines in a report.",
      properties: {
        kind: { const: "diff" },
        path: line2("Relative to the project."),
        old: line2("Whole lines, exactly as the file held them before the change."),
        new: { type: "string", description: "The whole lines that replace them, exactly as the file holds them after the change." }
      },
      required: ["kind", "path", "old", "new"],
      additionalProperties: false
    },
    {
      type: "object",
      description: "Stored data: a database table, or a record the code stores, such as a JSON file. List every column or field, unchanged ones included.",
      properties: {
        kind: { const: "table" },
        table: line2("The table, or the record and where it is stored."),
        columns: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              name: line2("The column or field name."),
              type: line2("Its type and constraints."),
              change: change2,
              was: line2("Its type and constraints before the change. Required when the column is edited."),
              note: { type: "string", description: "Why it changes." }
            },
            required: ["name", "type"],
            additionalProperties: false
          }
        }
      },
      required: ["kind", "table", "columns"],
      additionalProperties: false
    },
    {
      type: "object",
      description: "How parts connect or how state moves, in Mermaid. The inbox draws it as boxes and arrows: a flowchart, sequence, state, class, or ER diagram.",
      properties: { kind: { const: "diagram" }, mermaid: line2("Mermaid source, such as graph TD or stateDiagram-v2.") },
      required: ["kind", "mermaid"],
      additionalProperties: false
    },
    {
      type: "object",
      description: "The change in use: the output a caller gets, a caller written against the new API, a command and what it prints, or Markdown as it reads.",
      properties: { kind: { const: "example" }, language: line2("A highlighter language, such as ts, json, sh, md, or text: one word that does not start with ~ or {."), code: line2("The example.") },
      required: ["kind", "language", "code"],
      additionalProperties: false
    },
    {
      type: "object",
      description: "A finished HTML page shown live under the idea: a chart, a mockup, a clickable flow. Self-contained, with inline <style> and <script>, images as data: URIs, and https: links only. Use the theme variables on :root, such as var(--background), var(--foreground), var(--primary), and var(--chart-1), never fixed colors. Let the content set its height. Never restate the page in the idea.",
      properties: {
        kind: { const: "page" },
        title: { type: "string", pattern: "^[^\\n]*\\S[^\\n]*$", maxLength: 200, description: "What the page shows, on one line of at most 200 characters. A Client that runs no HTML shows it." },
        html: { type: "string", minLength: 1, maxLength: longestPage, description: "The whole page. Give html or path." },
        path: line2("The project-relative path of the .html file. Give html or path."),
        height: { type: "integer", minimum: 80, maximum: 2000, description: "The frame height in CSS pixels until the page reports its own." }
      },
      required: ["kind", "title", "height"],
      oneOf: [{ required: ["html"] }, { required: ["path"] }],
      additionalProperties: false
    }
  ]
};
var longestIdea = 320;
var longestGoal = 100;
var longestEvidence = 100;
var ideas = (description) => ({ type: "array", minItems: 1, items: { $ref: "#/$defs/idea" }, description });
var goal = (description) => ({ type: "string", pattern: "\\S", maxLength: longestGoal, description: `${description} One plain sentence on one line, of at most ${longestGoal} characters, such as "You spend less time reviewing agents' work". Never how it is reached.` });
var problemTitle = heading2(`The Problem in one plain sentence, as you would say it to a colleague, such as "A buyer can't retry a failed payment". Never a chain such as "X, so you Y".`);
var problemIdeas = ideas("The Problem from the user’s side, one idea at a time. The first idea is the big idea: whom it stops and what it costs them, through a Capability or the Architecture. Then what breaks today, with the code or output that shows it.");
var defs = {
  drawing: drawing2,
  idea: {
    type: "object",
    properties: {
      idea: { type: "string", pattern: "\\S", maxLength: longestIdea, description: `One idea in short, plain sentences, at most ${longestIdea} characters. Markdown. It says what the drawing under it means. A list holds at most 4 items of one kind, and steps in order are numbered or a diagram. It cannot start or end with a line break, and no line starts with ~~~. Fence code with \`\`\` and close each block. Outside a code block, no line starts with # and a space, and no two blank lines come in a row.` },
      drawing: { $ref: "#/$defs/drawing" }
    },
    required: ["idea"],
    additionalProperties: false
  },
  change: {
    type: "object",
    properties: {
      title: heading2('What changed for the user, in one plain sentence, such as "A failed payment now stays open for a retry".'),
      drawing: { $ref: "#/$defs/drawing" },
      evidence: {
        type: "array",
        minItems: 1,
        maxItems: 3,
        items: { type: "string", pattern: "\\S", maxLength: longestEvidence, description: `What you ran and whether it showed the change, on one line of at most ${longestEvidence} characters, such as "Reproduced live: one press opens the Solution".` },
        description: "How you know it works."
      }
    },
    required: ["title", "evidence"],
    additionalProperties: false
  },
  solution: {
    type: "object",
    properties: {
      title: heading2('The Solution in one plain sentence, such as "A failed payment stays open for a retry".'),
      precedent: { type: "string", description: "The established tool or language that does it this way." },
      ideas: ideas("The Solution, one idea at a time, each with the drawing that shows it. The first idea is the big idea: what the user can do after it. Never an idea that lists or repeats the others."),
      problems: { type: "array", items: { $ref: "#/$defs/problem" }, description: "Smaller Problems this Solution raises, each with its own Solution." }
    },
    required: ["title", "ideas"],
    additionalProperties: false
  },
  problem: {
    type: "object",
    properties: {
      title: problemTitle,
      ideas: problemIdeas,
      solution: { $ref: "#/$defs/solution" },
      problems: { type: "array", items: { $ref: "#/$defs/problem" }, description: "The smaller Problems this one causes, biggest first." }
    },
    required: ["title", "ideas", "solution"],
    additionalProperties: false
  },
  question: {
    type: "object",
    properties: {
      title: heading2("One product or Capability question. Never a technical one."),
      why: line2("What the answer unlocks, and what waits without it.")
    },
    required: ["title", "why"],
    additionalProperties: false
  }
};
var proposalSchema = {
  type: "object",
  properties: {
    title: heading2("The proposal in one line, clear on its own."),
    goal: goal("The outcome the user wants."),
    problems: { type: "array", minItems: 1, items: { $ref: "#/$defs/problem" }, description: "The Problems that block the goal, biggest first." }
  },
  required: ["title", "goal", "problems"],
  additionalProperties: false
};
var optionsSchema = {
  type: "object",
  properties: {
    title: heading2("The choice in one line, clear on its own."),
    goal: goal("The outcome the user wants."),
    problem: {
      type: "object",
      properties: { title: problemTitle, ideas: problemIdeas },
      required: ["title", "ideas"],
      additionalProperties: false
    },
    options: { type: "array", minItems: 2, items: { $ref: "#/$defs/solution" }, description: "Each a specific, good Solution you would ship. Never one you do not believe in." }
  },
  required: ["title", "goal", "problem", "options"],
  additionalProperties: false
};
var reportSchema = {
  type: "object",
  properties: {
    title: heading2("What was done, in one line, clear on its own."),
    goal: goal("The outcome the user wanted."),
    changes: {
      type: "array",
      minItems: 1,
      items: { $ref: "#/$defs/change" },
      description: "Each thing that changed for the user, one entry each, the one that matters most first. Never several changes in one entry."
    },
    open: { type: "array", items: { $ref: "#/$defs/problem" }, description: "Problems the work found and left open, each with the Solution you would ship next." }
  },
  required: ["title", "goal", "changes"],
  additionalProperties: false
};
var id = line2("The id the inbox gave when it was filed.");
var project = {
  type: "string",
  pattern: "^/",
  description: "The repository the item is about, as an absolute path, when it is not the folder this session started in. Every path in a drawing is relative to it."
};
var delivers = {
  type: "array",
  items: id,
  uniqueItems: true,
  description: "The ids of the items this report finishes: the proposal, choice, or question whose work it ships, and each earlier report it replaces. They leave the user's list with this report. Never an item the user rejected or is waiting on your changes to."
};
var filed = (schema) => ({ ...schema, properties: { project, ...schema.properties }, $defs: defs });
var taskId = line2("The task id, as plan or read names it.");
var session = { type: "string", pattern: "^[\\w-]+$" };
var plannedTask = {
  type: "object",
  properties: {
    title: line2('What the task does, in one plain line, such as "Move the browser view to cmod 8".'),
    after: line2("The task this one waits for: its id, or the title of a task earlier in this call.")
  },
  required: ["title"],
  additionalProperties: false
};
var schemas = {
  propose: filed(proposalSchema),
  propose_options: filed(optionsSchema),
  ask_question: filed(defs.question),
  report: filed({ ...reportSchema, properties: { ...reportSchema.properties, delivers } }),
  revise: {
    type: "object",
    $defs: defs,
    properties: {
      id,
      proposal: proposalSchema,
      options: optionsSchema,
      question: defs.question,
      report: reportSchema
    },
    required: ["id"],
    additionalProperties: false
  },
  withdraw: { type: "object", properties: { id, reason: line2("Why it no longer needs an answer.") }, required: ["id", "reason"], additionalProperties: false },
  subscribe: { type: "object", properties: { id }, required: ["id"], additionalProperties: false },
  unsubscribe: { type: "object", properties: { id }, required: ["id"], additionalProperties: false },
  read: {
    type: "object",
    properties: {
      id: { type: "string", description: "One item. Leave id and session out to list every open item." },
      session: { ...session, description: "A session id, this session's included: its goal and its tasks, each with the state the user sees." }
    },
    additionalProperties: false
  },
  goal: { type: "object", properties: { text: line2("What this session is for, in one plain sentence as the user would say it.") }, required: ["text"], additionalProperties: false },
  plan: {
    type: "object",
    properties: {
      tasks: { type: "array", minItems: 1, items: plannedTask, description: "The tasks to add, in the order to do them." },
      template: { type: "string", pattern: "^[\\w-]+$", description: "A template's name, such as release: its tasks are added after the ones in tasks." }
    },
    additionalProperties: false
  },
  start: { type: "object", properties: { task: taskId }, required: ["task"], additionalProperties: false },
  finish: {
    type: "object",
    properties: {
      task: taskId,
      evidence: {
        type: "array",
        minItems: 1,
        maxItems: 3,
        items: { type: "string", pattern: "\\S", maxLength: longestEvidence, description: `What you ran and what it showed, on one line of at most ${longestEvidence} characters, such as "bun test: 164 pass, 0 fail".` },
        description: "How you know the task is done."
      }
    },
    required: ["task", "evidence"],
    additionalProperties: false
  },
  wait: {
    type: "object",
    properties: {
      task: taskId,
      on: line2("The id of the open inbox item whose answer the task waits for.")
    },
    required: ["task", "on"],
    additionalProperties: false
  },
  drop: { type: "object", properties: { task: taskId, reason: line2("Why the task is no longer needed.") }, required: ["task", "reason"], additionalProperties: false },
  progress: progressInput
};

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/tools.ts
var untyped = (schema) => schema;
async function inboxUrl(mod) {
  const server = await savedServer(storeOf(mod));
  return server === undefined ? undefined : `http://127.0.0.1:${server.port}`;
}
function linkOf(mod, base, item) {
  const target = base === undefined ? `file://${itemPath(storeOf(mod), item.id)}` : `${base}/items/${encodeURIComponent(item.id)}`;
  return `[${current2(item).title}](${target})`;
}
async function linkLine(mod, item) {
  return `Give the user this link in your reply, which opens it in their browser inbox: ${linkOf(mod, await inboxUrl(mod), item)}`;
}
var rulebookMs = 20000;
function rulebookCheck(mod, told) {
  return async (id, markdown) => {
    const command = ["rulebook", "check", `--stdin-file-path=@inbox/${id}.md`];
    const notRun = (why) => {
      told.push(`rulebook did not check this ${id.startsWith("goals/") ? "task write" : "item"}, because ${command.join(" ")} ${why}`);
    };
    const checked = await process.run(command, { stdin: markdown, cwd: mod.folder, timeoutMs: rulebookMs }).catch((error) => messageOf(error));
    if (typeof checked === "string")
      return notRun(`did not run: ${checked}`);
    const said = checked.stdout.trim();
    if (checked.exitCode === 1)
      throw new Error(said);
    if (checked.exitCode !== 0)
      return notRun(`exited ${checked.exitCode}: ${checked.stderr.trim()}`);
    if (said !== "")
      told.push(said);
  };
}
function withTold(answer, told) {
  return [answer, ...told].join(`

`);
}
function inboxTools(loaded, shown) {
  const inboxTool = (name, description, schema, execute, isDeferred) => tool({
    name,
    description,
    inputSchema: schema,
    ...isDeferred === undefined ? {} : { isDeferred },
    execute: async (input, mod) => {
      await loaded;
      return execute(input, mod);
    }
  });
  const file = async (mod, kind, input) => {
    const { project: given, delivers, ...fields } = input;
    const project = typeof given === "string" ? given.replace(/\/+$/, "") : sessions.current.project;
    const declared = { kind, ...fields };
    const ids = delivers ?? [];
    if (ids.length > 0)
      await load(mod);
    const delivered = deliverable(mod, ids);
    const content = await completeContent(declared, project);
    const by = author();
    const now = new Date().toISOString();
    const told = [];
    const item = await create(mod, declared.title, (id) => ({
      format: format3,
      id,
      kind: declared.kind,
      project,
      origin: by,
      subscribers: [{ ...by, since: now }],
      revisions: [{ ...by, content, at: now }],
      ...delivered.length === 0 ? {} : { delivers: delivered.map((each) => each.id) },
      updatedAt: now
    }), rulebookCheck(mod, told));
    await shown(mod, item.id);
    const finished = delivered.length === 0 ? "" : ` It delivers ${delivered.map((each) => each.id).join(", ")}, which leave the user's list with it.`;
    return withTold(`The inbox holds the ${item.kind} "${declared.title}" as ${item.id}, and shows it to the user.${finished} This session is subscribed, so the answer arrives here as a prompt. ${await linkLine(mod, item)}`, told);
  };
  return [
    inboxTool("propose", "Put a proposal in the inbox: the Problems that block a goal, biggest first, each with the one Solution you would ship. The user approves it, rejects it, or requests changes. Read the proposals Skill first: each idea carries the drawing that shows it, and the inbox draws the files, API, and data from the code.", untyped(schemas.propose), (input, mod) => file(mod, "proposal", input)),
    inboxTool("propose_options", "Put a choice in the inbox: one Problem and two or more specific, good Solutions, and the user picks one or rejects every option. Use it only when each option is one you would ship and only the user can choose between them.", untyped(schemas.propose_options), (input, mod) => file(mod, "options", input)),
    inboxTool("ask_question", "Put one product or Capability question in the inbox, when it comes up. Never a technical question: those are yours to answer.", schemas.ask_question, (input, mod) => file(mod, "question", input)),
    inboxTool("report", "Put a report in the inbox when work is done: each thing that changed for the user with how you know it works, and the Problems left open. Name in delivers the proposal, choice, or question the work ships and each earlier report this one replaces, so they leave the user's list. The user marks it done or requests changes. Read the proposals Skill first.", untyped(schemas.report), (input, mod) => file(mod, "report", input)),
    inboxTool("revise", "Replace what an open or rejected proposal, choice, or question says with a new revision, after a correction, after a rejection, or when you learn more. A revision reopens a rejected item for the user, so revise it instead of filing a new item. A report is final: file a new report for the next round of work. Any session may revise any open or rejected item, and revising subscribes this session to it. Give the whole item again, under the key of the kind it was filed as: proposal, options, question, or report.", untyped(schemas.revise), async (input, mod) => {
      const known = find(mod, input["id"]);
      if (known.kind === "report")
        throw new Error(`${known.id} is a report, and a report is final. File a new report for the next round of work.`);
      const given = kinds2.filter((each) => input[each] !== undefined);
      if (given.length !== 1 || given[0] !== known.kind)
        throw new Error(`${known.id} was filed as ${known.kind}, so give exactly one key, ${known.kind}, with the whole item.`);
      const content = await completeContent({ kind: known.kind, ...input[known.kind] }, known.project);
      const by = author();
      const told = [];
      const revised = await change(mod, known.id, (fresh, person) => {
        const status = statusOf2(fresh, person);
        if (status !== "open" && closingOf(fresh, person)?.kind !== "reject")
          throw new Error(`${fresh.id} is ${status}. Put a new item in the inbox instead.`);
        if (JSON.stringify(content) === JSON.stringify(current2(fresh)))
          throw new Error(`${fresh.id} already says exactly this as revision ${revisionNumber(revisionOf(fresh))}. Change what it says before you revise it.`);
        const at = new Date().toISOString();
        const subscribers = fresh.subscribers.some((each) => each.session === by.session) ? fresh.subscribers : [...fresh.subscribers, { ...by, since: at }];
        return { ...fresh, subscribers, revisions: [...fresh.revisions, { ...by, content, at }] };
      }, rulebookCheck(mod, told));
      await shown(mod, revised.id);
      return withTold(`Revised ${revised.id} to revision ${revisionNumber(revisionOf(revised))}, and the inbox shows it to the user. ${await linkLine(mod, revised)}`, told);
    }),
    inboxTool("withdraw", "Take an item out of the inbox because it no longer needs an answer.", schemas.withdraw, async (input, mod) => {
      const by = author();
      const withdrawn = await change(mod, input.id, (fresh, person) => {
        const status = statusOf2(fresh, person);
        if (status !== "open")
          throw new Error(`${fresh.id} is already ${status}.`);
        return { ...fresh, withdrawal: { kind: "withdraw", words: input.reason, revision: revisionOf(fresh), by, at: new Date().toISOString() } };
      });
      return `Withdrew ${withdrawn.id}.`;
    }),
    inboxTool("subscribe", "Hear every change to an inbox item in this session: each revision, the answer, and a withdrawal.", schemas.subscribe, async (input, mod) => {
      const by = author();
      let isNew = false;
      const item = await change(mod, input.id, (fresh) => {
        isNew = !fresh.subscribers.some((each) => each.session === by.session);
        return isNew ? { ...fresh, subscribers: [...fresh.subscribers, { ...by, since: new Date().toISOString() }] } : fresh;
      });
      return isNew ? `This session now hears every change to ${item.id}.` : `This session already hears ${item.id}.`;
    }),
    inboxTool("unsubscribe", "Stop hearing changes to an inbox item in this session.", schemas.unsubscribe, async (input, mod) => {
      const by = author();
      const item = await change(mod, input.id, (fresh) => ({ ...fresh, subscribers: fresh.subscribers.filter((each) => each.session !== by.session) }));
      return `This session no longer hears ${item.id}.`;
    }),
    inboxTool("read", "Read one inbox item, with every answer the user gave and the revision each answers, or list every open item when you give no id. An answer is the user's call with that revision in front of them, not a rule for later items. With session, read that session's goal and its tasks, such as to take a planned task of another session with start.", schemas.read, async (input, mod) => {
      await Promise.all([load(mod), learnSessions(mod)]);
      const { id, session: shown } = input;
      if (shown !== undefined) {
        if (id !== undefined)
          throw new Error("Give id to read an item, or session to read a session, never both.");
        return sessionSummary(mod, shown);
      }
      const deliveries = deliveriesOf(itemsIn(mod));
      const base = await inboxUrl(mod);
      if (id === undefined)
        return itemsIn(mod).filter((item) => statusOf2(item, personIn(mod, item)) === "open" && deliveries[item.id] === undefined).sort(byNewest).map((item) => summaryOf2(mod, base, item, deliveries));
      const item = find(mod, id);
      const closings = [...personIn(mod, item).answers, ...item.withdrawal === undefined ? [] : [item.withdrawal]].sort((a, b) => a.at.localeCompare(b.at));
      const answers = closings.map((closing) => ({ ...numbered(closing), ..."corrections" in closing && closing.corrections !== undefined ? { corrections: closing.corrections.map(numbered) } : {} }));
      return { ...summaryOf2(mod, base, item, deliveries), revision: revisionNumber(revisionOf(item)), content: current2(item), answers };
    }),
    ...goalsTools(inboxTool),
    inboxTool("progress", "Set this session's progress: Markdown blocks the user reads as a card in the chat after each call, with /progress, and on the Tasks view. Write each block as Markdown with the tags replies draw: a <progress value max> bar with its count, a <mark> for a number against its target, a task list, a table, or a sparkline of ▁▂▃▄▅▆▇█ for a number over time. Give each block a key, and set only the blocks that changed: a block replaces the one with its key and leaves the others, and `remove` takes keys away. The card is the user's status display, so call it when a number or a step the user tracks changes, and leave progress out of your replies. The result is the session's whole progress. A block can instead be a script: `{ key, command, interval }` runs the shell command every `interval` seconds, or `\"once\"`, while the session runs, and whatever it prints is the block's Markdown, so a number stays current with no call of yours. A long command, such as a test run, sets one block while it runs with `inbox progress <key> '<markdown>'`, sets a script block with `inbox progress <key> --command '<command>' --interval <seconds|once>`, and takes a block away with `inbox progress <key> --remove`.", schemas.progress, async (input, mod) => {
      const progress = await writingProgress(mod, () => setProgress(storeOf(mod), rename, sessions.current.id, input["blocks"], input["remove"]));
      rememberProgress(mod, progress);
      return progressMarkdown(progress);
    })
  ];
}
function deliverable(mod, ids) {
  return ids.map((id) => {
    const item = find(mod, id);
    const person = personIn(mod, item);
    if (closingOf(item, person)?.kind === "reject")
      throw new Error(`The user rejected ${id}, so this report cannot deliver it. Revise ${id} if the work answers the rejection, or leave it out of delivers.`);
    if (isWithAgent(item, person))
      throw new Error(`The user is waiting on your changes to ${id}, so this report cannot deliver it. Revise ${id} with the changes, or leave it out of delivers.`);
    if (item.kind !== "report" && closingOf(item, person) === undefined)
      throw new Error(`The user has not answered ${id} yet, so this report cannot deliver it. Leave it out of delivers, and the user's answer reaches you.`);
    return item;
  });
}
function numbered(each) {
  return { ...each, revision: revisionNumber(each.revision) };
}
function summaryOf2(mod, base, item, deliveries) {
  const deliveredBy = deliveries[item.id]?.id;
  return {
    id: item.id,
    kind: item.kind,
    status: statusOf2(item, personIn(mod, item)),
    ...deliveredBy === undefined ? {} : { deliveredBy },
    ...item.delivers === undefined ? {} : { delivers: item.delivers },
    title: current2(item).title,
    project: item.project,
    origin: senderIn(mod, item, item.origin).title,
    subscribers: item.subscribers.map((each) => senderIn(mod, item, each).title),
    link: linkOf(mod, base, item)
  };
}
function standing(mod) {
  const { done, tasks } = countsOf(tasksIn(mod));
  return `${done} of ${tasks} tasks done.`;
}
async function templateOf(project, name) {
  const paths = templatePaths(project, name);
  for (const path of paths)
    if (await fs.exists(path))
      return parseTemplate(await fs.read(path), path);
  throw new Error(`There is no template ${name}. A template is a Markdown task list, such as "- [ ] Run the suite (required)", at ${paths.join(" or ")}.`);
}
async function taskOf(mod, id) {
  const known = taskIn(mod, id);
  if (known !== undefined)
    return known;
  const { message } = await board.thread(id).catch(() => {
    throw new Error(`There is no task ${id}. Call read with your session id to list your tasks.`);
  });
  if (message.task === undefined || message.channel !== taskChannel)
    throw new Error(`${id} is no task. Call read with your session id to list your tasks.`);
  return message;
}
function refuseClosed(task) {
  const state = stateOf(task);
  if (state === "done")
    throw new Error(`${task.id} is done already.`);
  if (state === "dropped")
    throw new Error(`${task.id} was dropped: ${fieldsOf(task).reason ?? ""}. Plan a new task instead.`);
}
function claimOf(mod, task, action) {
  refuseClosed(task);
  const claim = mod.state.session.claims[task.id];
  if (claim !== undefined)
    return claim;
  const holder = holderOf(task);
  if (holder !== undefined)
    throw new Error(`${task.id} is active in session ${holder}, which took it, so only that session can ${action}.`);
  throw new Error(`${task.id} is ${stateOf(task)}. Take it with start before you ${action}.`);
}
function checkWords(mod, told, words) {
  return rulebookCheck(mod, told)(`goals/${sessions.current.id}`, words.map((each) => `- ${each}`).join(`
`));
}
function taskSummary(task) {
  const { needs, result, reason } = fieldsOf(task);
  const on = waitsOnOf(task);
  return { id: task.id, title: task.text, state: stateOf(task), ...needs.length === 0 ? {} : { after: needs }, ...on === undefined ? {} : { waitsOn: on }, ...result === null ? {} : { evidence: result.split(`
`) }, ...reason === null ? {} : { reason } };
}
async function sessionSummary(mod, session) {
  const shown = session === sessions.current.id ? sessions.current : await sessions.get(SessionId.parse(session));
  await knownTasks(mod, session);
  return { session, goal: goalOf(shown.metadata), tasks: tasksIn(mod, session).map(taskSummary) };
}
function goalsTools(inboxTool) {
  return [
    inboxTool("goal", "Set what this session is for, in one plain sentence as the user would say it, when the user names it or it changes. The user reads it on top of the Tasks view, and you read it again after every compaction.", schemas.goal, async (input, mod) => {
      const text = input.text.trim();
      await setGoal(mod, text);
      return `This session's goal is now: ${text}`;
    }),
    inboxTool("plan", "Add tasks to this session's list, which the user reads on the Tasks view and you read again after every compaction. Claude Code's checklist is off: plan here instead. A task can wait after another task, named by its id or by the title of a task earlier in the same call. A template adds a list the user or the team keeps, such as release, read from the project's .claude/cmods/inbox/templates/<name>.md first, then the user's ~/.claude/cmods/inbox/templates/<name>.md. A task a template marks required cannot be dropped.", schemas.plan, async (input, mod) => {
      const { tasks: given = [], template: name } = input;
      if (given.length === 0 && name === undefined)
        throw new Error("Give tasks, a template, or both.");
      const fromTemplate = name === undefined ? [] : (await templateOf(sessions.current.project, name)).map((each) => ({ title: each.title, isRequired: each.isRequired, template: name }));
      const planned = [...given.map((each) => ({ ...each, isRequired: false })), ...fromTemplate];
      const told = [];
      await checkWords(mod, told, planned.map((each) => each.title));
      const session = sessions.current.id;
      const added = [];
      for (const each of planned) {
        const after = "after" in each ? each.after : undefined;
        const need = after === undefined ? undefined : added.find((task) => task.text === after)?.id ?? (await taskOf(mod, after)).id;
        const labels = { session, ..."template" in each ? { template: each.template, ...each.isRequired ? { required: "true" } : {} } : {} };
        const { task } = await board.tasks.create(taskChannel, { text: each.title, labels, needs: need === undefined ? [] : [need] });
        changed(mod, task);
        added.push(task);
      }
      return withTold(`Planned ${added.map((each) => `${each.id}: ${each.text}${each.labels["required"] === "true" ? " (required)" : ""}`).join("; ")}. Take a task with start before you work on it.`, told);
    }),
    inboxTool("start", "Take a planned task before you work on it, in this session's list or another session's, so parallel sessions split one plan. The task shows active until you finish, wait, or drop it, and your turn cannot end while a task you took is active.", schemas.start, async (input, mod) => {
      const task = await taskOf(mod, input.task);
      refuseClosed(task);
      if (mod.state.session.claims[task.id] !== undefined)
        throw new Error(`${task.id} is active already in this session.`);
      const claim = await board.tasks.claim(task.id, { lease: leaseSeconds });
      if (claim === null)
        throw new Error(`${task.id} could not be taken. Call read with your session id to see its state.`);
      keepClaim(mod, claim);
      return `Started ${task.id}: ${task.text}. Before you stop, finish it with its evidence, wait on the user's answer, or drop it.`;
    }),
    inboxTool("finish", "Mark an active task done, with the evidence that shows it works.", schemas.finish, async (input, mod) => {
      const task = await taskOf(mod, input.task);
      const claim = claimOf(mod, task, "finish it");
      const told = [];
      await checkWords(mod, told, input.evidence);
      changed(mod, await board.tasks.complete(claim, input.evidence.join(`
`)));
      dropClaim(mod, task.id);
      return withTold(`Finished ${task.id}: ${task.text}. ${standing(mod)}`, told);
    }),
    inboxTool("wait", "Make a task wait on an open inbox item while you need the user's answer. A task that waits on you lets your turn end, and is planned again once the user answers, so take it again with start. Wait on the item you filed to ask, never in the chat.", schemas.wait, async (input, mod) => {
      const { on } = input;
      const item = find(mod, on);
      const status = statusOf2(item, personIn(mod, item));
      if (status !== "open")
        throw new Error(`${on} is ${status}, so no answer is left to wait for.`);
      if (isWithAgent(item, personIn(mod, item)))
        throw new Error(`The user requested changes to ${on}, so it waits on you. Revise it, then wait on it.`);
      const task = await taskOf(mod, input.task);
      const claim = claimOf(mod, task, "make it wait");
      await board.label(task.id, { set: { waits: on } });
      changed(mod, await board.tasks.block(claim, `waits on the user's answer to ${on}`, { kind: "answer" }));
      dropClaim(mod, task.id);
      const reached = item.subscribers.some((each) => each.session === sessions.current.id) ? "" : ` This session does not hear ${on}, so call subscribe on it to get the answer here.`;
      return `${task.id} waits on you now, and your turn may end. The answer to ${on} arrives as a prompt, and ${task.id} is planned again.${reached}`;
    }),
    inboxTool("drop", "Drop a task that is no longer needed, with the reason. A task its template marks required cannot be dropped: finish it.", schemas.drop, async (input, mod) => {
      const task = await taskOf(mod, input.task);
      refuseClosed(task);
      const holder = holderOf(task);
      if (holder !== undefined && holder !== sessions.current.id)
        throw new Error(`${task.id} is active in session ${holder}, which took it, so only that session can drop it.`);
      if (task.labels["required"] === "true")
        throw new Error(`${task.id} is required by the template ${task.labels["template"] ?? ""}, so it cannot be dropped. Finish it with its evidence.`);
      const told = [];
      await checkWords(mod, told, [input.reason]);
      changed(mod, await board.tasks.cancel(task.id, input.reason));
      dropClaim(mod, task.id);
      return withTold(`Dropped ${task.id}: ${task.text}. ${standing(mod)}`, told);
    })
  ];
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/widgets/goal.tsx
function goalLine(mod) {
  const goal = goalTextIn(mod);
  const { done, tasks, waitingOnYou } = countsOf(tasksIn(mod));
  if (goal === "" && tasks === 0)
    return;
  return [`Goal: ${goal === "" ? "not set" : goal}`, ...tasks === 0 ? [] : [`${done} of ${tasks} done`], ...waitingOnYou === 0 ? [] : [`${waitingOnYou} waits on you`]].join(" · ");
}
function goalWidget(onOpen) {
  return {
    id: "goal-summary",
    title: "Goal and tasks done",
    areas: [BelowPrompt],
    place: { size: "fill" },
    render: (mod) => {
      const line = goalLine(mod);
      if (line === undefined)
        return;
      return /* @__PURE__ */ h(Button, {
        plain: true,
        key: "open-goal",
        onPress: onOpen
      }, /* @__PURE__ */ h(Text, {
        wrap: "truncate-end"
      }, line));
    }
  };
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/widgets/sessions.tsx
var widestTitle = 16;
var indent2 = 2;
var gap = 2;
function rowsOf(mod) {
  const { senders, goalTexts, taskCounts } = mod.state.memory;
  return Object.keys(goalTexts).filter((session) => senders[session]?.isRunning === true && goalTextIn(mod, session) !== "").map((session) => {
    const counted = taskCounts[session];
    const { done, tasks, waitingOnYou } = session === sessions.current.id || counted === undefined ? countsOf(tasksIn(mod, session)) : { ...counted, tasks: counted.total };
    return {
      session,
      title: senderOf2({ session }, "", senders).title,
      goal: goalTextIn(mod, session),
      met: tasks === 0 ? "" : `${done} of ${tasks}`,
      status: waitingOnYou > 0 ? `${waitingOnYou} waits on you` : tasks > 0 && done === tasks ? "done" : "",
      look: waitingOnYou > 0 ? { color: "claude" } : { color: "success" }
    };
  });
}
function widthOf2(rows, cell) {
  return Math.max(0, ...rows.map((row) => cell(row).length));
}
function Cell({ width, children }) {
  return /* @__PURE__ */ h(Box, {
    width,
    minWidth: width,
    flexShrink: 0
  }, children);
}
var sessionsWidget = {
  id: "sessions",
  title: "Sessions",
  areas: [Dashboard],
  place: { size: "fill" },
  render: (mod, { columns }) => {
    const rows = rowsOf(mod);
    if (rows.length === 0)
      return;
    const title = Math.min(widestTitle, widthOf2(rows, (row) => row.title));
    const met = widthOf2(rows, (row) => row.met);
    const status = widthOf2(rows, (row) => row.status);
    const cells = 2 + (met === 0 ? 0 : 1) + (status === 0 ? 0 : 1);
    const goal = Math.max(1, columns - indent2 - title - met - status - gap * (cells - 1));
    return /* @__PURE__ */ h(Box, {
      flexDirection: "column"
    }, /* @__PURE__ */ h(Text, {
      bold: true
    }, "Sessions"), /* @__PURE__ */ h(Box, {
      flexDirection: "column",
      paddingLeft: indent2
    }, rows.map((row) => /* @__PURE__ */ h(Box, {
      key: `session:${row.session}`,
      columnGap: gap
    }, /* @__PURE__ */ h(Cell, {
      width: title
    }, /* @__PURE__ */ h(Text, {
      bold: true,
      wrap: "truncate-end"
    }, row.title)), /* @__PURE__ */ h(Cell, {
      width: goal
    }, /* @__PURE__ */ h(Text, {
      wrap: "truncate-end",
      dimColor: row.goal === ""
    }, row.goal === "" ? "No goal yet" : row.goal)), met === 0 ? null : /* @__PURE__ */ h(Cell, {
      width: met
    }, /* @__PURE__ */ h(Text, null, row.met)), status === 0 ? null : /* @__PURE__ */ h(Cell, {
      width: status
    }, /* @__PURE__ */ h(Text, {
      ...row.look
    }, row.status))))));
  }
};

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/widgets/task.tsx
function taskWidget(onOpen) {
  return {
    id: "active-task",
    title: "Active task",
    areas: [Working],
    place: { size: "fill" },
    render: (mod) => {
      const tasks = tasksIn(mod);
      const active = tasks.filter((task) => stateOf(task) === "active" && mod.state.session.claims[task.id] !== undefined).at(-1);
      if (active === undefined)
        return;
      const { done, tasks: count } = countsOf(tasks);
      return /* @__PURE__ */ h(Button, {
        plain: true,
        key: "open-tasks",
        onPress: onOpen
      }, /* @__PURE__ */ h(Text, {
        wrap: "truncate-end"
      }, [active.text, `${done} of ${count}`].join(" · ")));
    }
  };
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/widgets/waiting.tsx
function waitingWidget(onOpen) {
  return {
    id: "waiting",
    title: "Inbox count",
    areas: [AbovePrompt, Dashboard],
    render: (mod) => {
      const { listed, unread } = mod.state.memory.inboxCount;
      if (listed === 0)
        return;
      return /* @__PURE__ */ h(Button, {
        plain: true,
        key: "open-inbox",
        label: `${wording.inbox} ${listed}${unread === 0 ? "" : ` · ${unread} ${wording.unread}`}`,
        onPress: onOpen
      });
    }
  };
}

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/src/mod.tsx
var titleOf3 = (item) => current2(item).title;
var inbox = defineMod({
  name: "inbox",
  state: initialState,
  hotkeys: {
    toggle: { title: "Show or hide the inbox" },
    tasks: { title: "Show or hide the session's goal, tasks, and progress" }
  },
  setup(mod) {
    const store = storeOf(mod);
    const answering = async (server) => {
      if (server === undefined)
        return;
      const url = `http://127.0.0.1:${server.port}`;
      const answer = await http.fetch(url).catch(() => {
        return;
      });
      return answer?.ok === true ? url : undefined;
    };
    const openInBrowser = async (current, path) => {
      try {
        const url = await answering(await savedServer(store)) ?? await answering(await web.ready().then(() => savedServer(store)));
        if (url === undefined)
          throw new Error(`No inbox server answered at the address in ${serverPath(store)}.`);
        const scope = new URLSearchParams({ session: sessions.current.id, project: sessions.current.project });
        const opener = (await device.read()).os === "darwin" ? "open" : "xdg-open";
        const opened = await process.run([opener, `${url}${path}${path.includes("?") ? "&" : "?"}${scope}`]);
        if (opened.exitCode !== 0)
          throw new Error(`${opener} exited with ${opened.exitCode}: ${opened.stderr.trim()}`);
      } catch (error) {
        current.toast.error("The inbox did not open in the browser", { description: messageOf(error) });
      }
    };
    const file = mod.views.add(fileView);
    const page = mod.views.add(inboxView((current, project, path, diff) => showFile(current, file, project, path, diff), openInBrowser, (key) => page.focus(key)));
    const show = async (current, id, byPerson) => {
      widenTo(current, id);
      await Promise.all([view(current, id, byPerson && page.isShown), byPerson ? page.open({ focus: true }) : page.open()]);
    };
    const open = () => page.open({ focus: true });
    const toggle = async (current) => {
      if (!page.isShown)
        return open();
      const left = shownIn(current);
      setEditing(current, null);
      await Promise.all([page.close(), ...left === undefined ? [] : [markRead2(current, left)]]);
    };
    const filed = async (current, id) => {
      const item = itemsIn(current).find((each) => each.id === id);
      if (!isWriting(current) || item === undefined)
        return show(current, id, false);
      current.toast.info(`"${titleOf3(item)}" is in the inbox`, { action: { label: "Open", onClick: () => show(current, id, true) } });
    };
    const linked = (current, id) => {
      const item = itemsIn(current).find((each) => each.id === id);
      if (item === undefined)
        return current.toast.warning(`The inbox has no item ${id}`);
      return show(current, id, true);
    };
    const tasks = mod.views.add(tasksView(linked, (key) => tasks.focus(key)));
    const openTasks = () => tasks.open({ focus: true });
    const toggleView = async (current, shown, open) => {
      if (!shown.isShown)
        return open();
      closeField(current);
      await shown.close();
    };
    const watched = (init) => ({ ...init, render: timed(mod, `the ${init.title} widget`, init.render) });
    const reload = timed(mod, "reload", () => load(mod).then(() => toastWaiting(mod, linked)));
    const loaded = startDelivery(mod).then(() => load(mod)).then(() => toastWaiting(mod, linked, true));
    fs.onChange({ path: [store.changed, repositoriesPath(store)] }, reload);
    board.onEvent({ message: { channel } }, reload);
    board.onEvent({ message: { channel: taskChannel } }, timed(mod, "heard a task", (event) => {
      heard(mod, event);
      return toastWaiting(mod, linked);
    }));
    board.onEvent(timed(mod, "heard a mark", (event) => heardMark(mod, event).catch((error) => mod.log(`could not read the Board thread ${event.message?.thread ?? ""} that waits on the person, so Needs you keeps its last copy: ${messageOf(error)}`))));
    loadMarks(mod).catch((error) => mod.log(`could not list the Board threads that wait on the person, so Needs you lists only the ones that change before the next session start: ${messageOf(error)}`));
    mod.every(renewMs, timed(mod, "renewClaims", () => renewClaims(mod)));
    followProgress(mod);
    fs.onChange({ path: sessionsPath(mod.dataFolder) }, timed(mod, "learnSessions", () => learnSessions(mod)));
    sessions.current.onSessionStart(timed(mod, "onSessionStart", () => afterNote(mod).then(() => loadAll(mod)).then(() => toastWaiting(mod, linked, true))));
    learnSessions(mod);
    installGates(mod);
    for (const job of inboxTools(loaded, filed))
      mod.use(job);
    const web = mod.use(program({ command: ["inbox", "serve", "--data", mod.dataFolder], isService: true, isWebApp: true }));
    mod.widgets.add(watched(waitingWidget(open)));
    mod.widgets.add(watched(goalWidget(openTasks)));
    mod.widgets.add(watched(taskWidget(openTasks)));
    mod.widgets.add(watched(sessionsWidget));
    mod.hotkeys.toggle.onPress(() => toggle(mod));
    mod.hotkeys.tasks.onPress(() => toggleView(mod, tasks, openTasks));
    mod.use(slashCommand({ name: "inbox", description: "Show or hide the inbox: the proposals, options, questions, and reports agents bring you", immediate: true, reply: (_, current) => toggle(current) }));
    mod.styles.add({ kind: Paragraph, render: (current, props) => /* @__PURE__ */ h(LinkedBlock, {
      props,
      onOpen: (id) => linked(current, id)
    }) });
    mod.styles.add({ kind: List2, render: (current, props) => /* @__PURE__ */ h(LinkedBlock, {
      props,
      onOpen: (id) => linked(current, id)
    }) });
    mod.use(slashCommand({
      name: "progress",
      description: "Show this session's progress: the bars, metrics, charts, and checklists its agent keeps",
      immediate: true,
      reply: async () => {
        const markdown = progressMarkdown({ session: sessions.current.id, blocks: (await storedProgress(store, sessions.current.id))?.blocks ?? [], at: new Date().toISOString() });
        return { text: markdown, element: /* @__PURE__ */ h(ProgressCard, {
          markdown,
          isTitled: false
        }) };
      }
    }));
    mod.styles.add({ kind: ToolCall, render: (_, props) => /* @__PURE__ */ h(ProgressCall, {
      ...props
    }) });
    mod.styles.add({ kind: ToolResult, render: (_, props) => /* @__PURE__ */ h(ProgressResult, {
      ...props
    }) });
    mod.styles.add({ kind: ToolGroup, render: (_, props) => /* @__PURE__ */ h(ProgressGroup, {
      ...props
    }) });
  }
});

// ../../../../private/var/folders/t0/0bwlr70s62g8frgryzv4p4fr0000gn/T/cmod-publish-inbox-jiz86d/release/hooks/register.ts
function register(addHook, options) {
  registerMod(addHook, inbox, options);
}
export {
  register
};
