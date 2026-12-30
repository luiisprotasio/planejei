import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import indexHtml from "../index.html?raw";
import { App } from "./App.tsx";
import { phoneOf } from "./install.ts";

const CHROME = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const WEBVIEW = "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const IPHONE_APP = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

const using = (userAgent: string) => vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const popup = () => screen.queryByRole("dialog");
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

/** What the browser and the script of index.html do. */
function offer() {
  const prompt = vi.fn(() => Promise.resolve());
  act(() => {
    window.installEvent = Object.assign(new Event("beforeinstallprompt"), { prompt });
    window.dispatchEvent(new Event("planejei:install"));
  });
  return prompt;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  window.installEvent = null;
});

test.each([
  ["Chrome on Android", CHROME, 5, "android"],
  ["a browser inside an Android app", WEBVIEW, 5, "android-app"],
  ["Safari on iPhone", IPHONE, 5, "ios"],
  ["a browser inside an iPhone app", IPHONE_APP, 5, "ios-app"],
  ["iPad, which says it is a Mac", MAC, 5, "ios"],
  ["Mac", MAC, 0, null],
  ["Linux", LINUX, 0, null],
])("%s", (_, userAgent, touchPoints, phone) => {
  expect(phoneOf(userAgent, touchPoints)).toBe(phone);
});

test("index.html keeps the offer of the browser, even before the site starts", () => {
  const script = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => code!).find((code) => code.includes("beforeinstallprompt"))!;
  new Function(script)();
  const event = new Event("beforeinstallprompt", { cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(window.installEvent).toBe(event);
});

describe("on Android", () => {
  test("opens with the button that installs, only once", () => {
    using(CHROME);
    const prompt = offer();
    const { unmount } = render(<App />);
    wait(0);
    expect(popup()!.textContent).toContain("Instalar o Planejei");
    click("Instalar");
    expect(prompt).toHaveBeenCalledOnce();
    expect(popup()).toBeNull();
    unmount();
    render(<App />);
    wait(5000);
    expect(popup()).toBeNull();
  });

  test("shows the steps when the browser does not offer the button, and changes when it does", () => {
    using(CHROME);
    render(<App />);
    wait(1000);
    expect(popup()).toBeNull();
    wait(500);
    expect(within(popup()!).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Instalar" })).toBeNull();
    offer();
    expect(within(popup()!).queryByRole("list")).toBeNull();
    expect(screen.getByRole("button", { name: "Instalar" })).toBeTruthy();
  });

  test("after a no, the footer still installs, until the app is installed", () => {
    using(CHROME);
    const prompt = offer();
    render(<App />);
    wait(0);
    click("Agora não");
    expect(popup()).toBeNull();
    click("Instalar app");
    click("Instalar");
    expect(prompt).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Instalar app" })).toBeTruthy();
  });
});

describe("on iPhone", () => {
  test("tells how to add it to the home screen, and reminds of the plan only when there is one", () => {
    using(IPHONE);
    render(<App />);
    wait(0);
    expect(popup()!.textContent).toContain("Adicionar à Tela de Início");
    expect(within(popup()!).getAllByRole("listitem")).toHaveLength(3);
    expect(popup()!.textContent).not.toContain("exporte o CSV");
    click("Entendi");
    expect(popup()).toBeNull();
    expect(screen.getByRole("button", { name: "Adicionar à Tela de Início" })).toBeTruthy();
  });

  test("inside another app, sends to Safari first", () => {
    using(IPHONE_APP);
    render(<App />);
    wait(0);
    expect(within(popup()!).getAllByRole("listitem")[0]!.textContent).toBe("Abra este site no Safari.");
  });
});

describe("nothing appears", () => {
  const nothing = () => {
    render(<App />);
    wait(5000);
    expect(popup()).toBeNull();
    expect(screen.queryByRole("button", { name: /Instalar app|Tela de Início/ })).toBeNull();
  };

  test("on a computer, even when the browser offers it", () => {
    using(LINUX);
    offer();
    nothing();
  });

  test("inside the installed app", () => {
    using(CHROME);
    const real = window.matchMedia;
    vi.stubGlobal("matchMedia", (query: string) =>
      query.includes("standalone") ? { ...real(query), matches: true } : real(query),
    );
    nothing();
  });
});

test("the plan and the subjects are not interrupted, and blocked storage does not repeat the window", () => {
  using(IPHONE);
  location.hash = "#/consulta";
  const { unmount } = render(<App />);
  wait(5000);
  expect(popup()).toBeNull();
  unmount();
  location.hash = "";
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("blocked", "SecurityError");
  });
  render(<App />);
  wait(5000);
  expect(popup()).toBeNull();
  expect(screen.getByRole("button", { name: "Adicionar à Tela de Início" })).toBeTruthy();
});

test("with the storage full, the answer lasts until the page closes", () => {
  using(CHROME);
  offer();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  render(<App />);
  wait(0);
  click("Instalar");
  wait(5000);
  expect(popup()).toBeNull();
});

test("once installed, the option leaves", () => {
  using(CHROME);
  render(<App />);
  expect(screen.getByRole("button", { name: "Instalar app" })).toBeTruthy();
  act(() => void window.dispatchEvent(new Event("appinstalled")));
  expect(screen.queryByRole("button", { name: "Instalar app" })).toBeNull();
});
