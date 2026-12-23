// Pregunta algo a la página que enseña la ventana de Windows: node packaging/ventana.mjs "<javascript>"
const pages = await (await fetch("http://127.0.0.1:9333/json")).json(), page = pages.find(p => p.type === "page" && p.url.startsWith("http://127.0.0.1:8765/"));
if (!page) throw new Error("No hay ventana: " + JSON.stringify(pages.map(p => p.url)));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
ws.onmessage = e => { const r = JSON.parse(e.data).result; if (r.exceptionDetails) { console.error(JSON.stringify(r.exceptionDetails)); process.exit(1); } console.log(JSON.stringify(r.result.value ?? null)); process.exit(0); };
ws.send(JSON.stringify({id: 1, method: "Runtime.evaluate", params: {expression: process.argv[2], awaitPromise: true, returnByValue: true, userGesture: true}}));
