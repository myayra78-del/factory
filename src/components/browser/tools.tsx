import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBoss } from "@/lib/boss/store";
import { useConsole } from "@/lib/browser/console";
import {
  cleanPath,
  createFile,
  createFolder,
  downloadFile,
  downloadProject,
  movePath,
  removePath,
  uploadFiles,
  useFiles,
} from "@/lib/browser/files";
import { changes, commit, history, type Change, type Version } from "@/lib/browser/git";
import { execute } from "@/lib/browser/terminal";
import { openFile } from "@/lib/browser/workspace";

import { Empty, FormDialog, SureButton, SwitchRow } from "../boss/kit";

/** Existing local tools, exposed beside the editor without a connected machine. */
export function BrowserTools({ tool, projectId }: { tool: string; projectId: string }) {
  if (tool === "settings") return <EditorOptions />;
  if (!projectId && tool !== "console")
    return <Empty>Create a project from a new tab to use these tools.</Empty>;
  if (tool === "terminal") return <Terminal key={projectId} projectId={projectId} />;
  if (tool === "history") return <History key={projectId} projectId={projectId} />;
  if (tool === "console") return <Console />;
  return <Files key={projectId} projectId={projectId} />;
}

function EditorOptions() {
  const { ext } = useBoss((s) => s.browser);
  const quiet = useBoss((s) => s.quiet);
  const options = [
    { id: "lines", name: "Line numbers" },
    { id: "wrap", name: "Wrap long lines" },
    { id: "complete", name: "Code suggestions" },
    { id: "check", name: "Syntax checks" },
    { id: "tidy", name: "Show Tidy code" },
  ] as const;
  return (
    <ul className="p-4">
      {options.map((option) => (
        <SwitchRow
          key={option.id}
          title={option.name}
          on={ext[option.id]}
          onChange={(on) =>
            quiet((s) => {
              s.browser.ext[option.id] = on;
            })
          }
        />
      ))}
    </ul>
  );
}

