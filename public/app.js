// Product and AI SIG single-page app (ES module entry point).
import { PLAYLIST_ID } from "./js/config.js";
import { renderRecordings, mobileMenu, avatarFallback } from "./js/render.js";

document.getElementById("year").textContent = String(new Date().getFullYear());
mobileMenu(document);
avatarFallback(document);
renderRecordings(document, window.fetch.bind(window), PLAYLIST_ID);
