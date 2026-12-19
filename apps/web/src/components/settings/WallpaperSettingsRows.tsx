import { useRef } from "react";
import { useGT } from "gt-react";

import {
  DEFAULT_CHAT_SURFACE,
  DEFAULT_PANEL_READABILITY,
  WALLPAPER_LOOK,
  WALLPAPER_MAX_BYTES,
  type PanelReadability,
  type WallpaperLook,
  setWallpaper,
  useChatSurface,
  usePanelReadability,
  useWallpaperLook,
} from "../../wallpaper";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { toastManager } from "../ui/toast";
import { SettingSlider } from "./SettingSlider";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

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
          <SettingSlider
            id={id}
            label={title}
            max={max}
            min={0}
            onChange={setValue}
            step={1}
            value={value}
          />
        </div>
      }
    />
  );
}

function ChatSurfaceRow() {
  const gt = useGT();
  const [surface, setSurface] = useChatSurface();
  const lane = gt`Band`;
  const turn = gt`Turn cards`;
  return (
    <SettingsRow
      title={gt`Chat backdrop`}
      description={gt`Blur and tint the wallpaper in one band behind the conversation, or in a card behind each agent turn.`}
      resetAction={
        surface !== DEFAULT_CHAT_SURFACE ? (
          <SettingResetButton
            ariaLabel={gt`Reset chat backdrop to default`}
            onClick={() => setSurface(DEFAULT_CHAT_SURFACE)}
          />
        ) : null
      }
      control={
        <div className="w-full sm:w-40">
          <Select
            value={surface}
            onValueChange={(value) => {
              if (value === "lane" || value === "turn") setSurface(value);
            }}
          >
            <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Chat backdrop`}>
              <SelectValue>{surface === "lane" ? lane : turn}</SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              <SelectItem value="lane">{lane}</SelectItem>
              <SelectItem value="turn">{gt`Turn cards (default)`}</SelectItem>
            </SelectPopup>
          </Select>
        </div>
      }
    />
  );
}

function PanelReadabilityRow() {
  const gt = useGT();
  const [readability, setReadability] = usePanelReadability();
  const searchableSetting = useSearchableSetting();
  const setting = searchableSetting("panel-readability");
  const labels = {
    clear: gt({ context: "right sidebar readability" })`Translucent`,
    balanced: gt({ context: "right sidebar readability" })`Balanced`,
    high: gt`High readability`,
  };
  return (
    <SettingsRow
      {...setting}
      description={gt`Choose how much wallpaper shows behind Markdown, the file tree, linked items, pull requests and issues.`}
      resetAction={
        readability !== DEFAULT_PANEL_READABILITY ? (
          <SettingResetButton
            ariaLabel={gt`Reset right sidebar readability to default`}
            onClick={() => setReadability(DEFAULT_PANEL_READABILITY)}
          />
        ) : null
      }
      control={
        <div className="w-full sm:w-52">
          <Select<PanelReadability>
            value={readability}
            onValueChange={(value) => {
              if (value !== null) setReadability(value);
            }}
          >
            <SelectTrigger size="sm" className="w-full min-w-0" aria-label={setting.title}>
              <SelectValue>{labels[readability]}</SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              {Object.entries(labels).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>
      }
    />
  );
}

export function WallpaperSettingsRows({ hasWallpaper }: { hasWallpaper: boolean }) {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const fileInputRef = useRef<HTMLInputElement>(null);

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
          <ChatSurfaceRow />
          <WallpaperLookRow
            name="chatTint"
            title={gt`Chat backdrop tint`}
            description={gt`Fade the wallpaper further behind the conversation.`}
            resetLabel={gt`Reset chat backdrop tint to default`}
          />
          <WallpaperLookRow
            name="chatBlur"
            title={gt`Chat backdrop blur`}
            description={gt`Blur the wallpaper behind the conversation to at least this much.`}
            resetLabel={gt`Reset chat backdrop blur to default`}
          />
          <WallpaperLookRow
            name="sidebarBlur"
            title={gt`Sidebar blur`}
            description={gt`Set the minimum wallpaper blur for the left sidebar, chat headers and right panel. Messages in side chats and subagent threads use the chat backdrop settings.`}
            resetLabel={gt`Reset sidebar blur to default`}
          />
          <PanelReadabilityRow />
        </>
      ) : null}
    </>
  );
}
