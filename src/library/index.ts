import type { AreaPreset, Basic, CatalogEntry } from "../model/types";
import { AREA_ORDER, AREA_PRESETS } from "../model/defaults";
import { lifecycleOf, type Lifecycle } from "./lifecycle";
import catalogJson from "./generated/catalog.json";
import basicsJson from "./generated/basics.json";

export { lifecycleLong, lifecycleShort, type Lifecycle } from "./lifecycle";

export const catalog = catalogJson as CatalogEntry[];
export const LIBRARY_BASICS = basicsJson as Record<string, Basic>;

const byKey = new Map(catalog.map(e => [e.key, e]));
export const entry = (key: string): CatalogEntry | undefined => byKey.get(key);

const serviceByName = new Map(catalog.filter(e => e.kind === "service").map(e => [e.name, e.key]));
// Whether AWS has retired, closed or renamed the service an icon stands for
export const lifecycle = (key: string): Lifecycle | undefined => lifecycleOf(byKey.get(key), serviceByName);
export const darkOf = (key: string): string | undefined => byKey.get(key)?.dark;

// Icons whose explainer is another entry's, such as an EC2 instance using EC2's
const EXPLAINER_ALIAS: Record<string, string> = {
  "res-amazon-ec2-instance": "svc-amazon-ec2",
  "res-amazon-ec2-instance-with-cloudwatch": "svc-amazon-ec2",
  "res-aws-lambda-lambda-function": "svc-aws-lambda",
  "res-amazon-elastic-container-service-task": "svc-amazon-elastic-container-service",
  "res-amazon-elastic-container-service-container-1": "svc-amazon-elastic-container-service",
  "res-amazon-elastic-container-service-container-2": "svc-amazon-elastic-container-service",
  "res-amazon-elastic-container-service-container-3": "svc-amazon-elastic-container-service",
  "res-amazon-elastic-container-service-service": "svc-amazon-elastic-container-service",
  "res-amazon-elastic-container-registry-image": "svc-amazon-elastic-container-registry",
  "res-amazon-elastic-container-registry-registry": "svc-amazon-elastic-container-registry",
  "res-amazon-simple-storage-service-bucket": "svc-amazon-simple-storage-service",
  "res-amazon-simple-storage-service-bucket-with-objects": "svc-amazon-simple-storage-service",
  "res-amazon-dynamodb-table": "svc-amazon-dynamodb",
  "res-amazon-simple-queue-service-queue": "svc-amazon-simple-queue-service",
  "res-amazon-simple-notification-service-topic": "svc-amazon-simple-notification-service",
  "res-amazon-aurora-instance": "svc-amazon-aurora",
  "res-amazon-aurora-mysql-instance": "svc-amazon-aurora",
  "res-amazon-aurora-postgresql-instance": "svc-amazon-aurora",
  "res-amazon-aurora-amazon-rds-instance": "svc-amazon-rds",
  "res-amazon-cloudfront-download-distribution": "svc-amazon-cloudfront",
  "res-amazon-cloudfront-streaming-distribution": "svc-amazon-cloudfront",
  "svc-amazon-virtual-private-cloud": "area-vpc",
  "grp-virtual-private-cloud-vpc": "area-vpc",
  "grp-public-subnet": "area-public",
  "grp-private-subnet": "area-private",
  "grp-region": "area-region",
  "grp-aws-account": "area-account",
  "grp-aws-cloud": "area-cloud",
  "grp-aws-cloud-logo": "area-cloud",
  "grp-auto-scaling-group": "area-autoscaling",
  "grp-corporate-data-center": "area-datacenter",
};

// The explainer key that goes with an icon, or the icon key itself when it has its own
export function explainerKey(iconKey: string): string {
  if (LIBRARY_BASICS[iconKey]) return iconKey;
  return EXPLAINER_ALIAS[iconKey] || iconKey;
}

