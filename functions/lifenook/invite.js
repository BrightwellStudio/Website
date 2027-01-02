// Fixed public response. The private invite fragment is handled only by the iOS app.
const body = `<!doctype html><html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer">
<title>Open your LifeNook invitation</title><style>
*{box-sizing:border-box}body{margin:0;color:#15333d;background:#f8f8f3;font:17px/1.5 system-ui,sans-serif}
main{margin:0 auto;padding:clamp(25px,7vw,70px) 22px;max-width:540px}
b{color:#10585b}header{font-size:27px;letter-spacing:-.5px;font-weight:700;padding-bottom:18px;border-bottom:1px solid #b2c5bf}em{font:italic 24px Georgia;color:#115958}
h1{margin:28px 0 14px;font-size:clamp(27px,6vw,32px);line-height:1.17;letter-spacing:-.65px}
li{padding:7px 0}ol{padding-left:23px}aside{font-size:15px;padding:18px;border-radius:15px;background:#e0efea}footer{margin-top:36px;color:#3b5b5b;font-size:14px}
@media(prefers-color-scheme:dark){body{background:#0f222c;color:#f7faf6}em,b{color:#9be5d1}aside{background:#18353d}footer{color:#c1d3d1}}
</style></head><body><main><header><em>Your</em> LifeNook</header><h1>Open on your iPhone</h1>
<p>Sign in only in the LifeNook app.</p>
<ol>
<li>Open TestFlight and install the latest <b>Your&nbsp;LifeNook</b> beta.</li>
<li>On that iPhone, go back to your invitation email and tap the link again.</li>
</ol>
<aside>Still seeing this page? Ask the person who invited you for help. Don’t forward your invite or share your password.</aside>
<footer>Brightwell Studio &middot; Private beta</footer></main></body></html>`;
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": "default-src 'none'; style-src 'sha256-x/ISDoP1Pure3d9oD5TzWxuIF7t1BHpWOSkQ/uZ2ahA='; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store, no-transform",
};

export function onRequest({ request }) {
  if (new URL(request.url).pathname !== "/lifenook/invite") {
    return new Response(null, { status: 404 });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  return new Response(request.method === "HEAD" ? null : body, { headers });
}
