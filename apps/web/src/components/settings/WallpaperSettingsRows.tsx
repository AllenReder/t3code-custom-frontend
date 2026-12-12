import type { CSSProperties } from "react";
import { useRef } from "react";
import { useGT } from "gt-react";

import {
  DEFAULT_WALLPAPER_BLUR,
  DEFAULT_WALLPAPER_DIM,
  MAX_WALLPAPER_BLUR,
  MAX_WALLPAPER_DIM,
  WALLPAPER_MAX_BYTES,
  setWallpaper,
  useWallpaperBlur,
  useWallpaperDim,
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

function WallpaperSlider({
  id,
  label,
  value,
  max,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex w-full items-center gap-3 sm:w-52">
      <output
        className="min-w-14 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
        htmlFor={id}
      >
        {value}
        {unit}
      </output>
      <input
        aria-label={label}
        className="settings-slider min-w-0 flex-1"
        id={id}
        max={max}
        min={0}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        step={1}
        style={sliderStyle(value / max)}
        type="range"
        value={value}
      />
    </div>
  );
}

export function WallpaperSettingsRows() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const revision = useWallpaperRevision();
  const [dim, setDim] = useWallpaperDim();
  const [blur, setBlur] = useWallpaperBlur();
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
          <SettingsRow
            title={gt`Wallpaper dim`}
            description={gt`Fade the wallpaper toward the background color so text stays readable.`}
            resetAction={
              dim !== DEFAULT_WALLPAPER_DIM ? (
                <SettingResetButton
                  ariaLabel={gt`Reset wallpaper dim to default`}
                  onClick={() => setDim(DEFAULT_WALLPAPER_DIM)}
                />
              ) : null
            }
            control={
              <WallpaperSlider
                id="wallpaper-dim"
                label={gt`Wallpaper dim`}
                value={dim}
                max={MAX_WALLPAPER_DIM}
                unit="%"
                onChange={setDim}
              />
            }
          />
          <SettingsRow
            title={gt`Wallpaper blur`}
            description={gt`Blur the wallpaper so it reads as a backdrop.`}
            resetAction={
              blur !== DEFAULT_WALLPAPER_BLUR ? (
                <SettingResetButton
                  ariaLabel={gt`Reset wallpaper blur to default`}
                  onClick={() => setBlur(DEFAULT_WALLPAPER_BLUR)}
                />
              ) : null
            }
            control={
              <WallpaperSlider
                id="wallpaper-blur"
                label={gt`Wallpaper blur`}
                value={blur}
                max={MAX_WALLPAPER_BLUR}
                unit="px"
                onChange={setBlur}
              />
            }
          />
        </>
      ) : null}
    </>
  );
}
