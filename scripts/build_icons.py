"""Builds the icon library from AWS's Architecture Icons pack.

Usage: python -I scripts/build_icons.py <path to the pack's zip> <output folder>

Writes icons.json (key -> SVG text) and catalog.json (the palette entries).
Get the pack from https://aws.amazon.com/architecture/icons/
"""
import json
import os
import re
import sys
import zipfile

SRC, OUT = sys.argv[1], sys.argv[2]

# Folder names in the pack, and how the palette shows them
CATEGORIES = {
    "Analytics": "Analytics",
    "Application-Integration": "Application integration",
    "Artificial-Intelligence": "AI and machine learning",
    "Blockchain": "Blockchain",
    "Business-Applications": "Business applications",
    "Cloud-Financial-Management": "Cloud financial management",
    "Compute": "Compute",
    "Containers": "Containers",
    "Customer-Enablement": "Customer enablement",
    "Databases": "Databases",
    "Developer-Tools": "Developer tools",
    "End-User-Computing": "End user computing",
    "Front-End-Web-Mobile": "Front-end web and mobile",
    "Games": "Games",
    "General-Icons": "General",
    "Internet-of-Things": "Internet of Things",
    "IoT": "Internet of Things",
    "Management-Governance": "Management and governance",
    "Management-Tools": "Management and governance",
    "Media-Services": "Media services",
    "Migration-Modernization": "Migration and modernization",
    "Migration-Transfer": "Migration and modernization",
    "Networking-Content-Delivery": "Networking and content delivery",
    "Quantum-Technologies": "Quantum technologies",
    "Robotics": "Robotics",
    "Satellite": "Satellite",
    "Security-Identity": "Security, identity and compliance",
    "Security-Identity-Compliance": "Security, identity and compliance",
    "Storage": "Storage",
}

# Hyphens that belong in a name. Every other hyphen in a file name is a space.
KEEP_HYPHENS = ["Well-Architected", "Re-Post", "Non-Relational", "Multi-AZ", "End-User", "X-Ray",
                "Single-Sign-On", "Point-to-Point", "Self-Managed", "On-Premises", "Pre-Built",
                "In-Memory", "Multi-Region", "Full-Text", "Cross-Region", "Real-Time", "Built-In",
                "Site-to-Site"]


def clean(stem):
    s = stem
    keep = {}
    for i, word in enumerate(KEEP_HYPHENS):
        if word in s:
            tag = f"@@{i}@@"
            keep[tag] = word
            s = s.replace(word, tag)
    s = s.replace("-", " ").replace("_", " ")
    for tag, word in keep.items():
        s = s.replace(tag, word)
    s = s.replace("rePost", "re:Post")
    return re.sub(r"\s+", " ", s).strip()


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def minify(svg):
    svg = re.sub(r"<\?xml[^>]*\?>", "", svg)
    svg = re.sub(r"<!--.*?-->", "", svg, flags=re.S)
    svg = re.sub(r"<title>.*?</title>", "", svg, flags=re.S)
    svg = re.sub(r">\s+<", "><", svg)
    return svg.strip()


z = zipfile.ZipFile(SRC)
names = [n for n in z.namelist() if not n.startswith("__MACOSX") and n.endswith(".svg")]

icons, catalog = {}, []


def add_icon(key, path):
    icons[key] = minify(z.read(path).decode("utf-8"))


for n in sorted(names):
    parts = n.split("/")
    top, fname = parts[0], parts[-1]
    stem = fname[:-4]

    if top.startswith("Architecture-Service-Icons") and len(parts) == 4 and parts[2] == "48":
        cat = parts[1].replace("Arch_", "", 1)
        base = stem.replace("Arch_", "", 1)
        # A few services come as a light and a dark pair, such as AWS-Marketplace_Light_48
        if "_Dark" in base:
            continue
        name = clean(re.sub(r"_Light$", "", re.sub(r"_48$", "", base)))
        key = "svc-" + slug(name)
        # Some services are in two categories. Keep the first.
        if key in icons:
            continue
        add_icon(key, n)
        entry = {"key": key, "name": name, "kind": "service", "category": CATEGORIES.get(cat, clean(cat))}
        dark = n.replace("_Light", "_Dark")
        if dark != n and dark in names:
            add_icon(key + "-dark", dark)
            entry["dark"] = key + "-dark"
        catalog.append(entry)

    elif top.startswith("Resource-Icons"):
        cat = parts[1].replace("Res_", "", 1)
        base = stem.replace("Res_", "", 1)
        if cat == "General-Icons":
            if "_Dark" in base:
                continue
            name = clean(re.sub(r"_48(_Light)?$", "", base))
            key = "gen-" + slug(name)
            add_icon(key, n)
            entry = {"key": key, "name": name, "kind": "general", "category": "General"}
            dark = n.replace("Res_48_Light", "Res_48_Dark").replace("_Light.svg", "_Dark.svg")
            if dark in names:
                add_icon(key + "-dark", dark)
                entry["dark"] = key + "-dark"
            catalog.append(entry)
        else:
            core = re.sub(r"_48(_Light)?$", "", base)
            service, _, resource = core.partition("_")
            name = clean(resource) if resource else clean(service)
            key = "res-" + slug(core)
            add_icon(key, n)
            entry = {"key": key, "name": name, "kind": "resource", "category": CATEGORIES.get(cat, clean(cat))}
            if resource:
                entry["service"] = clean(service)
            catalog.append(entry)

    elif top.startswith("Architecture-Group-Icons"):
        if "_Dark" in stem:
            continue
        name = clean(re.sub(r"_32$", "", stem))
        key = "grp-" + slug(name)
        add_icon(key, n)
        entry = {"key": key, "name": name, "kind": "group", "category": "Groups"}
        dark = n.replace("_32.svg", "_32_Dark.svg")
        if dark in names:
            add_icon(key + "-dark", dark)
            entry["dark"] = key + "-dark"
        catalog.append(entry)

os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, "icons.json"), "w", encoding="utf-8") as f:
    json.dump(icons, f, separators=(",", ":"))
with open(os.path.join(OUT, "catalog.json"), "w", encoding="utf-8") as f:
    json.dump(catalog, f, indent=1)

kinds = {}
for c in catalog:
    kinds[c["kind"]] = kinds.get(c["kind"], 0) + 1
print("icons", len(icons), "entries", len(catalog), kinds, "bytes", sum(len(v) for v in icons.values()))
