import { describe, expect, it } from "vitest";
import { localDevelopmentUser } from "./local-access";

describe("Local UI access", () => {
  it.each(["http://localhost:8080/", "http://127.0.0.1:5173/", "http://[::1]:5173/"])("allows development on loopback: %s", (url) => {
    expect(localDevelopmentUser(true, url)?.userId).toBe("local-development");
  });
  it.each(["http://localhost:8080/", "http://127.0.0.1:5173/", "http://[::1]:5173/"])("requires identity in production even on loopback: %s", (url) => {
    expect(localDevelopmentUser(false, url)).toBeNull();
  });
  it.each([
    "https://guardiao-assistente-brr.lovable.app/",
    "https://id-preview--83ac308c-516e-47c0-9ea7-fd0650d1ebf5.lovable.app/",
    "http://localhost.example.com/",
    "http://192.168.1.2:5173/",
    "file:///localhost",
    "invalid",
  ])("does not bypass identity outside local HTTP development: %s", (url) => {
    expect(localDevelopmentUser(true, url)).toBeNull();
  });
});