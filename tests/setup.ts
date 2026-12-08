import "@testing-library/jest-dom/vitest";
import { beforeEach } from "vitest";
import { resetKeyHealth } from "@/lib/ai/keyHealth";

// Each test starts with every AI key and model healthy.
beforeEach(() => resetKeyHealth());
