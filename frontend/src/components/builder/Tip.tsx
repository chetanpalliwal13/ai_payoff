import type { ReactElement } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/shadcn/tooltip";

/** Radix tooltip in place of the browser's native title: same words, but it shows on keyboard focus too and matches the theme. */
export default function Tip({ label, children, side = "top" }: { label: string; children: ReactElement; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <TooltipProvider delayDuration={350}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side={side} sideOffset={6} className="max-w-[16rem]">{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
