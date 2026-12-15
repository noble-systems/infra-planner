import type { AreaColor, AreaFill, AreaPreset, Doc, PageText } from "./types";

export const DEFAULT_PAGE: PageText = {
  eyebrow: "",
  intro:
    "Pick a request and press **Send request**. The blue dot shows what's moving at each step. " +
    "Hover over or tap any part of the map to see what it does here. " +
    "The **?** after a name explains what that kind of part is, for anyone new to AWS.",
  caption: "",
  footer: "Icons are the official AWS Architecture Icons.",
  legendSolid: "Request or data",
  legendDashed: "Lookup, attachment or control",
  legendDot: "What's moving",
  legendQ: "What a part is",
  sendLabel: "Send request",
  againLabel: "Send again",
  detailsTitle: "The request at this step",
  detailsNote: "Hostnames, addresses, IDs and sizes are examples.",
  partsTitle: "Every part, in plain words",
  partsIntro:
    "What each part on the map does. Select a name to find it on the map, or the **?** beside it for what that kind of part is.",
  backLabel: "How it's used here",
  docsLabel: "More in the AWS docs",
};

export interface AreaStyle {
  name: string;
  color: AreaColor;
  dashed: boolean;
  dash: string;
  fill: AreaFill;
  icon: string | null;
  basic: string | null;
}

// Group styles from AWS's architecture icon guidelines
export const AREA_PRESETS: Record<AreaPreset, AreaStyle> = {
  cloud: { name: "AWS Cloud", color: "cloud", dashed: false, dash: "", fill: "none", icon: "grp-aws-cloud-logo", basic: "area-cloud" },
  account: { name: "AWS account", color: "pink", dashed: false, dash: "", fill: "none", icon: "grp-aws-account", basic: "area-account" },
  region: { name: "Region", color: "teal", dashed: true, dash: "6 4", fill: "none", icon: "grp-region", basic: "area-region" },
  az: { name: "Availability Zone", color: "teal", dashed: true, dash: "4 3", fill: "none", icon: null, basic: "area-az" },
  vpc: { name: "VPC", color: "purple", dashed: false, dash: "", fill: "none", icon: "grp-virtual-private-cloud-vpc", basic: "area-vpc" },
  public: { name: "Public subnet", color: "green", dashed: false, dash: "", fill: "green", icon: "grp-public-subnet", basic: "area-public" },
  private: { name: "Private subnet", color: "teal", dashed: false, dash: "", fill: "teal", icon: "grp-private-subnet", basic: "area-private" },
  security: { name: "Security group", color: "red", dashed: false, dash: "", fill: "none", icon: null, basic: "area-security" },
  autoscaling: { name: "Auto Scaling group", color: "orange", dashed: true, dash: "5 3", fill: "none", icon: "grp-auto-scaling-group", basic: "area-autoscaling" },
  datacenter: { name: "Corporate data center", color: "grey", dashed: false, dash: "", fill: "none", icon: "grp-corporate-data-center", basic: "area-datacenter" },
  generic: { name: "Group", color: "grey", dashed: true, dash: "4 3", fill: "none", icon: null, basic: null },
};

export const AREA_ORDER: AreaPreset[] = [
  "cloud", "account", "region", "az", "vpc", "public", "private", "security", "autoscaling", "datacenter", "generic",
];

export const AREA_COLORS: { key: AreaColor; name: string }[] = [
  { key: "cloud", name: "Dark grey" },
  { key: "grey", name: "Grey" },
  { key: "teal", name: "Teal" },
  { key: "purple", name: "Purple" },
  { key: "green", name: "Green" },
  { key: "orange", name: "Orange" },
  { key: "red", name: "Red" },
  { key: "pink", name: "Pink" },
];

export function newDoc(id: string, title = "Untitled walkthrough"): Doc {
  const now = Date.now();
  return {
    format: "infra-planner",
    version: 1,
    id,
    title,
    created: now,
    updated: now,
    page: { ...DEFAULT_PAGE },
    areas: [],
    nodes: [],
    links: [],
    cards: {},
    groups: [],
    basics: {},
    flows: [],
  };
}