// Short names people type when they search
const ALIASES: Record<string, string> = {
  "svc-amazon-ec2": "ec2 server vm virtual machine instance",
  "res-amazon-ec2-instance": "ec2 server vm instance",
  "svc-aws-lambda": "lambda function serverless",
  "res-aws-lambda-lambda-function": "lambda function serverless",
  "svc-amazon-elastic-container-service": "ecs containers docker",
  "res-amazon-elastic-container-service-task": "ecs task container docker",
  "svc-amazon-elastic-container-registry": "ecr docker registry images",
  "svc-amazon-elastic-kubernetes-service": "eks kubernetes k8s",
  "svc-aws-fargate": "fargate serverless containers",
  "svc-amazon-simple-storage-service": "s3 bucket storage files objects",
  "res-amazon-simple-storage-service-bucket": "s3 bucket",
  "svc-amazon-rds": "rds database postgres postgresql mysql mariadb sql",
  "svc-amazon-aurora": "aurora database postgres mysql sql",
  "svc-amazon-dynamodb": "dynamo dynamodb nosql database table",
  "svc-amazon-elasticache": "elasticache redis valkey memcached cache",
  "svc-amazon-virtual-private-cloud": "vpc network",
  "svc-amazon-quick": "quicksight quick sight dashboards bi",
  "svc-amazon-q": "q developer codewhisperer assistant",
  "svc-amazon-connect": "connect customer contact center call center",
  "svc-amazon-elastic-block-store": "ebs volume disk",
  "svc-amazon-simple-queue-service": "sqs queue messages",
  "svc-amazon-simple-notification-service": "sns topic notifications push",
  "svc-amazon-simple-email-service": "ses email mail smtp",
  "svc-amazon-route-53": "route53 dns domain",
  "svc-amazon-cloudfront": "cloudfront cdn cache edge",
  "svc-amazon-api-gateway": "api gateway rest http websocket",
  "res-elastic-load-balancing-application-load-balancer": "alb load balancer elb",
  "res-elastic-load-balancing-network-load-balancer": "nlb load balancer elb",
  "svc-elastic-load-balancing": "elb load balancer alb nlb",
  "res-amazon-vpc-nat-gateway": "nat gateway",
  "res-amazon-vpc-internet-gateway": "igw internet gateway",
  "res-amazon-vpc-endpoints": "vpc endpoint privatelink gateway endpoint interface",
  "svc-aws-waf": "waf firewall web acl",
  "svc-aws-certificate-manager": "acm tls ssl certificate https",
  "svc-aws-identity-and-access-management": "iam roles permissions policies",
  "svc-aws-key-management-service": "kms keys encryption",
  "svc-aws-secrets-manager": "secrets passwords",
  "res-aws-systems-manager-parameter-store": "parameter store ssm config settings",
  "svc-amazon-cloudwatch": "cloudwatch logs metrics alarms monitoring",
  "svc-aws-cloudtrail": "cloudtrail audit log",
  "svc-amazon-cognito": "cognito auth login sign in users",
  "svc-amazon-managed-streaming-for-apache-kafka": "msk kafka streaming",
  "svc-amazon-opensearch-service": "opensearch elasticsearch search",
  "svc-amazon-kinesis-data-streams": "kinesis streams",
  "svc-aws-step-functions": "step functions workflow state machine",
  "svc-amazon-eventbridge": "eventbridge events bus cron schedule",
  "svc-aws-cloudformation": "cloudformation iac infrastructure as code",
  "svc-aws-cloud-development-kit": "cdk iac infrastructure as code",
  "svc-aws-codepipeline": "ci cd pipeline deploy",
  "svc-aws-codebuild": "ci build",
  "gen-mobile-client": "phone iphone android app mobile",
  "gen-client": "browser desktop laptop computer client",
  "gen-users": "people customers members users",
  "gen-user": "person customer member user",
  "gen-generic-application": "app application github actions ci external service",
  "gen-email": "email mail inbox",
  "gen-internet": "internet web",
  "gen-server": "server on premises",
  "gen-database": "database db",
};

interface SearchHit {
  entry: CatalogEntry;
  score: number;
}

