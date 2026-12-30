import { startMonitoring } from "@/lib/monitoring";

// Loads after the page, so monitoring never delays it.
startMonitoring().catch(() => {});
