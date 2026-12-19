import { expect, it, vi } from "vite-plus/test";

import { render } from "../test/render";
import { drawDom } from "./components/liquid-glass/dom-snapshot";
import {
  notifyLiveGlassDraw,
  watchGlassScroll,
  watchLiveScene,
} from "./components/liquid-glass/live-scene";
import { ScrollArea } from "./components/ui/scroll-area";
import "./index.css";

it("reuses a streaming spacer only while nothing inside its clip paints", async () => {
  await using screen = await render(
    <div className="size-32">
      <div data-testid="spacer" className="h-12 overflow-clip">
        <div data-testid="line" className="pt-20">
          Reply
        </div>
      </div>
    </div>,
  );
  const spacer = screen.getByTestId("spacer").element();
  const line = screen.getByTestId("line").element();
  const region = spacer.getBoundingClientRect();
  const ctx = document.createElement("canvas").getContext("2d")!;
  const capture = () => {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    return drawDom(ctx, screen.container, { origin: region, region, keepBlurs: true });
  };
  const empty = capture();
  expect(empty).not.toBeNull();
  spacer.style.height = "64px";
  expect(capture()).toBe(empty);
  line.style.backgroundColor = "red";
  const painted = capture();
  expect(painted).not.toBe(empty);
  spacer.style.height = "24px";
  expect(capture()).not.toBe(painted);
  line.style.paddingTop = "0";
  expect(capture()).toBeNull();
});

it("ignores a growing row below the viewport until it scrolls in and back out", async () => {
  await using screen = await render(
    <div data-testid="viewport" className="size-32 overflow-auto">
      <div data-testid="row" className="mt-40 leading-6">
        Reply
      </div>
    </div>,
  );
  const viewport = screen.getByTestId("viewport").element();
  const row = screen.getByTestId("row").element();
  const wake = vi.fn();
  const watcher = watchLiveScene(
    () => [],
    wake,
    () => [viewport],
    "auto",
  );
  const region = viewport.getBoundingClientRect();
  const ctx = document.createElement("canvas").getContext("2d")!;
  const capture = () => drawDom(ctx, screen.container, { origin: region, region, scene: watcher });
  try {
    watcher.setEnabled(true);
    capture();
    const height = row.getBoundingClientRect().height;
    row.textContent = "More words in the streaming reply ".repeat(12);
    await Promise.resolve();
    expect(row.getBoundingClientRect().height).toBeGreaterThan(height);
    expect(wake).not.toHaveBeenCalled();
    viewport.scrollTop = 8;
    expect(watcher.sees(viewport)).toBe(false);
    viewport.scrollTop = 96;
    expect(watcher.sees(viewport)).toBe(true);
    capture();
    row.textContent = "Visible reply ".repeat(20);
    await vi.waitFor(() => expect(wake).toHaveBeenCalled());
    viewport.scrollTop = 0;
    expect(watcher.sees(viewport)).toBe(true);
    capture();
    expect(watcher.sees(viewport)).toBe(false);
  } finally {
    watcher.stop();
  }
});

it("updates a nested control only from its last completed backdrop", async () => {
  await using screen = await render(
    <div data-glass-host="" className="relative isolate size-32">
      <canvas className="absolute inset-0 size-full" />
      <button type="button" data-glass-host="" className="absolute inset-4">
        Open
      </button>
      <canvas className="absolute inset-0 size-full" />
    </div>,
  );
  const [lower, upper] = screen.container.querySelectorAll("canvas");
  const button = screen.getByRole("button").element();
  const wake = vi.fn();
  const scene = watchLiveScene(() => [button], wake, undefined, "auto");
  const region = button.getBoundingClientRect();
  const ctx = document.createElement("canvas").getContext("2d")!;
  const capture = (skip: (node: Element) => boolean) =>
    drawDom(ctx, screen.container, { scene, origin: region, region, under: button, skip });
  try {
    scene.setEnabled(true);
    capture((node) => node === button);
    notifyLiveGlassDraw(upper!);
    expect(wake).not.toHaveBeenCalled();
    expect(() =>
      capture((node) => {
        if (node === button) throw new Error("interrupted");
        return node === lower;
      }),
    ).toThrow("interrupted");
    notifyLiveGlassDraw(lower!);
    notifyLiveGlassDraw(lower!);
    expect(wake).toHaveBeenCalledTimes(1);

    capture((node) => node === button || node === lower);
    notifyLiveGlassDraw(lower!);
    expect(wake).toHaveBeenCalledTimes(1);
    expect(scene.active()).toBe(false);
  } finally {
    scene.stop();
  }
});

it("wakes for a late video frame only while the video is in the last capture", async () => {
  await using screen = await render(
    <div>
      <video muted className="block size-24" />
      <div data-testid="below" className="size-24" />
    </div>,
  );
  const video = screen.container.querySelector("video")!;
  const below = screen.getByTestId("below").element();
  const watcher = watchLiveScene(() => [screen.container], vi.fn());
  const ctx = document.createElement("canvas").getContext("2d")!;
  const capture = (region: DOMRect) => {
    drawDom(ctx, screen.container, { origin: region, region, scene: watcher });
  };
  try {
    watcher.setEnabled(true);
    capture(video.getBoundingClientRect());
    expect(watcher.active()).toBe(false);
    video.dispatchEvent(new Event("loadeddata"));
    expect(watcher.active()).toBe(true);

    capture(below.getBoundingClientRect());
    video.dispatchEvent(new Event("playing"));
    expect(watcher.active()).toBe(false);
  } finally {
    watcher.stop();
  }
});

