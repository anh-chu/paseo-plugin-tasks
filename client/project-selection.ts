// Only the main Tasks screen remembers manual choices, for this client session.
const lastProject = new Map<string, string>();

// Task details can stay mounted while switching tasks or moving one between projects.
export function selectedPreset(
  presets: readonly { id: string }[],
  task: { id: string; projectId: string },
  defaultId: string | null,
  choice: { taskId: string; projectId: string; presetId: string } | null,
) {
  if (
    choice?.taskId === task.id &&
    choice.projectId === task.projectId &&
    presets.some((p) => p.id === choice.presetId)
  ) {
    return choice.presetId;
  }
  return presets.find((p) => p.id === defaultId)?.id ?? presets[0]?.id ?? null;
}

export interface MainScreen {
  hostId: string;
  params: { projectId?: string; taskKey?: string };
}

export function rememberProject(hostId: string, projectId: string | null) {
  if (projectId) lastProject.set(hostId, projectId);
  else lastProject.delete(hostId);
}

export function projectFilter(
  main: MainScreen | undefined,
  selection: string | null | undefined,
  projects: readonly { id: string }[] | undefined,
) {
  // A local selection (including All Tasks) takes precedence over navigation.
  if (!main || selection !== undefined) {
    return { projectId: selection ?? null, enabled: true };
  }
  const { hostId, params } = main;
  if (params.projectId || params.taskKey) {
    return { projectId: params.projectId || null, enabled: true };
  }
  const saved = lastProject.get(hostId);
  if (!saved) return { projectId: null, enabled: true };
  if (!projects) return { projectId: saved, enabled: false };
  return {
    projectId: projects.some((project) => project.id === saved) ? saved : null,
    enabled: true,
  };
}
