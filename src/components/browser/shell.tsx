import { getRouteApi } from "@tanstack/react-router";
import { FilePlus, Globe, PanelLeftClose, PanelLeftOpen, Play, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import { cleanPath, createFile, createProject, refresh, useFiles } from "@/lib/browser/files";
import {
  activeTab,
  addTab,
  arrange,
  closeTab,
  openFile,
  openPreview,
  selectTab,
} from "@/lib/browser/workspace";
import { cn } from "@/lib/utils";

import { AyraPanel } from "../boss/ayra-panel";
import { FormDialog } from "../boss/kit";
import { Spaces, useWide } from "../boss/shell";
import { Editor } from "./editor";
import { Preview } from "./preview";
import { BrowserTools } from "./tools";
import { AddressBar, LocalWebTab, WorkspaceBrowserIcon } from "./local-web";

const route = getRouteApi("/browser");
const attempt = (work: Promise<unknown>) =>
  void work.catch((e: unknown) =>
    toast.error(e instanceof Error ? e.message : "That didn't work."),
  );

/** First version of the Agent Browser: websites, project files, editor and preview beside AYRA. */
export default function BrowserShell() {
  const desktop = useWide(900);
  const navigate = route.useNavigate();
  const go = useGo();
  const { on, projectId } = useBoss((s) => s.browser);
  const ayraOpen = useBoss((s) => s.prefs.ayraOpen);
  const quiet = useBoss((s) => s.quiet);
  const [phoneAyra, setPhoneAyra] = useState(false);
  useEffect(() => attempt(refresh()), [projectId]);

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <h1 className="sr-only">AYRA Workspace</h1>
      <header className="flex shrink-0 items-center gap-2">
        <Spaces here="/browser" />
        <span className="flex-1" />
        {(!desktop || !ayraOpen) && (
          <Button
            onClick={() =>
              desktop ? quiet((s) => void (s.prefs.ayraOpen = true)) : setPhoneAyra(!phoneAyra)
            }
          >
            {phoneAyra ? "Editor" : "AYRA"}
          </Button>
        )}
      </header>
      <div className="relative flex min-h-0 flex-1 gap-3 overflow-hidden">
        {on ? (
          <Work />
        ) : (
          <div className="flex-1 p-6">
            <p className="mb-4">The Agent Browser is switched off.</p>
            <Button onClick={() => go("control/agents/power")}>Open Power Control</Button>
          </div>
        )}
        {ayraOpen && (desktop || phoneAyra) && (
          <div
            className={
              desktop
                ? "w-[20rem] shrink-0 overflow-hidden rounded-2xl"
                : "absolute inset-0 z-30 overflow-hidden rounded-2xl"
            }
          >
            <AyraPanel localOnly />
          </div>
        )}
      </div>
    </div>
  );
}

