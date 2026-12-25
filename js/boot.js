// Paint the last theme straight away so opening the app never flashes white.
try { var b = JSON.parse(localStorage.getItem('tuck-boot')); if (b) { document.documentElement.style.background = b.bg; document.documentElement.style.color = b.ink; } } catch (e) { }
