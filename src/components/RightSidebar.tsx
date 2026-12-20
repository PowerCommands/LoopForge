import { ArrangementPanel } from "./ArrangementPanel";
import type { ComponentProps } from "react";

export function RightSidebar(props: ComponentProps<typeof ArrangementPanel>) {
  return (
    <div className="flex flex-col gap-4">
      <ArrangementPanel {...props} />
    </div>
  );
}
