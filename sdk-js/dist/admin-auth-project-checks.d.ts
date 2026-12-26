import type { AuthProjectDirectoryAction } from "./admin-auth-project-calls.js";
/** The action is part of the route, so an unknown one would reach another route. */
export declare function assertDirectoryAction(action: AuthProjectDirectoryAction): void;
