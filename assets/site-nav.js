/* Phones: music store links open in the same tab, so the app launches without leaving a blank tab behind.
   Computers keep opening them in a new window. Runs on its own, before the menu code, and also catches
   links the menu adds later (checked again at tap time). */
(function () {
  var stores = ["open.spotify.com", "music.apple.com", "music.amazon.com", "music.youtube.com"];
  var redirects = ["/spotify/", "/apple/", "/amazon/", "/youtube-music/"];
  /* David's YouTube channel, and single videos, open on phones like the stores. */
  var channels = ["/channel/ucdqz1e9ur4phyneylnmjdg", "/@melodicsubtlety", "/@relaxinginstrumentalvideos"];

  function isChannel(url) {
    var host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (host !== "youtube.com") return false;
    var path = url.pathname.toLowerCase().replace(/_/g, "").replace(/\/+$/, "");
    for (var i = 0; i < channels.length; i++) {
      if (path === channels[i] || path.indexOf(channels[i] + "/") === 0) return true;
    }
    return false;
  }

  /* youtu.be, youtube.com/watch, and the privacy-enhanced embed host. */
  function isVideo(url) {
    var host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (host === "youtu.be") return /^\/[A-Za-z0-9_-]{11}$/.test(url.pathname);
    if (host !== "youtube.com" && host !== "youtube-nocookie.com") return false;
    var path = url.pathname.replace(/\/+$/, "");
    if (path.toLowerCase() === "/watch") return !!url.searchParams.get("v");
    return /^\/(?:embed|shorts|live)\/[A-Za-z0-9_-]{11}$/i.test(path);
  }

  function isPhone() {
    var ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
    if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true; /* iPadOS */
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function isMusicLink(a) {
    var raw = a.getAttribute("href");
    if (!raw) return false;
    var url;
    try { url = new URL(raw, location.href); } catch (err) { return false; }
    var host = url.hostname.toLowerCase();
    if (stores.indexOf(host) !== -1) return true;
    if (isChannel(url) || isVideo(url)) return true;
    if (url.origin !== location.origin) return false;
    var path = url.pathname.replace(/index\.html$/, "");
    if (path.charAt(path.length - 1) !== "/") path += "/";
    return redirects.indexOf(path) !== -1;
  }

  function sameTab(a) {
    if (a.getAttribute("target") === "_blank" && isMusicLink(a)) a.removeAttribute("target");
  }

  function sweep() {
    if (!isPhone()) return;
    var links = document.querySelectorAll("a[target=_blank]");
    for (var i = 0; i < links.length; i++) sameTab(links[i]);
  }

  /* Tap time, capture phase: runs before the browser follows the link and leaves other click handlers alone. */
  document.addEventListener("click", function (event) {
    if (!isPhone()) return;
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (a) sameTab(a);
  }, true);

  /* After the menu code below has built its links (and on sites where it re-adds new-window targets). */
  setTimeout(sweep, 0);
  window.addEventListener("load", sweep);

  /* YouTube channel taps: Meta Pixel "YouTubeTap" (where the pixel is installed) and GoatCounter event "youtube". */
  document.addEventListener("click", function (event) {
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    /* Channel URLs, and the song-page subscribe button (data-lp-event="youtube"). One tap, one count. */
    if (!isChannel(url) && a.getAttribute("data-lp-event") !== "youtube") return;
    try { if (typeof window.fbq === "function") window.fbq("trackCustom", "YouTubeTap"); } catch (err) {}
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({ path: "youtube", title: "youtube", event: true });
      }
    } catch (err) {}
  }, true);

  /* Listen on Spotify: Meta Lead (for ad optimization) plus custom SpotifyTap.
     Capture phase, and this listener never calls preventDefault, so the tap still
     opens Spotify or the app immediately. /spotify and /apple already send
     SpotifyTap from their own data-tap handler on an ordinary click; only Lead
     is added for that click so the custom event is not counted twice. */
  document.addEventListener("click", function (event) {
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var text = (a.textContent || "").replace(/\s+/g, " ").trim();
    /* "Listen on Spotify", data-tap="SpotifyTap", or data-lp-event="spotify" on the song page. */
    if (text !== "Listen on Spotify" && a.getAttribute("data-tap") !== "SpotifyTap" && a.getAttribute("data-lp-event") !== "spotify") return;
    if (typeof window.fbq !== "function") return;

    var ordinary = event.button === 0 &&
      !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey &&
      !event.defaultPrevented;
    var pageAlreadySendsSpotifyTap = a.getAttribute("data-tap") === "SpotifyTap" && ordinary && !!a.href;

    /* The current single's store URLs add song ids when listen-params.js is on the page.
       Other songs, including Tapestry and Luminescent Dreams, keep the original Lead and SpotifyTap. */
    var songParams = null;
    try {
      if (typeof window.lpListenParams === "function" && a.href) {
        songParams = window.lpListenParams({ href: a.href, pageUrl: location.href });
      }
    } catch (err) { songParams = null; }
    var leadParams = { content_name: "Spotify tap" };
    try {
      if (songParams && typeof window.lpLeadParams === "function") leadParams = window.lpLeadParams(songParams);
    } catch (err) { leadParams = { content_name: "Spotify tap" }; }

    try {
      window.fbq("track", "Lead", leadParams);
    } catch (err) {}
    if (pageAlreadySendsSpotifyTap) return;
    try {
      if (songParams) window.fbq("trackCustom", "SpotifyTap", songParams);
      else window.fbq("trackCustom", "SpotifyTap");
    } catch (err) {}
  }, true);

  /* Score PDFs keep the existing GoatCounter names via data-goatcounter-click,
     which count.js records (download-tapestry-of-whispers-score and
     download-tapestry-of-whispers-chords). data-lp-event="score" marks those
     links. If a score link is marked but has no data-goatcounter-click, count
     it here once so the tap is not counted twice. */
  document.addEventListener("click", function (event) {
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a || a.getAttribute("data-lp-event") !== "score") return;
    if (a.hasAttribute("data-goatcounter-click")) return;
    var path = a.getAttribute("data-score-event");
    if (!path) return;
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: path,
          title: a.getAttribute("data-score-title") || path,
          event: true
        });
      }
    } catch (err) {}
  }, true);

  /* Spotify, Apple Music, and Amazon Music outbound taps. Capture phase, never
     preventDefault, so the store still opens. One tap, one GoatCounter event.
     Names: spotify-misty-breeze, apple-album-lackadaisical-perfection, amazon-artist. */
  var storeHosts = {
    "open.spotify.com": "spotify",
    "music.apple.com": "apple",
    "music.amazon.com": "amazon"
  };

  function kebab(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function cleanText(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function isGenericStoreLabel(text) {
    return /^(spotify|apple music|amazon music|listen on spotify|listen on apple music|listen on amazon music|follow on spotify|follow on apple music|follow on amazon music)$/i.test(text);
  }

  function nameFromAria(label) {
    var text = cleanText(label);
    var match = text.match(/^listen to\s+(.+?)\s+on\s+(?:spotify|apple music|amazon music)$/i);
    return match ? match[1] : "";
  }

  function trackNameFromItem(anchor) {
    var item = anchor.closest ? anchor.closest("li") : null;
    if (!item) return "";
    var heading = item.querySelector("h3");
    if (heading) return cleanText(heading.textContent);
    var title = item.querySelector(".t");
    if (!title) return "";
    var clone = title.cloneNode(true);
    var drop = clone.querySelectorAll(".line, .listen");
    for (var i = 0; i < drop.length; i++) {
      if (drop[i].parentNode) drop[i].parentNode.removeChild(drop[i]);
    }
    return cleanText(clone.textContent);
  }

  function nearbyTitle(anchor) {
    var node = anchor.parentNode;
    while (node && node !== document) {
      if (node.nodeType === 1) {
        var tag = node.tagName;
        var scoped = tag === "LI" || tag === "SECTION" || tag === "ARTICLE" ||
          (node.classList && (node.classList.contains("single-copy") || node.classList.contains("single-card")));
        if (scoped) {
          var heading = node.querySelector("h1, h2, h3");
          if (heading) {
            var name = cleanText(heading.textContent);
            if (name) return name;
          }
        }
      }
      node = node.parentNode;
    }
    var pageHeading = document.querySelector("h1");
    return pageHeading ? cleanText(pageHeading.textContent) : "";
  }

  function storeKind(url, prefix) {
    var path = url.pathname.toLowerCase();
    if (prefix === "spotify") {
      if (path.indexOf("/artist/") !== -1) return "artist";
      if (path.indexOf("/album/") !== -1) return "album";
      return "track";
    }
    if (prefix === "apple") {
      if (path.indexOf("/artist/") !== -1) return "artist";
      if (path.indexOf("/album/") !== -1 && !url.searchParams.get("i")) return "album";
      return "track";
    }
    if (path.indexOf("/artists/") !== -1 || path.indexOf("/artist/") !== -1) return "artist";
    if (path.indexOf("/albums/") !== -1 || path.indexOf("/album/") !== -1) return "album";
    return "track";
  }

  function storeSlug(anchor, url, prefix) {
    var kind = storeKind(url, prefix);
    if (kind === "artist") return "artist";
    var name = trackNameFromItem(anchor);
    if (!name) name = nameFromAria(anchor.getAttribute("aria-label"));
    if (!name) {
      var linkText = cleanText(anchor.textContent);
      if (linkText && !isGenericStoreLabel(linkText)) name = linkText;
    }
    if (!name) name = nearbyTitle(anchor);
    var slug = kebab(name);
    if (!slug) slug = kind === "album" ? "album" : "track";
    if (kind === "album") return slug.indexOf("album-") === 0 ? slug : "album-" + slug;
    return slug;
  }

  function countStoreClick(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    if (event.type === "click" && event.button === 1) return;
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    var prefix = storeHosts[url.hostname.toLowerCase()];
    if (!prefix) return;
    var path = prefix + "-" + storeSlug(a, url, prefix);
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: path,
          title: path,
          referrer: window.location.pathname,
          event: true
        });
      }
    } catch (err) {}
  }

  document.addEventListener("click", countStoreClick, true);
  document.addEventListener("auxclick", countStoreClick, true);
})();

