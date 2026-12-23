import { describe, expect, it } from "vitest";
import {
  canCashOut,
  hasOpenProtectedOrder,
  protectedLinkView,
  type ProtectedOrderStatusInput,
} from "../src/domain/protected-link-status";
import { LINK_STATUSES } from "../src/domain/status";

function order(
  state: ProtectedOrderStatusInput["state"],
  paidAt = 100,
  refundedTotal = "0",
): ProtectedOrderStatusInput {
  return { state, paidAt, refundedTotal };
}

describe("protectedLinkView", () => {
  it("returns null for unprotected links", () => {
    expect(protectedLinkView({ status: "active", protected: false }, [], "seller")).toBeNull();
    expect(protectedLinkView({ status: "paid" }, [], "buyer")).toBeNull();
  });

  it("handles awaiting_payment when no orders exist", () => {
    expect(protectedLinkView({ status: "active", protected: true }, [], "seller")?.protection).toBe(
      "awaiting_payment",
    );
  });

  it("renders expected states for seller and buyer audiences", () => {
    const heldSeller = protectedLinkView(
      { status: "active", protected: true },
      [order("held")],
      "seller",
    );
    expect(heldSeller).toEqual({
      protection: "held",
      label: "Held by the contract: accept it to get paid",
      tone: "wait",
      duplicates: 0,
    });

    const heldBuyer = protectedLinkView(
      { status: "active", protected: true },
      [order("held")],
      "buyer",
    );
    expect(heldBuyer).toEqual({
      protection: "held",
      label: "Held safely: waiting for the seller to accept",
      tone: "wait",
      duplicates: 0,
    });

    const acceptedBuyer = protectedLinkView(
      { status: "active", protected: true },
      [order("accepted")],
      "buyer",
    );
    expect(acceptedBuyer?.label).toBe("Seller accepted");

    const releasedSeller = protectedLinkView(
      { status: "paid", protected: true },
      [order("released")],
      "seller",
    );
    expect(releasedSeller).toEqual({
      protection: "released",
      label: "Paid out to you",
      tone: "ok",
      duplicates: 0,
    });

    const refundedSeller = protectedLinkView(
      { status: "active", protected: true },
      [order("refunded", 100, "50")],
      "seller",
    );
    expect(refundedSeller?.protection).toBe("refunded");
    expect(refundedSeller?.tone).toBe("bad");

    const reclaimedBuyer = protectedLinkView(
      { status: "active", protected: true },
      [order("reclaimed")],
      "buyer",
    );
    expect(reclaimedBuyer?.label).toBe("You took your money back");
  });

  it("reports part_refunded while accepted and counts open duplicate orders", () => {
    const view = protectedLinkView(
      { status: "active", protected: true },
      [order("held", 100), order("accepted", 200, "5.00")],
      "seller",
    );
    expect(view?.protection).toBe("part_refunded");
    expect(view?.duplicates).toBe(1);
    expect(view?.label).toBe("Partly refunded");
  });

  it("never labels held or accepted as settled or as a paid link state", () => {
    const heldBuyer = protectedLinkView(
      { status: "active", protected: true },
      [order("held")],
      "buyer",
    )!;
    const acceptedBuyer = protectedLinkView(
      { status: "active", protected: true },
      [order("accepted")],
      "buyer",
    )!;
    for (const label of [heldBuyer.label.toLowerCase(), acceptedBuyer.label.toLowerCase()]) {
      expect(label).not.toContain("paid");
      expect(label).not.toContain("settled");
    }
  });

  it("leaves LINK_STATUSES unchanged", () => {
    expect([...LINK_STATUSES]).toEqual([
      "active",
      "paid",
      "underpaid",
      "expired",
      "cancelled",
      "offramp_pending",
      "offramp_settled",
      "offramp_failed",
    ]);
  });
});

describe("hasOpenProtectedOrder and canCashOut", () => {
  it("detects open orders accurately", () => {
    expect(hasOpenProtectedOrder([])).toBe(false);
    expect(hasOpenProtectedOrder([order("released"), order("reclaimed")])).toBe(false);
    expect(hasOpenProtectedOrder([order("held")])).toBe(true);
    expect(hasOpenProtectedOrder([order("accepted")])).toBe(true);
  });

  it("allows cash-out for unprotected links and only paid protected links", () => {
    expect(canCashOut({ status: "paid", protected: false })).toBe(true);
    expect(canCashOut({ status: "active", protected: true }, [order("held")])).toBe(false);
    expect(canCashOut({ status: "active", protected: true }, [order("accepted")])).toBe(false);
    expect(canCashOut({ status: "paid", protected: true }, [order("released")])).toBe(true);
  });
});
