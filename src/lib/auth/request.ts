import { headers } from "next/headers";

export async function requestIp(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return headerList.get("x-real-ip")?.trim() || "unknown";
}

export async function requestUserAgent(): Promise<string> {
  const headerList = await headers();
  return headerList.get("user-agent") ?? "";
}
