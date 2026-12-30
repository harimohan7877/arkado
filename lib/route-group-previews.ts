import { publicMockPath } from "./free-mocks/library";

// Public preview URLs already configured for these exam groups.
const previews: Record<string, string> = {
  "8517": "/mock-tests/oicl-ao-generalist-20q-demo-cbt-simulator.html",
  "8518": "/mock-tests/rrb-junior-translator-hindi-20q-demo-cbt-simulator.html",
  "8519": "/mock-tests/rrb-staff-welfare-inspector-20q-demo-cbt-simulator.html",
  "8520": "/mock-tests/rrb-lab-assistant-grade-iii-20q-demo-cbt-simulator.html",
};

export function routeGroupPreview(examId: string, paperCode?: unknown) {
  return !paperCode ? publicMockPath(previews[examId]) : null;
}

// Shared exam sample for the bundle when its own sample field is missing.
export function routeGroupSample(kitId: string) {
  return kitId === "rrb-lab-assistant-grade-iii-10-full-mock-tests-bundle"
    ? "https://drive.google.com/file/d/1T8W7V5L3m4n6-8OPCjMSA29LVP-LMt94/view"
    : undefined;
}
