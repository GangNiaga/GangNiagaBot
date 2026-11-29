import type { Icon, IconProps } from "@tabler/icons-react";
import { forwardRef, useId } from "react";
import logo from "@/assets/brand/gangniaga-mark.png";

/**
 * The deployment's monogram keeps the existing Icon contract used by navigation and skins.
 * An alpha mask preserves the supplied silhouette while giving every placement one flat brand color.
 */
export const OpenBotLogo = forwardRef<SVGSVGElement, IconProps>(
  ({ size = 24, stroke: _stroke, className, ...props }, ref) => {
    const maskId = useId();
    return (
      <svg
        aria-hidden="true"
        className={`gangniaga-mark ${className ?? ""}`}
        height={size}
        ref={ref}
        viewBox="180 220 840 840"
        width={size}
        xmlns="http://www.w3.org/2000/svg"
        {...props}
      >
        <defs>
          <mask
            height="1254"
            id={maskId}
            maskUnits="userSpaceOnUse"
            width="1254"
            x="0"
            y="0"
            style={{ maskType: "alpha" }}
          >
            <image height="1254" href={logo} width="1254" />
          </mask>
        </defs>
        <rect
          fill="currentColor"
          x="180"
          y="220"
          height="840"
          mask={`url(#${maskId})`}
          width="840"
        />
      </svg>
    );
  },
) as unknown as Icon;
OpenBotLogo.displayName = "OpenBotLogo";