function Work() {
  const wide = useWide(700);
  const [explorer, setExplorer] = useState(() => window.innerWidth >= 700);
  const b = useBoss((s) => s.browser);
  const tool =
    b.dock === "terminal" || b.dock === "console"
      ? b.dock
      : b.tool === "files"
        ? "files"
        : b.tool === "git"
          ? "history"
          : b.tool === "extensions"
            ? "settings"
            : null;
  const entries = useFiles((s) => s.entries);
  const tab = activeTab(b, b.focus);
  const project = b.projects.find((p) => p.id === b.projectId);
  useEffect(() => {
    if (!b.tabs.length) addTab({ kind: "start" });
  }, [b.tabs.length]);
  return (
    <div className="relative flex min-w-0 flex-1 overflow-hidden rounded-2xl border border-border bg-navy-deep">
      {explorer && (
        <aside
          aria-label="File explorer"
          className={
            wide
              ? "w-52 shrink-0 overflow-auto border-r border-border p-3"
              : "absolute inset-y-12 left-0 z-20 w-52 overflow-auto border-r border-border bg-navy-deep p-3"
          }
        >
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Explorer
          </h2>
          {b.projects.map((p) => (
            <button
              type="button"
              key={p.id}
              onClick={() => arrange((x) => void (x.projectId = p.id))}
              className="mb-2 block w-full rounded-lg bg-foreground/5 px-3 py-2 text-left text-sm [overflow-wrap:normal]"
            >
              {p.name}
            </button>
          ))}
          {entries.map((e) => (
            <button
              type="button"
              key={e.path}
              disabled={e.dir}
              onClick={() => openFile(b.projectId, e.path)}
              className="block w-full rounded-md px-2 py-2 text-left text-sm hover:bg-foreground/10 [overflow-wrap:normal]"
            >
              {e.dir ? "▸ " : ""}
              {e.path}
            </button>
          ))}
          {!b.projects.length && (
            <p className="text-sm text-muted-foreground">
              Create a project in the center pane to begin.
            </p>
          )}
        </aside>
      )}
      <main className="@container flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b p-1.5">
          {b.tabs.map((t) => (
            <div
              key={t.id}
              className={cn(
                "flex h-9 shrink-0 items-center rounded-lg",
                t.id === tab?.id ? "bg-foreground/14" : "text-muted-foreground",
              )}
            >
              <button
                type="button"
                aria-pressed={t.id === tab?.id}
                onClick={() => selectTab(t.id)}
                className="h-full max-w-44 cursor-pointer truncate px-3 text-sm font-medium"
              >
                {t.title || "New tab"}
              </button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Close ${t.title || "New tab"}`}
                onClick={() => closeTab(t.id)}
              >
                <X />
              </Button>
            </div>
          ))}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="New tab"
            onClick={() => addTab({ kind: "start" })}
          >
            <Plus />
          </Button>
        </div>
        <div
          className="flex shrink-0 flex-wrap items-center gap-1 border-b p-2"
          aria-label="Project tools"
        >
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={explorer ? "Collapse explorer" : "Expand explorer"}
            onClick={() => setExplorer(!explorer)}
          >
            {explorer ? <PanelLeftClose /> : <PanelLeftOpen />}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              addTab({
                kind: "web",
                history: ["https://softwarevala.net"],
                title: "Workspace Browser",
              })
            }
          >
            <WorkspaceBrowserIcon /> Browser
          </Button>
          <span className="mr-2 text-sm text-muted-foreground">
            {project?.name ?? "No project selected"}
          </span>
          {project && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => openPreview(project.id, "index.html", "main")}
            >
              <Play /> Preview
            </Button>
          )}
          {(["files", "terminal", "history", "console", "settings"] as const).map((id) => (
            <Button
              key={id}
              size="sm"
              variant={tool === id ? "secondary" : "ghost"}
              aria-pressed={tool === id}
              onClick={() =>
                arrange((x) => {
                  x.dock = tool !== id && (id === "terminal" || id === "console") ? id : null;
                  x.tool =
                    tool !== id && id === "files"
                      ? "files"
                      : tool !== id && id === "history"
                        ? "git"
                        : tool !== id && id === "settings"
                          ? "extensions"
                          : null;
                })
              }
            >
              {id === "files"
                ? "Files"
                : id === "terminal"
                  ? "Terminal"
                  : id === "history"
                    ? "Versions"
                    : id === "console"
                      ? "Console"
                      : "Editor options"}
            </Button>
          ))}
        </div>
        <div className="min-h-0 flex-1">
          {tab?.kind === "web" && <LocalWebTab key={tab.id} tab={tab} />}
          {tab?.kind === "file" && <Editor key={`${tab.id}-${tab.path}`} tab={tab} />}
          {tab?.kind === "preview" && <Preview key={tab.id} tab={tab} />}
          {tab?.kind === "start" && (
            <div className="h-full space-y-8 overflow-y-auto p-6">
              <section>
                <h2 className="mb-3 flex items-center gap-2 text-xl font-medium">
                  <Globe className="size-5" /> Open a website
                </h2>
                <AddressBar tab={tab} big />
              </section>
              <section>
                <h2 className="mb-3 text-xl font-medium">{project?.name ?? "Your projects"}</h2>
                <div className="mb-4 flex flex-wrap gap-2">
                  {b.projects.map((p) => (
                    <Button
                      key={p.id}
                      size="sm"
                      variant={p.id === b.projectId ? "default" : "secondary"}
                      onClick={() => arrange((x) => void (x.projectId = p.id))}
                    >
                      {p.name}
                    </Button>
                  ))}
                  <FormDialog
                    title="New project"
                    submit="Create project"
                    trigger={
                      <Button size="sm" variant="secondary">
                        <Plus /> New project
                      </Button>
                    }
                    fields={[{ name: "name", label: "Name", required: true }]}
                    onSubmit={async (v) => {
                      await createProject(v["name"] ?? "", "page");
                    }}
                  />
                </div>
                {project && (
                  <>
                    <ul className="mb-4">
                      {entries
                        .filter((e) => !e.dir)
                        .map((e) => (
                          <li key={e.path}>
                            <button
                              type="button"
                              onClick={() => openFile(project.id, e.path)}
                              className="w-full cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-foreground/8"
                            >
                              {e.path}
                            </button>
                          </li>
                        ))}
                    </ul>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() => openPreview(project.id, "index.html", "main")}
                      >
                        <Play /> Preview
                      </Button>
                      <FormDialog
                        title="New file"
                        submit="Create file"
                        trigger={
                          <Button size="sm" variant="secondary">
                            <FilePlus /> New file
                          </Button>
                        }
                        fields={[
                          {
                            name: "path",
                            label: "Name",
                            required: true,
                            placeholder: "about.html",
                          },
                        ]}
                        onSubmit={(v) => createFile(project.id, cleanPath(v["path"] ?? ""))}
                      />
                    </div>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
        {tool && (
          <section
            aria-label={`${tool} tools`}
            className="max-h-[45%] shrink-0 overflow-auto border-t"
          >
            <BrowserTools tool={tool} projectId={b.projectId} />
          </section>
        )}
      </main>
    </div>
  );
}
