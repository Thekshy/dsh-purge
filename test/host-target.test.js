import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ALL_PATCHES,
  HOST_TARGETS,
  compareHostVersion,
  hostCompat,
  patchAppliesHere,
} from "../lib/core.js";
import {
  findDesktopAppExecutable,
  isDshDesktopBetaExecutable,
  mainAppExecutableFromHelper,
} from "../lib/desktop.js";

function hostFixture(version) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-purge-host-"));
  const aiBase = path.join(root, "node_modules", "@deepseek-ai");
  fs.mkdirSync(path.join(aiBase, "dsh"), { recursive: true });
  fs.writeFileSync(
    path.join(aiBase, "dsh", "package.json"),
    JSON.stringify({ name: "@deepseek-ai/dsh", version }),
  );
  return { root, aiBase };
}

test("host targets include the tested 0.3.0 prereleases and the 0.2.1 legacy target", () => {
  assert.ok(HOST_TARGETS.includes("0.3.0-rc.2"));
  assert.ok(HOST_TARGETS.includes("0.3.0-rc.1"));
  assert.ok(HOST_TARGETS.includes("0.3.0-alpha.1"));
  assert.ok(HOST_TARGETS.includes("0.2.1-rc.2"));
});

test("compareHostVersion orders semver prereleases", () => {
  assert.equal(compareHostVersion("0.3.0-alpha.1", "0.3.0-rc.1"), -1);
  assert.equal(compareHostVersion("0.3.0-rc.1", "0.3.0-rc.2"), -1);
  assert.equal(compareHostVersion("0.3.0-rc.2", "0.2.1-rc.2"), 1);
  assert.equal(compareHostVersion("0.3.0-rc.2", "0.3.0"), -1);
  assert.equal(compareHostVersion("0.3.0", "0.3.0"), 0);
});

test("hostCompat accepts a host when it matches any declared target", () => {
  const fixture = hostFixture("0.3.0-rc.2");
  try {
    assert.equal(hostCompat(fixture.aiBase, ["0.2.1-rc.2", "0.3.0-rc.2"]).ok, true);
    assert.equal(hostCompat(fixture.aiBase, ["0.2.1-rc.2"]).ok, false);
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("macOS Helper utility processes map back to the main DSH Desktop Beta app", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-purge-helper-"));
  try {
    const app = path.join(root, "DSH Desktop Beta.app");
    const main = path.join(app, "Contents", "MacOS", "DSH Desktop Beta");
    const helper = path.join(
      app,
      "Contents",
      "Frameworks",
      "DSH Desktop Beta Helper.app",
      "Contents",
      "MacOS",
      "DSH Desktop Beta Helper",
    );
    fs.mkdirSync(path.dirname(main), { recursive: true });
    fs.mkdirSync(path.dirname(helper), { recursive: true });
    fs.writeFileSync(main, "");
    fs.writeFileSync(helper, "");

    assert.equal(isDshDesktopBetaExecutable(main), true);
    assert.equal(isDshDesktopBetaExecutable(helper), false);
    assert.equal(mainAppExecutableFromHelper(helper), main);
    assert.equal(
      findDesktopAppExecutable({
        execPath: helper,
        resourcesPath: "",
        argv: [],
        env: {},
        versions: { electron: "44.0.0" },
      }),
      main,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("maxHost patches are skipped on newer hosts and kept on legacy hosts", () => {
  const next = hostFixture("0.3.0-rc.2");
  const legacy = hostFixture("0.2.1-rc.2");
  const patch = ALL_PATCHES.find((item) => item.id === 56);
  try {
    assert.ok(patch, "legacy rewind patch exists");
    assert.equal(patchAppliesHere(patch, "web", next.aiBase), false);
    assert.equal(patchAppliesHere(patch, "web", legacy.aiBase), true);
  } finally {
    fs.rmSync(next.root, { recursive: true, force: true });
    fs.rmSync(legacy.root, { recursive: true, force: true });
  }
});
