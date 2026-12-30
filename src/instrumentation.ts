import type { Instrumentation } from "next";
import { reportProblem, startMonitoring } from "@/lib/monitoring";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await startMonitoring();
}
export const onRequestError: Instrumentation.onRequestError = (error) =>
  reportProblem(error);
