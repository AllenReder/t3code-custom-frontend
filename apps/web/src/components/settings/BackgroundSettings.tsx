import { msg, useGT, useMessages, type Msg } from "gt-react";
import { ImageIcon } from "lucide-react";
import { useRef, useState, type ChangeEvent, type CSSProperties } from "react";

import { hexToHsv, hsvToHex, type HsvColor } from "../../lib/color";
import { useWallpaperImageUrl } from "../../wallpaper/useWallpaperImageUrl";
import {
  importWallpaperImage,
  MAX_WALLPAPER_DIM,
  NO_WALLPAPER,
  updateWallpaperImage,
  useWallpaper,
  writeWallpaper,
  type Wallpaper,
  type WallpaperFit,
} from "../../wallpaper/wallpaper";
import { WALLPAPER_MAX_EDGE } from "../../wallpaper/wallpaperImages";
import { Button } from "../ui/button";
import { ColorHueSlider, ColorSaturationValuePlane } from "../ui/color-picker";
import { Input } from "../ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Spinner } from "../ui/spinner";
import { toastManager } from "../ui/toast";
import { SettingResetButton, SettingsRow, SettingsSection } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

type ImageWallpaper = Extract<Wallpaper, { _tag: "Image" }>;

const DEFAULT_BACKGROUND_COLOR = "#4f46e5";

const MODE_LABELS: Record<Wallpaper["_tag"], string | Msg> = {
  None: msg("None"),
  Color: msg("Color"),
  Image: msg("Image"),
};

const FIT_LABELS: Record<WallpaperFit, string | Msg> = {
  cover: msg({ context: "background picture fit, crops to fill the window" })`Fill`,
  contain: msg({ context: "background picture fit, shows the whole picture" })`Fit`,
  tile: msg({ context: "background picture fit, repeats the picture" })`Tile`,
};

function BackgroundColorPanel({ label, color }: { label: string; color: string }) {
  const gt = useGT();
  const [hsv, setHsv] = useState(() => hexToHsv(color));
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const currentColor = hsvToHex(hsv.h, hsv.s, hsv.v);
  const changeHsv = (next: HsvColor) => {
    setHsv(next);
    setHexDraft(null);
    writeWallpaper({ _tag: "Color", color: hsvToHex(next.h, next.s, next.v) });
  };
  return (
    <div className="w-56 bg-popover">
      <ColorSaturationValuePlane label={label} value={hsv} onChange={changeHsv} variant="edge" />
      <div className="grid gap-3 p-3">
        <ColorHueSlider
          label={gt`${{ label }} hue`}
          value={hsv.h}
          onChange={(h) => changeHsv({ ...hsv, h })}
        />
        <Input
          nativeInput
          size="compact"
          font="mono"
          aria-label={gt`${{ label }} hex value`}
          spellCheck={false}
          value={hexDraft ?? currentColor}
          onChange={(event) => {
            const next = event.currentTarget.value;
            setHexDraft(next);
            if (!/^#[\da-f]{6}$/i.test(next)) return;
            setHsv(hexToHsv(next));
            writeWallpaper({ _tag: "Color", color: next.toLowerCase() });
          }}
          onBlur={() => setHexDraft(null)}
        />
      </div>
    </div>
  );
}

function BackgroundColorRow({ color }: { color: string }) {
  const gt = useGT();
  const label = gt`Background color`;
  return (
    <SettingsRow
      title={label}
      devicePreference
      control={
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">{color}</span>
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  aria-label={gt`Choose background color`}
                  style={{ backgroundColor: color }}
                />
              }
            />
            <PopoverPopup side="bottom" align="end" sideOffset={6} padding="none">
              <BackgroundColorPanel label={label} color={color} />
            </PopoverPopup>
          </Popover>
        </div>
      }
    />
  );
}

