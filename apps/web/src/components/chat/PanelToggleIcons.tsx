import type { ReactNode, SVGProps } from "react";

type PanelToggleIconProps = SVGProps<SVGSVGElement> & { readonly open: boolean };

/** Drawn on lucide's 24px grid and stroke so the closed state matches the lucide originals. */
function PanelToggleSvg({ children, ...props }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

/** lucide `square-menu`; open, a solid square with its three lines cut out. */
export function ThreadDetailsPanelIcon({ open, ...props }: PanelToggleIconProps) {
  return (
    <PanelToggleSvg {...props}>
      {open ? (
        <path
          stroke="none"
          fill="currentColor"
          fillRule="evenodd"
          d="M5 2h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3ZM7 7a1 1 0 0 0 0 2h10a1 1 0 0 0 0-2ZM7 11a1 1 0 0 0 0 2h10a1 1 0 0 0 0-2ZM7 15a1 1 0 0 0 0 2h10a1 1 0 0 0 0-2Z"
        />
      ) : (
        <>
          <rect width="18" height="18" x="3" y="3" rx="2" />
          <path d="M7 8h10M7 12h10M7 16h10" />
        </>
      )}
    </PanelToggleSvg>
  );
}

/** lucide `panel-bottom`; open, its bottom pane filled. */
export function BottomPanelIcon({ open, ...props }: PanelToggleIconProps) {
  return (
    <PanelToggleSvg {...props}>
      {open ? (
        <path stroke="none" fill="currentColor" d="M3 15h18v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      ) : null}
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M3 15h18" />
    </PanelToggleSvg>
  );
}

/** lucide `panel-right`; open, its right pane filled. */
export function RightPanelIcon({ open, ...props }: PanelToggleIconProps) {
  return (
    <PanelToggleSvg {...props}>
      {open ? (
        <path stroke="none" fill="currentColor" d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4Z" />
      ) : null}
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M15 3v18" />
    </PanelToggleSvg>
  );
}
