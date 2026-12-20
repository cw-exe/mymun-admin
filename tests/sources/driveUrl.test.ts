import { describe, it, expect } from "vitest";
import { parseDriveInput } from "@/lib/sources/driveUrl";

describe("parseDriveInput", () => {
  it("accepts a bare file ID", () => {
    const r = parseDriveInput("17ztX-Zw5V8LvpqSXchmmvFM2kT-6c6MO");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.ref.fileId).toBe("17ztX-Zw5V8LvpqSXchmmvFM2kT-6c6MO");
  });

  it("extracts ID from a spreadsheets URL", () => {
    const r = parseDriveInput("https://docs.google.com/spreadsheets/d/17ztX-Zw5V8LvpqSXchmmvFM2kT-6c6MO/edit?usp=sharing");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.ref.fileId).toBe("17ztX-Zw5V8LvpqSXchmmvFM2kT-6c6MO");
  });

  it("extracts ID from a drive/file URL", () => {
    const r = parseDriveInput("https://drive.google.com/file/d/17ztX-Zw5V8LvpqSXchmmvFM2kT-6c6MO/view");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.ref.fileId).toBe("17ztX-Zw5V8LvpqSXchmmvFM2kT-6c6MO");
  });

  it("extracts ID from a drive/open?id= URL", () => {
    const r = parseDriveInput("https://drive.google.com/open?id=17ztX-Zw5V8LvpqSXchmmvFM2kT-6c6MO");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.ref.fileId).toBe("17ztX-Zw5V8LvpqSXchmmvFM2kT-6c6MO");
  });

  it("rejects non-Google hosts", () => {
    const r = parseDriveInput("https://evil.example/spreadsheets/d/aaaaaaaaaaaaaaaaaaaaaaaaa/edit");
    expect(r.ok).toBe(false);
  });

  it("rejects non-https URLs", () => {
    const r = parseDriveInput("http://docs.google.com/spreadsheets/d/aaaaaaaaaaaaaaaaaaaaaaaaa/edit");
    expect(r.ok).toBe(false);
  });

  it("rejects empty input", () => {
    expect(parseDriveInput("").ok).toBe(false);
  });

  it("rejects garbage", () => {
    expect(parseDriveInput("not a url").ok).toBe(false);
  });
});