// Lower case, split at anything that isn't a letter or a digit
export const wordsOf = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const termsOf = (s: string) => " " + wordsOf(s).join(" ");
// Each word typed has to start a word, so "nat" finds NAT gateway and not "alternate"
const matches = (terms: string, words: string[]) => words.every(w => terms.includes(" " + w));
// The same rule for any name, such as the ones on a map
export const startsWords = (text: string, words: string[]) => matches(termsOf(text), words);

const terms = new Map(catalog.map(e => [e.key, termsOf(`${e.name} ${e.service || ""} ${e.category} ${ALIASES[e.key] || ""}`)]));

const AREA_ALIASES: Partial<Record<AreaPreset, string>> = {
  az: "az", vpc: "virtual private cloud network", security: "sg firewall", autoscaling: "asg", datacenter: "on premises office", generic: "box",
};

// Areas aren't in the catalog's search, but people type "vpc" or "subnet" looking for them
export function searchAreas(query: string): AreaPreset[] {
  const words = wordsOf(query);
  if (!words.length) return [];
  return AREA_ORDER.filter(p => matches(termsOf(`${AREA_PRESETS[p].name} ${AREA_ALIASES[p] || ""}`), words));
}

const KIND_RANK: Record<CatalogEntry["kind"], number> = { service: 0, resource: 1, general: 2, group: 3 };

export function search(query: string, limit = 80): CatalogEntry[] {
  const words = wordsOf(query);
  if (!words.length) return [];
  const q = words.join(" ");
  const hits: SearchHit[] = [];
  for (const e of catalog) {
    if (e.kind === "group") continue;
    if (!matches(terms.get(e.key)!, words)) continue;
    const name = e.name.toLowerCase();
    const alias = (ALIASES[e.key] || "").split(" ");
    let score = 10;
    if (name === q) score = 0;
    // The first alias word is the short name, such as "ec2" for Amazon EC2 and its instance
    else if (alias[0] === q) score = 0.5;
    else if (alias.includes(q)) score = 1;
    else if (name.startsWith(q) || name.replace(/^(amazon|aws) /, "").startsWith(q)) score = 2;
    else if (new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(name)) score = 5;
    // Services before their resources when they score the same, and anything AWS has
    // retired or closed after everything that's still current
    const life = lifecycle(e.key)?.status;
    hits.push({ entry: e, score: score + KIND_RANK[e.kind] / 10 + (life && life !== "ending" ? 20 : 0) });
  }
  hits.sort((a, b) => a.score - b.score || a.entry.name.localeCompare(b.entry.name));
  return hits.slice(0, limit).map(h => h.entry);
}

// The handful most walkthroughs start with, shown before anyone searches
export const COMMON = [
  "gen-mobile-client", "gen-client", "gen-users", "gen-generic-application",
  "svc-amazon-route-53", "svc-amazon-cloudfront", "svc-aws-waf", "res-elastic-load-balancing-application-load-balancer",
  "svc-amazon-api-gateway", "res-amazon-vpc-internet-gateway", "res-amazon-vpc-nat-gateway", "res-amazon-vpc-endpoints",
  "svc-amazon-ec2", "svc-aws-lambda", "svc-amazon-elastic-container-service", "res-amazon-elastic-container-service-task",
  "svc-amazon-elastic-container-registry", "svc-amazon-rds", "svc-amazon-aurora", "svc-amazon-dynamodb", "svc-amazon-elasticache",
  "svc-amazon-simple-storage-service", "svc-amazon-simple-queue-service", "svc-amazon-simple-notification-service",
  "svc-amazon-eventbridge", "svc-amazon-cognito", "svc-aws-certificate-manager", "svc-aws-secrets-manager",
  "svc-aws-key-management-service", "svc-aws-identity-and-access-management", "svc-amazon-cloudwatch", "svc-aws-cloudtrail",
].filter(k => byKey.has(k));

export const CATEGORIES = [...new Set(catalog.filter(e => e.kind !== "group").map(e => e.category))].sort((a, b) =>
  a === "General" ? -1 : b === "General" ? 1 : a.localeCompare(b),
);
