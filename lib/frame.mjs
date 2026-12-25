// Designs come from strangers, so the site never opens one as a page of its own. It runs in a frame that can use scripts
// and little else: no storage, no popups, no forms, no access to the page around it, and nothing is loaded or sent.
// The one gap is video calls (WebRTC), which can also carry data and which browsers don't let a page switch off. The
// frame removes the way in, but a determined design can find it again, so nobody should type anything private into one.

export const SANDBOX = 'allow-scripts';
const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'";

const NO_CALLS = '<script>delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; document.currentScript.remove()</script>';

/** The design with its own lock in front, so the lock applies before any of its code runs. The base keeps "#" links inside the frame. */
export const lockedPage = html => `<!DOCTYPE html><base href="about:srcdoc"><meta http-equiv="Content-Security-Policy" content="${POLICY}">${NO_CALLS}${html}`;

/** Starts a design in a frame that is already on the page. Many designs measure themselves while they load, so this waits until the frame has its size. */
export function startDesign(frame, html) {
  requestAnimationFrame(() => requestAnimationFrame(() => { if (frame.isConnected) frame.srcdoc = lockedPage(html); }));
}