/* Site menu. Same destinations on every page: About, Scores, Subscribe, then the eight albums.
   Subscribe confirmation is not a destination. The only page-specific mark is "You're here" on this album. */
(function () {
  var pages = [
    { href: "/about/", label: "About" },
    { href: "/scores/", label: "Scores" },
    { href: "/subscribe/", label: "Subscribe" }
  ];

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  var button = document.createElement("button");
  button.type = "button";
  button.className = "nav-toggle";
  button.setAttribute("aria-label", "Open menu");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "site-menu");

  var img = document.createElement("img");
  img.src = "/assets/david-with-lp.jpg";
  img.srcset = "/assets/david-with-lp.jpg 1x, /assets/david-with-lp@2x.jpg 2x";
  img.width = 160;
  img.height = 160;
  img.alt = "";
  img.decoding = "async";
  button.appendChild(img);

  var list = document.createElement("ul");
  list.setAttribute("role", "list");
  pages.forEach(function (page) {
    var item = document.createElement("li");
    var link = document.createElement("a");
    link.href = page.href;
    link.textContent = page.label;
    if (page.aria) link.setAttribute("aria-label", page.aria);
    if (page.blank) {
      link.target = "_blank";
      link.rel = "noopener";
    }
    item.appendChild(link);
    list.appendChild(item);
  });

  /* Newest first. Domains are each repo's CNAME. This site is Lackadaisical Perfection. */
  var albums = [
    { title: "Lackadaisical Perfection", host: "lackadaisicalperfection.com", slug: "lackadaisical-perfection" },
    { title: "Piano Reveries and Phantasies", host: "pianoreveries.com", slug: "piano-reveries" },
    { title: "Smitten with the Muses", host: "smittenwiththemuses.com", slug: "smitten-with-the-muses" },
    { title: "Where In The World Is Diane", host: "whereintheworldisdiane.com", slug: "where-in-the-world-is-diane" },
    { title: "Clean Calm Piano", host: "cleancalmpiano.com", slug: "clean-calm-piano" },
    { title: "Tantalizing Proof", host: "tantalizingproof.com", slug: "tantalizing-proof" },
    { title: "Piano In Colors", host: "pianoincolors.com", slug: "piano-in-colors" },
    { title: "Melodic Subtlety", host: "melodicsubtlety.com", slug: "melodic-subtlety" }
  ];

  function isHomePage() {
    var path = (location.pathname || "/").replace(/index\.html$/i, "");
    return path === "/" || path === "";
  }

  function albumMatchesHost(album) {
    var host = (location.hostname || "").replace(/^www\./, "");
    if (host === album.host) return true;
    return (host === "localhost" || host === "127.0.0.1" || host === "") &&
      album.host === "lackadaisicalperfection.com";
  }

  /* "You're here" only on this album's homepage. On a subpage the same album is a link back to "/". */
  function albumIsHere(album) {
    return albumMatchesHost(album) && isHomePage();
  }

  var albumsSection = document.createElement("section");
  albumsSection.className = "albums";
  albumsSection.setAttribute("aria-label", "Albums");

  var albumsLabel = document.createElement("p");
  albumsLabel.className = "albums-label";
  albumsLabel.textContent = "Albums";
  albumsSection.appendChild(albumsLabel);

  var albumList = document.createElement("ul");
  albumList.className = "album-list";
  albums.forEach(function (album) {
    var item = document.createElement("li");
    var img = document.createElement("img");
    img.src = "/assets/albums/" + album.slug + ".jpg";
    img.srcset = "/assets/albums/" + album.slug + ".jpg 1x, /assets/albums/" + album.slug + "@2x.jpg 2x";
    img.width = 48;
    img.height = 48;
    img.alt = album.title + " album cover";
    img.decoding = "async";

    var copy = document.createElement("span");
    copy.className = "album-copy";
    var name = document.createElement("span");
    name.className = "album-title";
    name.textContent = album.title;
    copy.appendChild(name);

    if (albumIsHere(album)) {
      var here = document.createElement("div");
      here.className = "here";
      here.setAttribute("aria-current", "page");
      var note = document.createElement("span");
      note.className = "here-note";
      note.textContent = "You're here";
      copy.appendChild(note);
      here.appendChild(img);
      here.appendChild(copy);
      item.appendChild(here);
    } else {
      var link = document.createElement("a");
      if (albumMatchesHost(album)) {
        link.href = "/";
      } else {
        link.href = "https://" + album.host + "/";
        link.target = "_blank";
        link.rel = "noopener";
      }
      link.appendChild(img);
      link.appendChild(copy);
      item.appendChild(link);
    }
    albumList.appendChild(item);
  });
  albumsSection.appendChild(albumList);

  var menu = document.createElement("nav");
  menu.id = "site-menu";
  menu.className = "site-menu";
  menu.setAttribute("aria-label", "Pages");
  menu.hidden = true;
  menu.appendChild(list);
  menu.appendChild(albumsSection);

  document.body.appendChild(button);
  document.body.appendChild(menu);

  var generation = 0;
  var open = false;

  function setOpenState(next) {
    open = next;
    button.setAttribute("aria-expanded", next ? "true" : "false");
    button.setAttribute("aria-label", next ? "Close menu" : "Open menu");
  }

  function finishClose(gen) {
    if (gen !== generation || open) return;
    menu.hidden = true;
    if ("inert" in menu) menu.inert = true;
  }

  function openMenu() {
    generation += 1;
    menu.hidden = false;
    if ("inert" in menu) menu.inert = false;
    if (reducedMotion()) {
      menu.classList.add("is-open");
    } else {
      menu.classList.remove("is-open");
      void menu.offsetWidth;
      menu.classList.add("is-open");
    }
    setOpenState(true);
  }

  function closeMenu(restoreFocus) {
    var gen = generation += 1;
    setOpenState(false);
    menu.classList.remove("is-open");
    if ("inert" in menu) menu.inert = true;
    if (reducedMotion()) {
      finishClose(gen);
    } else {
      var timer = setTimeout(function () { finishClose(gen); }, 400);
      menu.addEventListener("transitionend", function onEnd(event) {
        if (event.target !== menu || event.propertyName !== "opacity") return;
        menu.removeEventListener("transitionend", onEnd);
        clearTimeout(timer);
        finishClose(gen);
      });
    }
    if (restoreFocus) button.focus();
  }

  button.addEventListener("click", function (event) {
    event.stopPropagation();
    if (open) closeMenu(false);
    else openMenu();
  });

  document.addEventListener("click", function (event) {
    if (!open) return;
    if (menu.contains(event.target)) return;
    closeMenu(false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    closeMenu(true);
  });
})();
