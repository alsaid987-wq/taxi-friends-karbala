import { importX509, jwtVerify } from "jose";
import { RtcTokenBuilder, RtcRole } from "agora-token";

let cachedFirebaseCerts = null;
let cachedFirebaseCertsUntil = 0;

const FIREBASE_CERT_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

function corsHeaders() {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "Authorization, Content-Type",
    "access-control-max-age": "86400",
  };
}

async function getFirebaseCertificate(kid) {
  const now = Date.now();

  if (!cachedFirebaseCerts || now >= cachedFirebaseCertsUntil) {
    const response = await fetch(FIREBASE_CERT_URL);
    if (!response.ok) throw new Error("Unable to load Firebase signing certificates");

    cachedFirebaseCerts = await response.json();
    const cacheControl = response.headers.get("cache-control") || "";
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
    cachedFirebaseCertsUntil = now + Math.max(60, maxAgeSeconds) * 1000;
  }

  const certificate = cachedFirebaseCerts[kid];
  if (!certificate) {
    cachedFirebaseCerts = null;
    cachedFirebaseCertsUntil = 0;
    throw new Error("Firebase signing key not found");
  }

  return importX509(certificate, "RS256");
}

async function verifyFirebaseUser(request, projectId) {
  const authorization = request.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("Missing Firebase ID token");

  const token = match[1];
  const headerPart = token.split(".")[0];
  if (!headerPart) throw new Error("Invalid Firebase ID token");

  const header = JSON.parse(atob(headerPart.replace(/-/g, "+").replace(/_/g, "/")));
  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new Error("Invalid Firebase token header");
  }

  const key = await getFirebaseCertificate(header.kid);
  const verified = await jwtVerify(token, key, {
    algorithms: ["RS256"],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
    clockTolerance: 5,
  });

  const uid = verified.payload.sub;
  if (typeof uid !== "string" || !uid || uid.length > 128) {
    throw new Error("Invalid Firebase user");
  }
  if (typeof verified.payload.auth_time !== "number" ||
      verified.payload.auth_time > Math.floor(Date.now() / 1000) + 5) {
    throw new Error("Invalid Firebase authentication time");
  }

  return { uid, idToken: token };
}

async function loadRideForUser(rideId, idToken, uid, projectId) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(rideId)) {
    throw new Error("Invalid ride ID");
  }

  const url =
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/rides/${encodeURIComponent(rideId)}`;

  const response = await fetch(url, {
    headers: { authorization: `Bearer ${idToken}` },
  });

  if (!response.ok) {
    throw new Error("Ride not found or access denied");
  }

  const document = await response.json();
  const fields = document.fields || {};
  const status = fields.status && fields.status.stringValue;
  const passengerId = fields.passengerId && fields.passengerId.stringValue;
  const driverId = fields.driverId && fields.driverId.stringValue;

  if (status !== "accepted" || (passengerId !== uid && driverId !== uid)) {
    throw new Error("Only the passenger or assigned driver can join this call");
  }
}

async function numericAgoraUid(firebaseUid) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(firebaseUid)
  );
  const view = new DataView(digest);
  return (view.getUint32(0, false) % 4294967294) + 1;
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders();

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "taxi-friends-token" }, 200, cors);
    }

    if (request.method !== "POST" || url.pathname !== "/token") {
      return json({ error: "Not found" }, 404, cors);
    }

    try {
      if (!env.AGORA_APP_ID || !env.AGORA_APP_CERTIFICATE || !env.FIREBASE_PROJECT_ID) {
        return json({ error: "Token service is not configured" }, 503, cors);
      }

      const { uid, idToken } = await verifyFirebaseUser(request, env.FIREBASE_PROJECT_ID);
      const body = await request.json();
      const rideId = typeof body.rideId === "string" ? body.rideId.trim() : "";

      await loadRideForUser(rideId, idToken, uid, env.FIREBASE_PROJECT_ID);

      const channelName = `ride_${rideId}`;
      const agoraUid = await numericAgoraUid(uid);
      const expireAt = Math.floor(Date.now() / 1000) + 3600;

      const rtcToken = RtcTokenBuilder.buildTokenWithUid(
        env.AGORA_APP_ID,
        env.AGORA_APP_CERTIFICATE,
        channelName,
        agoraUid,
        RtcRole.PUBLISHER,
        expireAt,
        expireAt
      );

      if (!rtcToken) {
        return json({ error: "Unable to generate Agora token" }, 500, cors);
      }

      return json({
        appId: env.AGORA_APP_ID,
        channelName,
        uid: agoraUid,
        token: rtcToken,
        expiresAt: expireAt,
      }, 200, cors);
    } catch (error) {
      const message = error && error.message ? error.message : "Request failed";
      const status = /Firebase ID token|Firebase user|signing key|authentication time|token header/i.test(message)
        ? 401
        : /ride|passenger|driver|access denied/i.test(message)
          ? 403
          : 400;
      return json({ error: message }, status, cors);
    }
  },
};
