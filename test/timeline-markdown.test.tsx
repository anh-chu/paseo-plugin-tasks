import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useRevealedText } from "@getpaseo/plugin/client/react-native";
import { Markdown } from "@getpaseo/plugin/client/ui";
import { Children, type ReactElement } from "react";
import { expect, it, vi } from "vitest";
import { TaskTimelineTextItem } from "../client/timeline-card";
import { TASK_CARD_KIND, TASK_TEXT_KIND } from "../shared/constants";
import { taskTextDataSchema, type TaskTextData } from "../shared/contract";
import { transformAssistantTaskDirectives } from "../shared/directive";

vi.mock("@getpaseo/plugin/client/react-native", () => ({
  useRevealedText: vi.fn<(text: string, phase: TaskTextData["phase"]) => string>(),
}));
vi.mock("@getpaseo/plugin/client/ui", () => ({
  Markdown: () => null,
}));
vi.mock("react-native", () => ({
  Text: "Text",
  View: "View",
}));

it.each(["streaming", "complete"] as const)(
  "sends the prose around the live card to Paseo's Markdown renderer (%s)",
  (phase) => {
    const before = "**Progress** and a [link](https://paseo.sh).";
    const after = "| Check |\n| --- |\n| Passed |";
    const items = transformAssistantTaskDirectives(
      `${before}\n\n::task{key="PROD-1"}\n\n${after}`,
      phase,
    )?.items;

    expect(items?.map((item) => item.kind)).toEqual([
      TASK_TEXT_KIND,
      TASK_CARD_KIND,
      TASK_TEXT_KIND,
    ]);
    expect(items?.[1]?.data).toMatchObject({ taskKey: "PROD-1", valid: true });

    vi.mocked(useRevealedText).mockImplementation((text, phase) =>
      phase === "streaming" ? text.slice(0, -1) : text,
    );
    const rendered = [items?.[0], items?.[2]].map((item) => {
      const data = taskTextDataSchema.parse(item?.data);
      const row = TaskTimelineTextItem({
        item: { ...item, data },
        theme: { colors: { foreground: "#000" } },
      } as PluginTimelineItemProps<TaskTextData>);
      const content = Children.only(row.props.children) as ReactElement<{ children: string }>;
      expect(content.type).toBe(Markdown);
      return content.props.children;
    });

    expect(rendered).toEqual(
      phase === "streaming" ? [before.slice(0, -1), after.slice(0, -1)] : [before, after],
    );
  },
);
