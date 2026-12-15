// Services in the icon pack that AWS has retired, closed to new customers, given an end date or
// renamed, as of November 2026: https://docs.aws.amazon.com/general/latest/gr/service-lifecycle.html
import type { CatalogEntry } from "../model/types";

export interface Lifecycle {
  status: "retired" | "closed" | "ending" | "renamed";
  when?: string; // month and year, such as "April 2025"
  now?: string; // the new name, for a renamed service
}

const retired = (when?: string): Lifecycle => ({ status: "retired", when });
const closed: Lifecycle = { status: "closed" };
const ending = (when: string): Lifecycle => ({ status: "ending", when });
const renamed = (now: string): Lifecycle => ({ status: "renamed", now });

const SERVICES: Record<string, Lifecycle> = {
  "svc-amazon-workdocs": retired("April 2025"),
  "svc-amazon-workdocs-sdk": retired("April 2025"),
  "svc-amazon-lookout-for-vision": retired("October 2025"),
  "svc-aws-elemental-mediastore": retired("November 2025"),
  "svc-aws-deepracer": retired("December 2025"),
  "svc-amazon-chime": retired("February 2026"),
  "svc-aws-simspace-weaver": retired("March 2026"),
  "svc-aws-iot-events": retired("May 2026"),
  "svc-aws-iq": retired("May 2026"),
  "svc-aws-panorama": retired("May 2026"),
  "svc-aws-app-mesh": retired("September 2026"),
  "svc-aws-proton": retired("October 2026"),
  "svc-amazon-lookout-for-equipment": retired("October 2026"),
  "svc-amazon-finspace": retired("October 2026"),
  "svc-amazon-pinpoint": retired("October 2026"),
  "svc-amazon-elastic-inference": retired(),
  "svc-apache-mxnet-on-aws": retired(),
  "svc-amazon-codewhisperer": renamed("Amazon Q Developer"),
  "svc-aws-chatbot": renamed("Amazon Q Developer in chat applications"),
  "svc-amazon-pinpoint-apis": renamed("AWS End User Messaging"),
  "svc-aws-cloud9": closed,
  "svc-amazon-cloudsearch": closed,
  "svc-amazon-forecast": closed,
  "svc-amazon-monitron": closed,
  "svc-aws-application-discovery-service": closed,
  "svc-amazon-codecatalyst": closed,
  "svc-amazon-fraud-detector": closed,
  "svc-aws-snowball": closed,
  "svc-aws-snowball-edge": closed,
  "svc-aws-thinkbox-deadline": closed,
  "svc-aws-mainframe-modernization": closed,
  "svc-aws-app-runner": closed,
  "svc-aws-audit-manager": closed,
  "svc-aws-iot-fleetwise": closed,
  "svc-amazon-kendra": closed,
  "svc-amazon-sagemaker-ground-truth": closed,
  "svc-amazon-augmented-ai-a2i": closed,
  "svc-amazon-sagemaker-studio-lab": closed,
  "svc-aws-infrastructure-composer": closed,
  "svc-aws-elemental-server": ending("December 2026"),
  "svc-aws-service-management-connector": ending("March 2027"),
  "svc-amazon-workmail": ending("March 2027"),
  "svc-aws-re-post-private": ending("June 2027"),
  "svc-amazon-cloud-directory": ending("July 2027"),
  "svc-amazon-managed-blockchain": ending("September 2027"),
  "svc-amazon-devops-guru": ending("September 2027"),
};

// Parts of services that are still running
const RESOURCES: Record<string, Lifecycle> = {
  "res-amazon-cloudwatch-evidently": retired("October 2025"),
  "res-aws-iot-device-management-fleet-hub": retired("October 2025"),
  "res-aws-datasync-discovery": retired("May 2025"),
  "res-amazon-cloudfront-streaming-distribution": retired("December 2020"),
  "res-aws-cloudtrail-cloudtrail-lake": closed,
  "res-amazon-simple-storage-service-s3-select": closed,
  "res-amazon-simple-storage-service-s3-object-lambda": closed,
  "res-amazon-simple-storage-service-s3-object-lambda-access-points": closed,
  "res-amazon-simple-storage-service-glacier-archive": closed,
  "res-amazon-simple-storage-service-glacier-vault": closed,
  "res-aws-systems-manager-incident-manager": closed,
  "res-aws-systems-manager-change-manager": closed,
  "res-aws-glue-aws-glue-for-ray": closed,
  "res-amazon-route-53-readiness-checks": closed,
  "res-aws-systems-manager-application-manager": closed,
  "res-aws-directory-service-simple-ad": closed,
  "res-amazon-sagemaker-ai-geospatial-ml": closed,
  "res-aws-storage-gateway-amazon-fsx-file-gateway": closed,
  "res-aws-snowball-snowball-import-export": closed,
  "res-amazon-ec2-aws-microservice-extractor-for-net": closed,
};

export const LIFECYCLE: Record<string, Lifecycle> = { ...SERVICES, ...RESOURCES };

// A resource icon goes with its service, so App Mesh's virtual node is retired with App Mesh
export function lifecycleOf(e: CatalogEntry | undefined, byName: Map<string, string>): Lifecycle | undefined {
  if (!e) return undefined;
  if (LIFECYCLE[e.key]) return LIFECYCLE[e.key];
  const parent = e.kind === "resource" && e.service ? byName.get(e.service) : undefined;
  return parent ? SERVICES[parent] : undefined;
}

// The short line under the name in the palette
export function lifecycleShort(l: Lifecycle): string {
  if (l.status === "retired") return l.when ? `Retired in ${l.when}` : "Retired";
  if (l.status === "closed") return "Closed to new customers";
  if (l.status === "ending") return `Ends in ${l.when}`;
  return `Now ${l.now}`;
}

// The sentence in a part's panel
export function lifecycleLong(l: Lifecycle): string {
  if (l.status === "retired") return l.when ? `AWS retired this service in ${l.when}.` : "AWS has retired this service.";
  if (l.status === "closed") return "AWS doesn't take new customers for this any more. Existing customers can keep using it.";
  if (l.status === "ending") return `AWS ends this service in ${l.when}.`;
  return `AWS renamed this service. It's now ${l.now}.`;
}
