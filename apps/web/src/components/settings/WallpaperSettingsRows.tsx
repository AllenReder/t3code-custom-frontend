import type { CSSProperties } from "react";
import { useRef } from "react";
import { useGT } from "gt-react";

import {
  WALLPAPER_LOOK,
  WALLPAPER_MAX_BYTES,
  type WallpaperLook,
  setWallpaper,
  useWallpaperLook,
  useWallpaperRevision,
} from "../../wallpaper";
import { Button } from "../ui/button";
import { toastManager } from "../ui/toast";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

const sliderStyle = (ratio: number) =>
  ({
    "--settings-slider-progress": `${ratio * 100}%`,
    "--settings-slider-fill-offset": `${0.5 - ratio}rem`,
  }) as CSSProperties;

function WallpaperLookRow({
  name,
  title,
  description,
  resetLabel,
}: {
  name: WallpaperLook;
  title: string;
  description: string;
  resetLabel: string;
}) {
  const { max, fallback, unit } = WALLPAPER_LOOK[name];
  const [value, setValue] = useWallpaperLook(name);
  const id = `wallpaper-${name}`;
  return (
    <SettingsRow
      title={title}
      description={description}
      resetAction={
        value !== fallback ? (
          <SettingResetButton ariaLabel={resetLabel} onClick={() => setValue(fallback)} />
        ) : null
      }
      control={
        <div className="flex w-full items-center gap-3 sm:w-52">
          <output
            className="min-w-14 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
            htmlFor={id}
          >
            {value}
            {unit}
          </output>
          <input
            aria-label={title}
            className="settings-slider min-w-0 flex-1"
            id={id}
            max={max}
            min={0}
            onChange={(event) => setValue(Number(event.currentTarget.value))}
            step={1}
            style={sliderStyle(value / max)}
            type="range"
            value={value}
          />
        </div>
      }
    />
  );
}

export function WallpaperSettingsRows() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const revision = useWallpaperRevision();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasWallpaper = revision !== null;

  const choose = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toastManager.add({ type: "error", title: gt`Choose an image file.` });
      return;
    }
    if (file.size > WALLPAPER_MAX_BYTES) {
      toastManager.add({ type: "error", title: gt`Choose an image up to 16 MB.` });
      return;
    }
    setWallpaper(file).catch(() =>
      toastManager.add({ type: "error", title: gt`Could not save the wallpaper.` }),
    );
  };

  return (
    <>
      <SettingsRow
        {...searchableSetting("wallpaper")}
        description={gt`Show an image behind the whole window. It stays on this device.`}
        control={
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              accept="image/*"
              className="hidden"
              type="file"
              onChange={(event) => {
                choose(event.currentTarget.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
            <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
              {hasWallpaper ? gt`Change image` : gt`Choose image`}
            </Button>
            {hasWallpaper ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void setWallpaper(null).catch(() =>
                    toastManager.add({ type: "error", title: gt`Could not remove the wallpaper.` }),
                  )
                }
              >
                {gt`Remove`}
              </Button>
            ) : null}
          </div>
        }
      />
      {hasWallpaper ? (
        <>
          <WallpaperLookRow
            name="dim"
            title={gt`Wallpaper dim`}
            description={gt`Fade the wallpaper toward the background color so text stays readable.`}
            resetLabel={gt`Reset wallpaper dim to default`}
          />
          <WallpaperLookRow
            name="blur"
            title={gt`Wallpaper blur`}
            description={gt`Blur the wallpaper so it reads as a backdrop.`}
            resetLabel={gt`Reset wallpaper blur to default`}
          />
          <WallpaperLookRow
            name="chatTint"
            title={gt`Chat backdrop tint`}
            description={gt`Fade the wallpaper further behind the conversation, easing out toward the sides.`}
            resetLabel={gt`Reset chat backdrop tint to default`}
          />
          <WallpaperLookRow
            name="chatBlur"
            title={gt`Chat backdrop blur`}
            description={gt`Blur the wallpaper behind the conversation to at least this much, easing out toward the sides.`}
            resetLabel={gt`Reset chat backdrop blur to default`}
          />
        </>
      ) : null}
    </>
  );
}