function Files({ projectId }: { projectId: string }) {
  const entries = useFiles((s) => s.entries);
  const loadedProject = useFiles((s) => s.projectId);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const project = useBoss((s) => s.browser.projects.find((p) => p.id === projectId));
  const attempt = (work: Promise<unknown>) => {
    setError("");
    void work.catch((cause: unknown) =>
      setError(cause instanceof Error ? cause.message : "That didn't work. Please try again."),
    );
  };
  if (loadedProject !== projectId)
    return (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        Loading project files…
      </p>
    );
  const shown = entries.filter((e) => e.path.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => attempt(downloadProject(projectId, project?.name ?? "project"))}
        >
          Download project
        </Button>
        <label className="cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium text-primary">
          Upload files
          <input
            type="file"
            multiple
            aria-label="Upload project files"
            className="sr-only"
            onChange={(e) => {
              if (e.target.files) attempt(uploadFiles(projectId, Array.from(e.target.files)));
              e.target.value = "";
            }}
          />
        </label>
        <Input
          aria-label="Filter project files"
          placeholder="Filter files by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 flex-1"
        />
        {(["file", "folder"] as const).map((kind) => (
          <FormDialog
            key={kind}
            title={`New ${kind}`}
            submit={`Create ${kind}`}
            trigger={
              <Button size="sm" variant="secondary">
                New {kind}
              </Button>
            }
            fields={[{ name: "path", label: "Name", required: true }]}
            onSubmit={async (v) => {
              const path = cleanPath(v["path"] ?? "");
              await (kind === "file" ? createFile(projectId, path) : createFolder(projectId, path));
            }}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {shown.length ? (
        <ul>
          {shown.map((e) => (
            <li key={e.path} className="flex flex-wrap items-center gap-2 border-b py-2">
              {e.dir ? (
                <span className="min-w-0 flex-1 break-words text-muted-foreground">{e.path}/</span>
              ) : (
                <button
                  type="button"
                  className="min-w-0 flex-1 cursor-pointer text-left break-words text-primary"
                  onClick={() => openFile(projectId, e.path)}
                >
                  {e.path}
                </button>
              )}
              {!e.dir && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Download ${e.path}`}
                  onClick={() => attempt(downloadFile(projectId, e.path))}
                >
                  Download
                </Button>
              )}
              <FormDialog
                title={`Rename ${e.path}`}
                submit="Rename"
                trigger={
                  <Button size="sm" variant="ghost">
                    Rename
                  </Button>
                }
                fields={[{ name: "path", label: "New name", value: e.path, required: true }]}
                onSubmit={(v) => movePath(projectId, e.path, cleanPath(v["path"] ?? ""))}
              />
              <SureButton
                variant="ghost"
                onSure={() => {
                  setError("");
                  void removePath(projectId, e.path).catch((cause: unknown) =>
                    setError(
                      cause instanceof Error ? cause.message : "Could not delete this file.",
                    ),
                  );
                }}
              >
                Delete
              </SureButton>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{entries.length ? "No files match." : "No files yet. Add a file or folder."}</Empty>
      )}
    </div>
  );
}

function Terminal({ projectId }: { projectId: string }) {
  const [cwd, setCwd] = useState("");
  const [line, setLine] = useState("");
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<string[]>([]);
  return (
    <div className="space-y-3 p-4">
      <p className="text-sm text-muted-foreground">
        Local project commands only. Type help for commands; installs and servers require a
        connected machine.
      </p>
      <pre
        aria-label="Terminal output"
        role="log"
        className="well max-h-64 overflow-auto rounded-xl p-3 text-xs whitespace-pre-wrap break-words"
      >
        {output.join("\n") || "Ready."}
      </pre>
      <form
        className="flex min-w-0 gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const command = line.trim();
          if (!command || busy) return;
          setLine("");
          if (command === "clear") {
            setOutput([]);
            return;
          }
          setBusy(true);
          setOutput((old) => [...old, `/${cwd} > ${command}`].slice(-300));
          try {
            await execute(command, {
              projectId,
              cwd,
              setCwd,
              print: (text) => setOutput((old) => [...old, text].slice(-300)),
            });
          } catch (cause) {
            setOutput((old) =>
              [
                ...old,
                `Error: ${cause instanceof Error ? cause.message : "Command failed."}`,
              ].slice(-300),
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <Input
          aria-label="Terminal command"
          placeholder="help"
          value={line}
          onChange={(e) => setLine(e.target.value)}
          disabled={busy}
          className="min-w-0 flex-1 font-mono"
        />
        <Button type="submit" size="sm" disabled={busy || !line.trim()}>
          {busy ? "Running…" : "Run command"}
        </Button>
      </form>
    </div>
  );
}

function History({ projectId }: { projectId: string }) {
  const version = useFiles((s) => s.version);
  const [data, setData] = useState<{ changes: Change[]; history: Version[] } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void Promise.all([changes(projectId), history(projectId)])
      .then(([pending, saved]) => {
        if (alive) {
          setData({ changes: pending, history: saved });
          setError("");
        }
      })
      .catch((cause: unknown) => {
        if (alive) setError(cause instanceof Error ? cause.message : "Could not load versions.");
      });
    return () => {
      alive = false;
    };
  }, [projectId, version]);
  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Local version history</h2>
        <FormDialog
          title="Save version"
          submit="Save version"
          trigger={
            <Button size="sm" disabled={!data?.changes.length}>
              Save version
            </Button>
          }
          fields={[{ name: "message", label: "What changed", required: true }]}
          onSubmit={async (v) => {
            await commit(projectId, v["message"] ?? "");
          }}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!data && !error ? (
        <p role="status">Loading versions…</p>
      ) : data ? (
        <>
          <p className="text-sm text-muted-foreground">
            {data.changes.length} unsaved file changes. Versions stay in this browser; no online Git
            account is connected.
          </p>
          <ul className="text-sm">
            {data.changes.map((c) => (
              <li key={c.path} className="py-1 break-words">
                {c.kind}: {c.path}
              </li>
            ))}
          </ul>
          {data.history.length ? (
            <ol>
              {data.history.map((v) => (
                <li key={v.oid} className="border-t py-2">
                  <p className="break-words font-medium">{v.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {v.oid.slice(0, 7)} · {v.by}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>No saved versions yet.</Empty>
          )}
        </>
      ) : null}
    </div>
  );
}

function Console() {
  const { lines, send } = useConsole();
  const [code, setCode] = useState("");
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Preview console</h2>
        <Button size="sm" variant="ghost" onClick={() => useConsole.setState({ lines: [] })}>
          Clear console
        </Button>
      </div>
      <pre
        role="log"
        aria-label="Preview console output"
        className="well max-h-64 overflow-auto rounded-xl p-3 text-xs whitespace-pre-wrap break-words"
      >
        {lines.map((l) => `[${l.level}] ${l.text}`).join("\n") ||
          "No output yet. Open a project preview to inspect its messages."}
      </pre>
      <form
        className="flex min-w-0 gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (send && code.trim()) {
            send({ run: code });
            setCode("");
          }
        }}
      >
        <Input
          aria-label="Preview JavaScript"
          placeholder="console.log('Hello')"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="min-w-0 flex-1"
          disabled={!send}
        />
        <Button type="submit" size="sm" disabled={!send || !code.trim()}>
          Run JavaScript
        </Button>
      </form>
    </div>
  );
}
