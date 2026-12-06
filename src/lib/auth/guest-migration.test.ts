import assert from "node:assert/strict";
import test from "node:test";
import { guestHandoff, NEW_ORIGIN, OLD_ORIGIN } from "./guest-migration.ts";

const guest = { id: "guest-session", guest: true };
const member = { id: "member-session", guest: false };
const secret = "test-secret";
function start(path = "/leagues?join=ABCD2345") {
  const url = new URL("/api/guest-migration/start", OLD_ORIGIN);
  url.searchParams.set("returnTo", path);
  return url;
}
function flow() {
  const old = guestHandoff(start(), undefined, guest, secret);
  const next = guestHandoff(old.location, undefined, null, secret);
  const grant = guestHandoff(next.location, old.cookie, guest, secret);
  return { old, next, grant };
}

test("same-browser Guest migration keeps the invitation and hides credentials", () => {
  const { old, next, grant } = flow();
  assert.equal(old.location.origin, NEW_ORIGIN);
  assert.equal(next.location.origin, OLD_ORIGIN);
  assert.equal(grant.location.origin, NEW_ORIGIN);
  assert.equal(grant.issue?.sessionId, guest.id);
  const end = guestHandoff(grant.location, next.cookie, null, secret);
  assert.ok(end.consume);
  assert.equal(end.consume, grant.issue.id);
  assert.equal(end.location.href, NEW_ORIGIN + "/leagues?join=ABCD2345");
  for (const hop of [old, next, grant, end]) {
    for (const value of [old.cookie!, next.cookie!, guest.id, secret]) {
      assert.ok(!hop.location.href.includes(value));
    }
  }
});

test("a forwarded start, challenge, or grant cannot swap identities", () => {
  const a = flow();
  const b = flow();
  assert.ok(a.grant.issue);
  assert.equal(
    guestHandoff(a.next.location, b.old.cookie, guest, secret).issue,
    undefined,
  );
  assert.equal(
    guestHandoff(
      a.next.location,
      a.old.cookie,
      { ...guest, id: "other" },
      secret,
    ).issue,
    undefined,
  );
  assert.notEqual(
    guestHandoff(a.grant.location, b.next.cookie, null, secret).consume,
    a.grant.issue.id,
  );
  assert.equal(
    guestHandoff(a.grant.location, undefined, null, secret).consume,
    undefined,
  );
  for (const name of ["challenge", "seal", "state", "returnTo"]) {
    const altered = new URL(a.next.location);
    altered.searchParams.set(
      name,
      name === "returnTo" ? "/help" : "a".repeat(43),
    );
    assert.equal(
      guestHandoff(altered, a.old.cookie, guest, secret).issue,
      undefined,
    );
  }
});

test("members never migrate and existing destination accounts always win", () => {
  const { old, next, grant } = flow();
  for (const identity of [member, null]) {
    assert.equal(
      guestHandoff(start(), undefined, identity, secret).cookie,
      undefined,
    );
    assert.equal(
      guestHandoff(next.location, old.cookie, identity, secret).issue,
      undefined,
    );
  }
  for (const identity of [member, guest]) {
    assert.equal(
      guestHandoff(old.location, undefined, identity, secret).cookie,
      undefined,
    );
    assert.equal(
      guestHandoff(grant.location, next.cookie, identity, secret).consume,
      undefined,
    );
  }
});

test("reject external redirects and handoff loops", () => {
  for (const target of [
    "//attacker.example",
    "/\\attacker.example",
    "/%2fexternal",
    "/api/guest-migration/start",
    "/%61pi/auth/sign-out",
    "/email/unsubscribe?token=test",
    "/auth/complete",
  ]) {
    assert.equal(
      guestHandoff(start(target), undefined, null, secret).location.href,
      NEW_ORIGIN + "/",
    );
  }
});
