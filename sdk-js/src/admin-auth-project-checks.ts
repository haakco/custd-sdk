import type { AuthProjectDirectoryAction } from "./admin-auth-project-calls.js";

const directoryActions: readonly AuthProjectDirectoryAction[] = ["enable", "pause", "resume", "release"];

/** The action is part of the route, so an unknown one would reach another route. */
export function assertDirectoryAction(action: AuthProjectDirectoryAction): void {
  if (!directoryActions.includes(action)) {
    throw new Error(
      `custd: auth-project directory action ${String(action)} is not one of enable, pause, resume or release`,
    );
  }
}
