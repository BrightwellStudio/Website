// Fixed public response. The private invite fragment is handled only by the iOS app.
const body = `{
  "applinks": {
    "details": [
      {
        "appIDs": [
          "9ZYJ76Z58Q.studio.brightwell.lifenook"
        ],
        "components": [
          {
            "/": "/lifenook/invite"
          }
        ]
      }
    ]
  }
}`;
const headers = {
  "Content-Type": "application/json",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "public, max-age=300, no-transform",
};

export function onRequest({ request }) {
  if (new URL(request.url).pathname !== "/.well-known/apple-app-site-association") {
    return new Response(null, { status: 404 });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  return new Response(request.method === "HEAD" ? null : body, { headers });
}
