// Builds the starter example: a small web app behind CloudFront and a load balancer.
// Usage: npx tsx scripts/make-starter.ts samples/starter.json
import fs from "node:fs";
import type { Area, Card, Doc, Link, MapNode, Note, Side, Step } from "../src/model/types";
import { DEFAULT_PAGE } from "../src/model/defaults";
import { anchorPoint, estimate } from "../src/render/geometry";
import { autoBends } from "../src/render/route";
import { buildScene } from "../src/render/svg";

const [outPath] = process.argv.slice(2);
const areas: Area[] = [];
const nodes: MapNode[] = [];
const links: Link[] = [];

const area = (id: string, preset: Area["preset"], x: number, y: number, w: number, h: number, label: string, extra: Partial<Area> = {}) =>
  areas.push({ id, preset, x, y, w, h, label: [label], ...extra });
const node = (id: string, icon: string, x: number, y: number, label: string[], extra: Partial<MapNode> = {}) =>
  nodes.push({ id, icon, x, y, label, ...extra });

area("cloud", "cloud", 200, 40, 1110, 800, "AWS Cloud");
area("region", "region", 400, 100, 890, 720, "US East (N. Virginia) us-east-1");
area("vpc", "vpc", 620, 160, 650, 640, "VPC");
area("aza", "az", 645, 200, 290, 580, "Availability Zone A", { card: "az" });
area("azb", "az", 955, 200, 290, 580, "Availability Zone B", { card: "az" });
area("puba", "public", 655, 235, 270, 185, "Public subnet", { card: "pub" });
area("pubb", "public", 965, 235, 270, 185, "Public subnet", { card: "pub" });
area("priva", "private", 655, 435, 270, 330, "Private subnet", { card: "priv" });
area("privb", "private", 965, 435, 270, 330, "Private subnet", { card: "priv" });

node("users", "gen-users", 90, 330, ["Visitors", "(web browser)"]);
node("r53", "svc-amazon-route-53", 300, 150, ["Route 53"]);
node("cf", "svc-amazon-cloudfront", 300, 330, ["Amazon", "CloudFront"]);
node("bucket", "res-amazon-simple-storage-service-bucket", 500, 560, ["S3 bucket", "(images, scripts)"]);
node("igw", "res-amazon-vpc-internet-gateway", 620, 330, ["Internet", "gateway"], { labelAt: "left", labelDy: -30 });
node("alb", "res-elastic-load-balancing-application-load-balancer", 945, 330, ["Application Load Balancer"], {
  labelDx: 155,
  box: { w: 540, h: 130, color: "purple", items: [{ x: 115, caption: "node in AZ A" }, { x: 425, caption: "node in AZ B" }] },
});
node("appa", "res-amazon-ec2-instance", 790, 520, ["App server"], { card: "app" });
node("appb", "res-amazon-ec2-instance", 1100, 520, ["App server"], { card: "app" });
node("dbp", "svc-amazon-rds", 790, 690, ["Database", "primary"]);
node("dbs", "svc-amazon-rds", 1100, 690, ["Database", "standby"]);

const scene = buildScene({ areas, nodes, links: [], cards: {}, basics: {}, flows: [], groups: [], page: DEFAULT_PAGE } as unknown as Doc, estimate);
let noteN = 0;
function link(id: string, from: string, fs: Side, fat: number, to: string, ts: Side, tat: number, extra: Partial<Link> = {}, notes: [string, number, number, Note["anchor"]?][] = []) {
  const S = anchorPoint(scene.geoms.get(from)!, fs, fat), T = anchorPoint(scene.geoms.get(to)!, ts, tat);
  links.push({
    id, from: { id: from, side: fs, at: fat }, to: { id: to, side: ts, at: tat },
    points: autoBends(S, fs, T, ts), arrow: "end",
    notes: notes.map(([text, x, y, anchor]) => ({ id: "t" + noteN++, text, x, y, anchor: anchor || "middle" })),
    ...extra,
  });
}

link("dns", "users", "t", 0, "r53", "l", 0, { dashed: true, arrow: "both" }, [["DNS lookup", 150, 141]]);
link("web", "users", "r", 0, "cf", "l", 0, {}, [["HTTPS", 195, 321]]);
link("static", "cf", "b", 0, "bucket", "l", 0, {}, [["images and scripts", 310, 590, "start"]]);
link("origin", "cf", "r", 0, "igw", "l", 0, {}, [["page requests", 460, 321]]);
link("in", "igw", "r", 0, "alb", "l", 0);
link("toa", "alb", "b", -155, "appa", "t", 0);
link("tob", "alb", "b", 155, "appb", "t", 0);
link("sqla", "appa", "b", 0, "dbp", "t", 0, {}, [["SQL", 800, 632, "start"]]);
link("sqlb", "appb", "b", 0, "dbp", "t", 30);
link("repl", "dbp", "r", 0, "dbs", "l", 0, {}, [["copies every change", 945, 681]]);
link("after", "appa", "r", 18, "dbs", "t", -20, { hidden: true }, [["after failover", 1004, 588, "middle"]]);

