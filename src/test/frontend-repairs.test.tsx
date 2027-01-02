import { act, fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FormDialog } from "@/components/boss/kit";
import { BrainPanel } from "@/components/boss/key-brain";
import { ownerName, initialState, useBoss } from "@/lib/boss/store";

afterEach(cleanup);

describe("form saves", () => {
  it("keeps a failed async submission open with entered values for retry", async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error("Could not save"))
      .mockResolvedValueOnce(undefined);
    render(
      <FormDialog
        title="Repair form"
        submit="Save repair"
        trigger={<button>Open repair</button>}
        fields={[{ name: "name", label: "Repair name", required: true }]}
        onSubmit={save}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open repair" }));
    fireEvent.change(screen.getByLabelText("Repair name"), { target: { value: "Keep this" } });
    fireEvent.click(screen.getByRole("button", { name: "Save repair" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");
    expect(screen.getByLabelText("Repair name")).toHaveValue("Keep this");
    fireEvent.click(screen.getByRole("button", { name: "Save repair" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(save).toHaveBeenLastCalledWith({ name: "Keep this" });
  });

  it("rejects whitespace-only required text", async () => {
    const save = vi.fn();
    render(
      <FormDialog
        title="Repair form"
        submit="Save repair"
        trigger={<button>Open repair</button>}
        fields={[{ name: "name", label: "Repair name", required: true }]}
        onSubmit={save}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open repair" }));
    fireEvent.change(screen.getByLabelText("Repair name"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save repair" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Fill in all required fields");
    expect(save).not.toHaveBeenCalled();
  });
});

describe("report owners", () => {
  it("resolves human task owners as well as agents", () => {
    const state = initialState();
    state.people.push({
      id: "human",
      name: "Anita",
      email: "anita@example.com",
      roleId: "viewer",
      department: "business",
      active: true,
    });
    expect(ownerName(state, "human")).toBe("Anita");
    expect(ownerName(state, "orbit")).toBe("Orbit");
  });
});

describe("AYRA memory repairs", () => {
  const prepare = () => {
    useBoss.getState().reset();
    useBoss.getState().quiet((s) => {
      s.memories.push({
        id: "memory",
        scope: "ayra",
        text: "Original memory",
        at: "2026-01-01T00:00:00Z",
        shared: [],
      });
    });
    render(<BrainPanel />);
  };
  it("keeps previous text when the side panel edits a memory", async () => {
    prepare();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("What to remember"), {
      target: { value: "Updated memory" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(useBoss.getState().memories[0]?.text).toBe("Updated memory"));
    expect(useBoss.getState().memories[0]?.versions?.[0]?.text).toBe("Original memory");
  });
  it("waits for approval before deleting a memory from the side panel", () => {
    prepare();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(useBoss.getState().memories).toHaveLength(1);
    expect(useBoss.getState().approvals[0]?.effect).toEqual({ type: "forget", memoryId: "memory" });
    act(() =>
      useBoss.getState().decide(useBoss.getState().approvals[0]?.id ?? "", "approved", "Checked"),
    );
    expect(useBoss.getState().memories).toHaveLength(0);
  });
});
