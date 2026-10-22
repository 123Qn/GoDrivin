/**
 * Explicitly release the global Navigation SDK session when navigation ends.
 * The caller must not invoke this merely because a hotel detail is pushed.
 * Every cleanup step is attempted even if an earlier native operation fails.
 */
export type NavigationCleanupController = {
  simulator: { stopLocationSimulation(): void };
  stopGuidance(): Promise<void>;
  clearDestinations(): Promise<void>;
  stopUpdatingLocation(): void;
  cleanup(): Promise<void>;
};

export async function releaseNavigationSession(controller: NavigationCleanupController): Promise<void> {
  const steps: Array<() => void | Promise<void>> = [
    () => controller.simulator.stopLocationSimulation(),
    () => controller.stopGuidance(),
    () => controller.clearDestinations(),
    () => controller.stopUpdatingLocation(),
    () => controller.cleanup(),
  ];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      console.warn('Navigation SDK cleanup step failed:', error);
    }
  }
}
