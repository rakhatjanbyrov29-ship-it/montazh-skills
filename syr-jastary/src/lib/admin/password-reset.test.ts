import { describe, expect, it } from "vitest";
import { checkNewPassword, linkError } from "./password-reset";

describe("password reset helpers", () => {
  it("reads link errors from query or hash", () => {
    expect(linkError("https://x.dev/admin/reset-password?code=abc")).toBeNull();
    expect(linkError("https://x.dev/admin/reset-password?error=access_denied&error_code=otp_expired")).toBe("otp_expired");
    expect(linkError("https://x.dev/admin/reset-password#error=access_denied&error_code=otp_expired")).toBe("otp_expired");
    expect(linkError("https://x.dev/admin/reset-password#access_token=t&type=recovery")).toBeNull();
  });
  it("validates the new password", () => {
    expect(checkNewPassword("short", "short")).toMatch(/кемінде 8/);
    expect(checkNewPassword("long-enough-1", "long-enough-2")).toMatch(/сәйкес/);
    expect(checkNewPassword("long-enough-1", "long-enough-1")).toBeNull();
  });
});