function BackgroundImageRows({
  image,
  onRemove,
}: {
  image: ImageWallpaper | null;
  onRemove: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const previewUrl = useWallpaperImageUrl(image?.imageId ?? null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const dimPercent = Math.round((image?.dim ?? 0) * 100);
  const maxDimPercent = Math.round(MAX_WALLPAPER_DIM * 100);
  const dimSliderStyle = {
    "--settings-slider-progress": `${(dimPercent / maxDimPercent) * 100}%`,
    "--settings-slider-fill-offset": `${0.5 - dimPercent / maxDimPercent}rem`,
  } as CSSProperties;

  const importFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    // Clearing the input lets the same file be chosen again.
    event.currentTarget.value = "";
    if (file === undefined) return;
    setImporting(true);
    importWallpaperImage(file).then(
      () => setImporting(false),
      (error: unknown) => {
        console.error("[WALLPAPER] Could not import the image.", error);
        setImporting(false);
        toastManager.add({
          type: "error",
          title: gt`Couldn't use that image`,
          description: gt`The file could not be read or saved.`,
        });
      },
    );
  };

  return (
    <>
      <SettingsRow
        title={gt`Background image`}
        description={gt`Large pictures are scaled down to fit within ${{ pixels: WALLPAPER_MAX_EDGE }} pixels.`}
        devicePreference
        control={
          <div className="flex items-center gap-2">
            {previewUrl !== null ? (
              <img
                alt=""
                src={previewUrl}
                className="h-8 w-12 rounded-md border border-border object-cover"
              />
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={importing}
              onClick={() => fileInput.current?.click()}
            >
              {importing ? <Spinner /> : <ImageIcon aria-hidden />}
              {image === null ? gt`Choose image` : gt`Replace image`}
            </Button>
            {image !== null ? (
              <Button type="button" size="sm" variant="ghost-muted" onClick={onRemove}>
                {gt`Remove`}
              </Button>
            ) : null}
            <input ref={fileInput} type="file" accept="image/*" hidden onChange={importFile} />
          </div>
        }
      />
      {image !== null ? (
        <>
          <SettingsRow
            title={gt`Image fit`}
            description={gt`Fill crops the picture to cover the window, Fit shows all of it, and Tile repeats it.`}
            devicePreference
            control={
              <div className="w-full sm:w-40">
                <Select
                  value={image.fit}
                  onValueChange={(fit) => {
                    if (fit === "cover" || fit === "contain" || fit === "tile")
                      updateWallpaperImage({ fit });
                  }}
                >
                  <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Image fit`}>
                    <SelectValue>{m(FIT_LABELS[image.fit])}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup align="end" alignItemWithTrigger={false}>
                    <SelectItem value="cover">{m(FIT_LABELS.cover)}</SelectItem>
                    <SelectItem value="contain">{m(FIT_LABELS.contain)}</SelectItem>
                    <SelectItem value="tile">{m(FIT_LABELS.tile)}</SelectItem>
                  </SelectPopup>
                </Select>
              </div>
            }
          />
          <SettingsRow
            title={gt`Dim image`}
            description={gt`Darken the picture so text stays readable.`}
            devicePreference
            control={
              <div className="flex w-full items-center gap-3 sm:w-52">
                <output
                  className="min-w-12 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
                  htmlFor="background-dim"
                >
                  {dimPercent}%
                </output>
                <input
                  aria-label={gt`Dim image`}
                  className="settings-slider min-w-0 flex-1"
                  id="background-dim"
                  max={maxDimPercent}
                  min={0}
                  onChange={(event) => {
                    const percent = Number(event.currentTarget.value);
                    if (Number.isInteger(percent) && percent >= 0 && percent <= maxDimPercent) {
                      updateWallpaperImage({ dim: percent / 100 });
                    }
                  }}
                  step={5}
                  style={dimSliderStyle}
                  type="range"
                  value={dimPercent}
                />
              </div>
            }
          />
        </>
      ) : null}
    </>
  );
}

export function BackgroundSection() {
  const gt = useGT();
  const m = useMessages();
  const searchableSetting = useSearchableSetting();
  const wallpaper = useWallpaper();
  // The setting only names an image once one is stored, so choosing Image first shows the
  // picker while the previous background stays.
  const [choosingImage, setChoosingImage] = useState(false);
  const mode = choosingImage ? "Image" : wallpaper._tag;

  const reset = () => {
    setChoosingImage(false);
    writeWallpaper(NO_WALLPAPER);
  };

  return (
    <SettingsSection id="appearance-background" title={gt`Background`}>
      <SettingsRow
        {...searchableSetting("app-background")}
        description={gt`Show nothing, a solid color, or a picture behind the app. Saved on this device.`}
        devicePreference
        resetAction={
          wallpaper._tag !== "None" ? (
            <SettingResetButton ariaLabel={gt`Reset background to default`} onClick={reset} />
          ) : null
        }
        control={
          <div className="w-full sm:w-40">
            <Select
              value={mode}
              onValueChange={(next) => {
                if (next !== "None" && next !== "Color" && next !== "Image") return;
                setChoosingImage(next === "Image");
                if (next === "None") writeWallpaper(NO_WALLPAPER);
                else if (next === "Color" && wallpaper._tag !== "Color")
                  writeWallpaper({ _tag: "Color", color: DEFAULT_BACKGROUND_COLOR });
              }}
            >
              <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`App background`}>
                <SelectValue>{m(MODE_LABELS[mode])}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                <SelectItem value="None">{m(MODE_LABELS.None)}</SelectItem>
                <SelectItem value="Color">{m(MODE_LABELS.Color)}</SelectItem>
                <SelectItem value="Image">{m(MODE_LABELS.Image)}</SelectItem>
              </SelectPopup>
            </Select>
          </div>
        }
      />
      {!choosingImage && wallpaper._tag === "Color" ? (
        <BackgroundColorRow color={wallpaper.color} />
      ) : null}
      {mode === "Image" ? (
        <BackgroundImageRows
          image={wallpaper._tag === "Image" ? wallpaper : null}
          onRemove={reset}
        />
      ) : null}
    </SettingsSection>
  );
}
