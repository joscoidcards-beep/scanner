import { timingSafeEqual } from "node:crypto";

export function createHandler(env, request = fetch) {
  const {
    SCANNER_PASSCODE: pass,
    SUPABASE_URL: url,
    SUPABASE_SECRET_KEY: key,
  } = env;
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    const reply = (status, result) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
    };
    if (req.method !== "POST") return reply(405, { error: "POST required." });
    if (
      !pass ||
      pass.length < 1 ||
      !/^https:\/\/[\w-]+\.supabase\.co\/?$/.test(url) ||
      !key?.startsWith("sb_secret_")
    )
      return reply(503, {
        error: "Scanner settings are incomplete. Contact the event owner.",
      });
    const provided = Buffer.from(req.headers["x-staff-passcode"] || "");
    const expected = Buffer.from(pass);
    if (
      provided.length !== expected.length ||
      !timingSafeEqual(provided, expected)
    )
      return reply(401, { error: "Incorrect staff passcode." });
    const input = req.body;
    const login = input?.action === "unlock";
    const code =
      typeof input?.code === "string" ? input.code.trim().toUpperCase() : "";
    if (!login && (input?.action !== "scan" || !/^[A-Z0-9]{6}$/.test(code)))
      return reply(400, { error: "Enter the six-character ticket code." });
    const endpoint = new URL("/rest/v1/registrations", url);
    endpoint.searchParams.set("select", "name,checked_in,checkin_time");
    const headers = {
      apikey: key,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    };
    async function query(method = "GET") {
      const response = await request(endpoint.href, {
        method,
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(9000),
        body:
          method === "PATCH"
            ? JSON.stringify({ checked_in: true, checkin_time: "now" })
            : undefined,
      });
      if (!response.ok) throw Error("Database request failed");
      const data = await response.json();
      if (!Array.isArray(data)) throw Error("Unexpected response");
      return data[0];
    }
    try {
      if (login) {
        endpoint.searchParams.set("limit", "0");
        await query();
        return reply(200, { status: "ready" });
      }
      // The unique code and checked_in filter are evaluated in the same UPDATE.
      // PostgreSQL converts 'now' to the transaction timestamp.
      endpoint.searchParams.set("checkin_code", "eq." + code);
      endpoint.searchParams.set("checked_in", "eq.false");
      let guest = await query("PATCH");
      const first = !!guest;
      if (!guest) {
        endpoint.searchParams.delete("checked_in");
        guest = await query();
        if (!guest) return reply(200, { status: "invalid" });
      }
      if (!guest.checked_in || (first && !guest.checkin_time))
        throw Error("Unconfirmed");
      return reply(200, {
        status: first ? "admitted" : "duplicate",
        name: guest.name,
        time: guest.checkin_time,
      });
    } catch {
      return reply(503, {
        error: login
          ? "Cannot reach registrations. Check the connection and server settings."
          : "Check-in unconfirmed. Check your connection and scan the same ticket again.",
      });
    }
  };
}
export default createHandler(process.env);
