const directoryActions = ["enable", "pause", "resume", "release"];
/** The action is part of the route, so an unknown one would reach another route. */
export function assertDirectoryAction(action) {
    if (!directoryActions.includes(action)) {
        throw new Error(`custd: auth-project directory action ${String(action)} is not one of enable, pause, resume or release`);
    }
}