const cards: Record<string, Card> = {
  users: { name: "Visitors", kind: "Outside AWS", what: "People opening the site in a web browser.", basic: null },
  r53: { name: "Amazon Route 53", kind: "DNS", what: "Holds the site's DNS records, so `www.example.com` leads to CloudFront." },
  cf: { name: "Amazon CloudFront", kind: "Content delivery", what: "Serves the site from locations close to each visitor, and keeps copies of files that don't change often, so most requests for them never reach the S3 bucket." },
  bucket: { name: "S3 bucket", kind: "Object storage", what: "Holds the site's images, scripts and style sheets. It isn't open to the public. Its bucket policy lets CloudFront read it, so visitors get the files through CloudFront." },
  igw: { name: "Internet gateway", kind: "Network edge", what: "Connects the VPC to the internet. Requests for the app come in through it." },
  alb: { name: "Application Load Balancer", kind: "Front door", what: "Spreads requests across the app servers in both zones, and normally skips any server that fails its health check." },
  app: { name: "App server", kind: "EC2 instance", what: "Runs the site's code. There's one in each zone, so the site keeps running if one zone has a problem." },
  dbp: { name: "Database, primary", kind: "Amazon RDS", what: "The database the app reads from and writes to." },
  dbs: { name: "Database, standby", kind: "Amazon RDS", what: "A copy of the primary in the other zone. It can't answer queries until it takes over from a failed primary." },
  az: { name: "Availability Zone", kind: "Zone", what: "The app has a server and a copy of the database in each of two zones." },
  pub: { name: "Public subnet", kind: "Subnet", what: "Holds the load balancer's nodes, the only part of the app inside the VPC that the internet can reach." },
  priv: { name: "Private subnet", kind: "Subnet", what: "Holds the app servers and the database. Nothing on the internet can connect to them directly." },
};

let stepN = 0;
const step = (s: Omit<Step, "id">): Step => ({ id: "s" + stepN++, ...s });

const flows: Doc["flows"] = [
  {
    id: "home", name: "Load the home page", summary: "A visitor opens the site. The page comes from an app server, then its images and scripts come from CloudFront.",
    steps: [
      step({ title: "Find the site's address", on: ["users", "r53"], links: ["dns"], moves: [{ kind: "pulse", route: ["users", "r53"] }],
        text: "The visitor types `www.example.com`. The browser asks DNS for its address, and Route 53 answers with CloudFront's." }),
      step({ title: "The page request goes to the app", on: ["users", "cf", "igw", "alb"], links: ["web", "origin", "in"], moves: [{ kind: "move", route: ["users", "cf", "igw", "alb"] }],
        text: "The browser asks CloudFront for the page. Each visitor gets a different page, so CloudFront is set up to pass page requests on instead of keeping copies. The request enters the VPC through the internet gateway and reaches the load balancer." }),
      step({ title: "A server builds the page", on: ["alb", "appa"], links: ["toa"], moves: [{ kind: "move", route: ["alb", "appa"] }],
        text: "The load balancer picks a healthy app server, here the one in zone A, and forwards the request to it." }),
      step({ title: "The server asks the database", on: ["appa", "dbp", "dbs"], links: ["sqla", "repl"], moves: [{ kind: "pulse", route: ["appa", "dbp"] }],
        text: "The server reads what the page needs from the primary database. Any change it writes is copied to the standby in zone B as well.",
        details: { rows: [["Where", "Inside the VPC, in a private subnet"], ["Carried as", "SQL over the database's own protocol"]], code: "SELECT title, body FROM pages\n WHERE slug = 'home';" } }),
      step({ title: "The page goes back", on: ["appa", "alb", "igw", "cf", "users"], links: ["toa", "in", "origin", "web"], moves: [{ kind: "move", route: ["appa", "alb", "igw", "cf", "users"] }],
        text: "The page goes back the way the request came. The browser reads it and finds the images and scripts it needs." }),
      step({ title: "Static files come from the edge", on: ["users", "cf", "bucket"], links: ["web", "static"],
        moves: [{ kind: "move", route: ["users", "cf"] }, { kind: "pulse", route: ["cf", "bucket"] }],
        text: "The browser asks CloudFront for the page's images and scripts. CloudFront answers from its own copy, and only asks the S3 bucket when it doesn't have one or its copy has expired.",
        details: { rows: [["Where", "Between the browser and CloudFront"], ["Carried as", "HTTPS"]] } }),
    ],
  },
  {
    id: "failover", name: "The database fails over", summary: "The primary database fails, and the standby in the other zone takes its place.",
    steps: [
      step({ title: "Normal running", on: ["dbp", "dbs"], links: ["repl"], moves: [], at: "dbp",
        text: "The primary in zone A answers the app's queries, and the standby in zone B keeps a copy of every change." }),
      step({ title: "The primary fails", on: ["dbp"], links: [], moves: [], at: "dbp", down: ["dbp"],
        text: "The machine the primary runs on in zone A fails, and the primary stops answering. Queries from the app servers fail for now." }),
      step({ title: "RDS promotes the standby", on: ["dbs"], links: [], moves: [], at: "dbs", down: ["dbp"], relabel: { dbs: ["Database", "new primary"] },
        text: "RDS makes the standby the new primary and points the database's address at it. AWS says this usually takes one to two minutes." }),
      step({ title: "The servers reconnect", on: ["appa", "dbs"], links: ["after"], moves: [{ kind: "pulse", route: ["appa", "dbs"] }], down: ["dbp"],
        relabel: { dbs: ["Database", "new primary"] }, showHidden: true,
        text: "The app servers connect to the same address as before and reach the new primary. Requests that were in flight during the switch fail and have to be tried again." }),
    ],
  },
];

const doc: Doc = {
  format: "infra-planner", version: 1, id: "starter", title: "Follow a request through a web app on AWS",
  created: Date.now(), updated: Date.now(),
  page: {
    ...DEFAULT_PAGE,
    eyebrow: "Example walkthrough",
    caption: "An example layout. The site's address, its files, its servers and its database each sit where AWS diagrams usually put them.",
  },
  areas, nodes, links, cards, groups: [], basics: {}, flows,
};

fs.writeFileSync(outPath, JSON.stringify(doc, null, 1) + "\n");
console.log(`wrote ${outPath}`);
