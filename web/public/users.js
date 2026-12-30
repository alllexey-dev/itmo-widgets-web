// The number of people on the first screen of the landing: `GET /api/app/stats` of this site answers
// anyone with one total. The line is hidden in the HTML and shows only with a number, so without the
// server, or without scripts, the page simply has no line. Sends nothing, stores nothing.
(function () {
  var line = document.getElementById('user-count');
  if (!line || !window.fetch) return;
  fetch('/api/app/stats', { credentials: 'omit' })
    .then(function (response) {
      return response.ok ? response.json() : null;
    })
    .then(function (body) {
      var users = body && body.data && body.data.users;
      if (typeof users !== 'number' || users < 1) return;
      line.querySelector('b').textContent = users.toLocaleString(document.documentElement.lang);
      line.hidden = false;
    })
    .catch(function () {});
})();
