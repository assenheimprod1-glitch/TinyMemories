import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn() }));
vi.mock("@/lib/supabase/config", () => ({ configured: true }));
vi.mock("@/lib/supabase/server", () => ({ serverClient: async () => ({ auth }) }));

import { GET } from "@/app/auth/callback/route";

const callback = (query: string) => GET(new Request(`http://127.0.0.1:3000/auth/callback?${query}`));

beforeEach(() => {
  vi.resetAllMocks();
  auth.exchangeCodeForSession.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ error: null });
});

describe("auth callback", () => {
  it("exchanges the OAuth code and redirects on the current origin", async () => {
    const response = await callback("code=example&next=https://example.org");
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("example");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/auth/complete");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("preserves email confirmation with a token hash", async () => {
    const response = await callback("token_hash=email-example");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: "email-example" });
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe("/auth/complete");
  });

  it("returns to sign-in after cancellation or a failed exchange", async () => {
    const denied = await callback("error=access_denied&code=unused");
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(denied.headers.get("location")).toBe("/auth?error=oauth");
    auth.exchangeCodeForSession.mockRejectedValue(new Error("Network interruption"));
    const failed = await callback("code=example");
    expect(failed.headers.get("location")).toBe("/auth?error=oauth");
  });
});
