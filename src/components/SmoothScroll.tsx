"use client";

import { useEffect } from "react";
import { enableSmoothScroll } from "@/lib/scroll";

export function SmoothScroll() {
  useEffect(() => enableSmoothScroll(), []);
  return null;
}
