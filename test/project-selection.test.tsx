import React from "react";
import { act, create } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, onTestFinished, vi } from "vitest";
import { TasksScreen, TasksSidebarItem, TasksWorkspacePanel } from "../client/screen";

vi.mock("@getpaseo/plugin/client", () => ({
  useRpc: () => vi.fn(),
  useSettings: () => ({ status: "loading" }),
  useWorkspace: () => ({ projectId: "workspace" }),
}));
vi.mock("@getpaseo/plugin/client/ui", () => ({ SidebarRow: "SidebarRow" }));
vi.mock("@getpaseo/plugin/client/react-native", () => ({
  Icon: "Icon", TextInput: "TextInput", useToast: () => vi.fn(),
}));
vi.mock("react-native", () => ({
  View: "View", Pressable: "Pressable", ScrollView: "ScrollView", Text: "Text",
}));
vi.mock("../client/menu", () => ({
  MenuProvider: ({ children }) => children, MenuButton: () => null,
}));
vi.mock("../client/modals", () => ({ ManageModal: () => null, NewTaskModal: () => null }));
vi.mock("../client/adopt", () => ({ SessionInbox: () => null }));
vi.mock("../client/detail-view", () => ({ TaskDetailView: "Detail" }));

const alpha = { id: "a", prefix: "A", name: "Alpha", color: "blue", folderId: null };
const beta = { id: "b", prefix: "B", name: "Beta", color: "blue", folderId: null, linkedBbProjectId: "workspace" };

function setup() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
  client.setQueryData(["tasks", "projects"], { projects: [alpha, beta] });
  let tree;
  act(() => { tree = create(null); });
  onTestFinished(() => {
    act(() => tree.unmount());
    vi.unstubAllGlobals();
  });
  const render = (element) => act(() => {
    tree.update(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  });
  const base = { theme: { colors: {} }, layout: { compact: false }, host: { id: "one" } };
  function reopen(id = "one", compact = false) {
    const props = { ...base, layout: { compact }, host: { id } };
    const openScreen = vi.fn();
    render(<TasksSidebarItem {...props} openScreen={openScreen} />);
    act(() => tree.root.findByType("SidebarRow").props.onPress());
    const [{ screenId, params = {} }] = openScreen.mock.calls[0];
    expect(screenId).toBe("main");
    render(<TasksScreen {...props} params={params} />);
  }
  function press(label: string) {
    const button = tree.root.findAllByType("Pressable").find((node) =>
      node.findAllByType("Text").some((text) => text.props.children === label),
    );
    act(() => button.props.onPress());
  }
  const texts = () => tree.root.findAllByType("Text").map((node) => node.props.children);
  const projectFilter = () => client.getQueryCache()
    .findAll({ queryKey: ["tasks", "list"] })
    .find((query) => query.getObserversCount() > 0)?.queryKey[3];
  return { reopen, press, texts, render, client, tree, base, projectFilter };
}

it("restores the selected project after leaving and pressing Tasks again", () => {
  const { reopen, press, texts, client, render } = setup();
  reopen();
  press("Alpha");
  expect(texts()).toContain("A · Alpha");
  render(null);
  client.clear();
  client.setQueryData(["tasks", "projects"], { projects: [alpha, beta] });
  reopen();
  expect(texts()).toContain("A · Alpha");
});

it("keeps hosts separate and remembers an explicit All selection", () => {
  const { reopen, press, projectFilter } = setup();
  reopen();
  press("Alpha");
  reopen("two");
  expect(projectFilter()).toBeNull();
  press("Beta");
  reopen("one", true);
  press("All");
  reopen();
  expect(projectFilter()).toBeNull();
  reopen("two");
  expect(projectFilter()).toBe(beta.id);
});

it("falls back when the saved project is gone", () => {
  const { reopen, press, projectFilter, client } = setup();
  reopen();
  press("Alpha");
  client.setQueryData(["tasks", "projects"], { projects: [beta] });
  reopen();
  expect(projectFilter()).toBeNull();
});

it("keeps deep links and linked panels independent of manual selection", () => {
  const { reopen, press, projectFilter, render, tree, base } = setup();
  reopen();
  press("Alpha");
  render(<TasksScreen {...base} params={{ projectId: "b" }} />);
  expect(projectFilter()).toBe(beta.id);
  render(<TasksScreen {...base} params={{ taskKey: "B-1" }} />);
  expect(tree.root.findByType("Detail").props.taskKey).toBe("B-1");
  render(<TasksWorkspacePanel {...base} workspaceId="workspace" />);
  expect(projectFilter()).toBe(beta.id);
  reopen();
  expect(projectFilter()).toBe(alpha.id);
});

it("retains the selection in the client when storage is unavailable", () => {
  const { reopen, press, projectFilter } = setup();
  vi.stubGlobal("localStorage", undefined);
  reopen();
  press("Alpha");
  reopen();
  expect(projectFilter()).toBe(alpha.id);
  press("All Tasks");
  reopen();
  expect(projectFilter()).toBeNull();
});
