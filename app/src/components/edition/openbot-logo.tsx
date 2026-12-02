import type { Icon, IconProps } from "@tabler/icons-react";
import { forwardRef, useId } from "react";
import logo from "@/assets/brand/pixel/mark.svg";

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
        viewBox="0 0 39 39"
        width={size}
        xmlns="http://www.w3.org/2000/svg"
        {...props}
      >
        <defs>
          <mask
            height="39"
            id={maskId}
            maskUnits="userSpaceOnUse"
            width="39"
            x="0"
            y="0"
            style={{ maskType: "alpha" }}
          >
            <image height="39" href={logo} width="39" />
          </mask>
        </defs>
        <rect
          fill="currentColor"
          x="0"
          y="0"
          height="39"
          mask={`url(#${maskId})`}
          width="39"
        />
      </svg>
    );
  },
) as unknown as Icon;
OpenBotLogo.displayName = "OpenBotLogo";
