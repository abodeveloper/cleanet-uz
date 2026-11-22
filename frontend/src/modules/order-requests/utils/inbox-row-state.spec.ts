import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AI_REPLY_GRACE_MINUTES, inboxRowState } from "./inbox-row-state";

const NOW = Date.parse("2026-11-21T12:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const base = {
  status: "pending",
  callbackAt: null,
  inbox: { waitingSince: null, aiActive: false },
};

describe("qator holati — tab bilan bir qoida", () => {
  it("kutmoqda, vaqti keldi, keyinroq, AI, ishlanmoqda — har biri bitta", () => {
    expect(
      inboxRowState(
        { ...base, inbox: { waitingSince: ago(20), aiActive: false } },
        NOW,
      ),
    ).toBe("waiting");
    expect(inboxRowState({ ...base, callbackAt: ago(5) }, NOW)).toBe("due");
    expect(inboxRowState({ ...base, callbackAt: ago(-60) }, NOW)).toBe("later");
    expect(
      inboxRowState(
        { ...base, inbox: { waitingSince: ago(1), aiActive: true } },
        NOW,
      ),
    ).toBe("ai");
    expect(inboxRowState(base, NOW)).toBe("working");
    expect(inboxRowState({ ...base, status: "converted" }, NOW)).toBeNull();
  });

  it("AI 3 daqiqadan ko‘p javob bermasa — «Javob kutmoqda»; backend bilan bir xil chegara", () => {
    expect(
      inboxRowState(
        { ...base, inbox: { waitingSince: ago(5), aiActive: true } },
        NOW,
      ),
    ).toBe("waiting");
    const backend = readFileSync(
      resolve(
        __dirname,
        "../../../../../backend/src/modules/order-requests/request-inbox.ts",
      ),
      "utf8",
    );
    expect(backend).toContain(
      `AI_REPLY_GRACE_MINUTES = ${AI_REPLY_GRACE_MINUTES}`,
    );
  });
});