it("refreshes glass over a scrolling sidebar and leaves the adjacent chat asleep", async () => {
  await using screen = await render(
    <div className="relative h-48 w-96">
      <div data-testid="sidebar" className="size-48">
        <ScrollArea hideScrollbars scrollFade>
          <div className="h-96" />
        </ScrollArea>
      </div>
      <div data-testid="menu" className="absolute top-4 left-4 size-40" />
      <div data-testid="chat" className="absolute top-0 left-64 size-24" />
    </div>,
  );
  const viewport = screen.container.querySelector<HTMLElement>(
    '[data-slot="scroll-area-viewport"]',
  )!;
  const menu = screen.getByTestId("menu").element();
  const chat = screen.getByTestId("chat").element();
  const wakeMenu = vi.fn();
  const wakeChat = vi.fn();
  const overlay = watchLiveScene(() => [menu], wakeMenu, undefined, "auto");
  const adjacent = watchLiveScene(() => [chat], wakeChat, undefined, "auto");
  const ctx = document.createElement("canvas").getContext("2d")!;
  const capture = (host: Element, scene: typeof overlay) => {
    const region = host.getBoundingClientRect();
    drawDom(ctx, screen.container, { origin: region, region, scene, under: host });
  };
  const unwatch = watchGlassScroll((_, touches) => {
    if (touches(menu)) overlay.poke();
    if (touches(chat)) adjacent.poke();
  });
  try {
    overlay.setEnabled(true);
    adjacent.setEnabled(true);
    capture(menu, overlay);
    capture(chat, adjacent);
    viewport.scrollTop = 48;
    await vi.waitFor(() => expect(wakeMenu).toHaveBeenCalled());
    expect(viewport.style.getPropertyValue("--scroll-area-overflow-y-start")).toBe("48px");
    expect(wakeChat).not.toHaveBeenCalled();
    expect(adjacent.active()).toBe(false);

    screen.getByTestId("sidebar").element().style.transform = "translateX(256px)";
    await vi.waitFor(() => expect(wakeChat).toHaveBeenCalled());
  } finally {
    unwatch();
    overlay.stop();
    adjacent.stop();
  }
});

it("tracks hidden rows that can shift another row into the capture", async () => {
  await using screen = await render(
    <div>
      <div data-testid="banner" hidden className="h-16" />
      <div data-testid="row" className="h-16 bg-accent" />
      <div data-testid="region" className="h-16" />
    </div>,
  );
  const banner = screen.getByTestId("banner").element();
  const row = screen.getByTestId("row").element();
  const region = screen.getByTestId("region").element().getBoundingClientRect();
  const wake = vi.fn();
  const scene = watchLiveScene(
    () => [],
    wake,
    () => [screen.container],
    "auto",
  );
  const ctx = document.createElement("canvas").getContext("2d")!;
  try {
    scene.setEnabled(true);
    drawDom(ctx, screen.container, { origin: region, region, scene });
    banner.removeAttribute("hidden");
    await Promise.resolve();
    expect(banner.getBoundingClientRect().bottom).toBe(region.top);
    expect(row.getBoundingClientRect().top).toBe(region.top);
    expect(wake).toHaveBeenCalled();
  } finally {
    scene.stop();
  }
});

it("reuses clipped text but tracks spacing and wrapping that move the next row", async () => {
  await using screen = await render(
    <div>
      <div data-testid="row" className="w-32 overflow-hidden leading-6">
        Short
      </div>
      <div data-testid="next" className="h-16">
        Behind the glass
      </div>
    </div>,
  );
  const row = screen.getByTestId("row").element();
  const next = screen.getByTestId("next").element();
  const region = next.getBoundingClientRect();
  const wake = vi.fn();
  const watcher = watchLiveScene(
    () => [],
    wake,
    () => [next],
    "auto",
  );
  const ctx = document.createElement("canvas").getContext("2d")!;
  const capture = () => drawDom(ctx, screen.container, { origin: region, region, scene: watcher });
  try {
    watcher.setEnabled(true);
    capture();
    row.textContent = "Still short";
    await Promise.resolve();
    expect(wake).not.toHaveBeenCalled();
    row.style.marginBottom = "12px";
    await Promise.resolve();
    expect(next.getBoundingClientRect().top).toBe(region.top + 12);
    expect(wake).toHaveBeenCalled();
    capture();
    wake.mockClear();
    row.textContent = "Wrap onto the next line ".repeat(8);
    await vi.waitFor(() => expect(wake).toHaveBeenCalled());
    expect(next.getBoundingClientRect().top).toBeGreaterThan(region.top + 12);
    capture();
    expect(watcher.active()).toBe(false);
  } finally {
    watcher.stop();
  }
});

it.each(["existing", "inserted"])(
  "follows an animation on an %s row after a static change",
  async (kind) => {
    await using screen = await render(
      <div data-testid="panel" className="size-32">
        <div data-testid="row" className="size-12" />
      </div>,
    );
    const panel = screen.getByTestId("panel").element();
    const row = screen.getByTestId("row").element();
    const wrapper = document.createElement("div");
    if (kind === "inserted") wrapper.append(row);
    const scene = watchLiveScene(
      () => [],
      vi.fn(),
      () => [panel],
      "auto",
    );
    const region = panel.getBoundingClientRect();
    const ctx = document.createElement("canvas").getContext("2d")!;
    const capture = () => drawDom(ctx, screen.container, { origin: region, region, scene });
    scene.setEnabled(true);
    capture();
    panel.style.backgroundColor = "red";
    if (kind === "inserted") panel.append(wrapper);
    const motion = row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1000 });
    try {
      if (kind === "existing") row.dataset.moving = "";
      await Promise.resolve();
      capture();
      expect(scene.active(undefined, true)).toBe(true);
    } finally {
      motion.cancel();
      scene.stop();
    }
  },
);
