/**
 * Android may omit routeStatus after continueToNextDestination(). A missing
 * optional field is not an error; an explicit non-OK status or rejected
 * Promise is an error. Keep this logic independently testable.
 */
export function hasExplicitRouteFailure(
  response: { routeStatus?: unknown } | null | undefined,
  successStatus: unknown,
): boolean {
  const status = response?.routeStatus;
  return status != null && status !== successStatus;
}

type AdvanceController = {
  continueToNextDestination(): Promise<{ routeStatus?: unknown } | null | undefined>;
  startGuidance(): Promise<void>;
};

export async function advanceToNextTourStop(
  controller: AdvanceController,
  successStatus: unknown,
): Promise<void> {
  const response = await controller.continueToNextDestination();
  if (hasExplicitRouteFailure(response, successStatus)) {
    throw new Error(`Navigation SDK returned route status ${String(response?.routeStatus)}`);
  }
  await controller.startGuidance();
}
