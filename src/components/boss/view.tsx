import type { ComponentType } from "react";

import { Button } from "@/components/ui/button";
import { readView } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import type { ModuleId } from "@/lib/boss/types";

import { Empty } from "./kit";
import { ApprovalsView } from "./views/approvals";
import { ControlView } from "./views/control";
import { FactoryView } from "./views/factory";
import { HomeView } from "./views/home";
import { ManufacturingView } from "./views/manufacturing";
import { PreferencesView } from "./views/preferences";
import { WorkspaceView } from "./views/workspace";

const VIEWS: Record<ModuleId, ComponentType<{ sub: string; tab: string }>> = {
  factory: FactoryView,
  workspace: WorkspaceView,
  control: ControlView,
  approvals: ApprovalsView,
  manufacturing: ManufacturingView,
};

/** Shows whatever a view name points at, inside whichever pane it was opened in. */
export function View({ view }: { view: string }) {
  const { module, sub, tab, view: id } = readView(view);
  // Agent Control holds the power switches, so it can never be switched off itself.
  const on = useBoss((s) =>
    module && module.id !== "control" ? s.power.modules[module.id] : true,
  );
  const go = useGo();
  if (!module) return id === "preferences" ? <PreferencesView /> : <HomeView />;
  const Body = VIEWS[module.id];
  return (
    <div>
      <header className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <img
          src={module.icon}
          alt=""
          className="size-16 object-contain drop-shadow-[0_12px_10px_oklch(0.08_0.03_264/70%)]"
        />
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-sm font-medium text-muted-foreground">
            {module.n} {module.name}
          </p>
          <h1 className="mt-1 text-3xl leading-none font-medium tracking-[-0.04em] @2xl:text-4xl">
            {sub?.name}
          </h1>
        </div>
      </header>
      <nav
        aria-label={`${module.short} pages`}
        className="well mb-5 flex max-w-full gap-1 overflow-x-auto rounded-xl p-1"
      >
        {module.subs.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-current={s.id === sub?.id ? "page" : undefined}
            onClick={() => go(`${module.id}/${s.id}`)}
            className="h-8 cursor-pointer rounded-lg px-3.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-[current]:bg-linear-to-b aria-[current]:from-foreground/25 aria-[current]:to-foreground/12 aria-[current]:text-foreground aria-[current]:shadow-[inset_0_1px_0_oklch(1_0_0/30%),0_2px_4px_oklch(0_0_0/40%)] pointer-coarse:h-10"
          >
            {s.name}
          </button>
        ))}
      </nav>
      {on ? (
        <div key={sub?.id} className="view-in">
          <Body sub={sub?.id ?? ""} tab={tab} />
        </div>
      ) : (
        <Empty
          action={
            <Button onClick={() => go("control/agents/power")}>Open the power switches</Button>
          }
        >
          {module.name} is switched off. Its records are safe; turn it on to use it.
        </Empty>
      )}
    </div>
  );
}
