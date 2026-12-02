import * as Tabler from "@tabler/icons-react";
import type { IconProps } from "@tabler/icons-react";
import { forwardRef, type SVGProps } from "react";
import { appConfig } from "@/lib/generated/application-config";
import { niagaIconPaths, type NiagaIconName } from "@/lib/niaga-icon-paths";

export * from "@tabler/icons-react";
export type { NiagaIconName } from "@/lib/niaga-icon-paths";

type NiagaIconProps = Omit<SVGProps<SVGSVGElement>, "name" | "children"> & {
  name: NiagaIconName;
  size?: string | number;
  label?: string;
};

/** All artwork is the original 24 x 24 NIAGA/PIXEL kit; accessible labels belong on the control. */
export const NiagaIcon = forwardRef<SVGSVGElement, NiagaIconProps>(
  ({ name, size = 24, label, color = "currentColor", ...props }, ref) => (
    <svg
      {...props}
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={color}
      stroke="none"
      shapeRendering="crispEdges"
      focusable="false"
      role={label ? "img" : props.role}
      aria-label={label ?? props["aria-label"]}
      aria-hidden={
        label || props["aria-label"]
          ? undefined
          : (props["aria-hidden"] ?? true)
      }
      data-niaga-icon={name}
    >
      <path d={niagaIconPaths[name]} />
    </svg>
  ),
);
NiagaIcon.displayName = "NiagaIcon";

/** Preserve the Icon contract and non-GANGNIAGA tenant artwork. Never change a control's action. */
export function createNiagaIcon(
  name: NiagaIconName,
  Fallback: typeof Tabler.IconPlus,
) {
  const Component = forwardRef<SVGSVGElement, IconProps>(
    ({ stroke, size, color, children, ...props }, ref) => {
      if (appConfig.brand.tenantId !== "gangniaga") {
        return (
          <Fallback
            ref={ref}
            stroke={stroke}
            size={size}
            color={color}
            {...props}
          >
            {children}
          </Fallback>
        );
      }
      return (
        <NiagaIcon {...props} ref={ref} name={name} size={size} color={color} />
      );
    },
  );
  Component.displayName = "NiagaIcon(" + name + ")";
  return Component;
}
export const IconPlus = createNiagaIcon("add", Tabler.IconPlus);
export const IconMinus = createNiagaIcon("remove", Tabler.IconMinus);
export const IconX = createNiagaIcon("close", Tabler.IconX);
export const IconCheck = createNiagaIcon("check", Tabler.IconCheck);
export const IconSearch = createNiagaIcon("search", Tabler.IconSearch);
export const IconTrash = createNiagaIcon("delete", Tabler.IconTrash);
export const IconEdit = createNiagaIcon("edit", Tabler.IconEdit);
export const IconPencil = createNiagaIcon("edit", Tabler.IconPencil);
export const IconDownload = createNiagaIcon("download", Tabler.IconDownload);
export const IconUpload = createNiagaIcon("upload", Tabler.IconUpload);
export const IconCopy = createNiagaIcon("copy", Tabler.IconCopy);
export const IconArrowLeft = createNiagaIcon(
  "arrow-left",
  Tabler.IconArrowLeft,
);
export const IconArrowRight = createNiagaIcon(
  "arrow-right",
  Tabler.IconArrowRight,
);
export const IconArrowUp = createNiagaIcon("arrow-up", Tabler.IconArrowUp);
export const IconArrowDown = createNiagaIcon(
  "arrow-down",
  Tabler.IconArrowDown,
);
export const IconExternalLink = createNiagaIcon(
  "external-link",
  Tabler.IconExternalLink,
);
export const IconEye = createNiagaIcon("eye", Tabler.IconEye);
export const IconRefresh = createNiagaIcon("refresh", Tabler.IconRefresh);
export const IconPlayerPlay = createNiagaIcon("play", Tabler.IconPlayerPlay);
export const IconPlayerPause = createNiagaIcon("pause", Tabler.IconPlayerPause);
export const IconPlayerStop = createNiagaIcon("stop", Tabler.IconPlayerStop);
export const IconFilter = createNiagaIcon("filter", Tabler.IconFilter);
export const IconShare = createNiagaIcon("share", Tabler.IconShare);
export const IconDots = createNiagaIcon("more", Tabler.IconDots);
export const IconDeviceDesktop = createNiagaIcon(
  "computer-use",
  Tabler.IconDeviceDesktop,
);
export const IconTerminal2 = createNiagaIcon("terminal", Tabler.IconTerminal2);
export const IconFolder = createNiagaIcon("files", Tabler.IconFolder);
export const IconSettings = createNiagaIcon("settings", Tabler.IconSettings);
export const IconClock = createNiagaIcon("routines", Tabler.IconClock);
export const IconUsers = createNiagaIcon("customers", Tabler.IconUsers);
export const IconShieldLock = createNiagaIcon("admin", Tabler.IconShieldLock);
export const IconBook = createNiagaIcon("library", Tabler.IconBook);
export const IconPlug = createNiagaIcon("connections", Tabler.IconPlug);
export const IconHome = createNiagaIcon("home", Tabler.IconHome);
export const IconRobot = createNiagaIcon("bots", Tabler.IconRobot);
export const IconHierarchy2 = createNiagaIcon(
  "workflow",
  Tabler.IconHierarchy2,
);
export const IconCheckbox = createNiagaIcon("approval", Tabler.IconCheckbox);
export const IconLayoutColumns = createNiagaIcon(
  "studio",
  Tabler.IconLayoutColumns,
);
export const IconBuildingStore = createNiagaIcon(
  "marketplace",
  Tabler.IconBuildingStore,
);
export const IconSparkles = createNiagaIcon("skills", Tabler.IconSparkles);
export const IconMicrophone = createNiagaIcon("voice", Tabler.IconMicrophone);
export const IconBolt = createNiagaIcon("automation", Tabler.IconBolt);
