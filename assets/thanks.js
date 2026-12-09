// Thank-you page: asks Ripple's license server for the key that belongs to the
// Stripe Checkout Session in this page's address, then shows it with a Copy button.
(function () {
  var main = document.getElementById('main');
  var status = document.getElementById('key-status');
  var box = document.getElementById('key-box');
  var keyText = document.getElementById('key');
  var copy = document.getElementById('copy');
  var session = new URLSearchParams(location.search).get('session_id');
  var claimURL = main.getAttribute('data-claim');

  function say(text) { status.textContent = text; status.hidden = false; }

  if (!session) { say("This page needs the link from your purchase. Check your Stripe receipt, or email us and we'll send your key."); return; }

  fetch(claimURL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: session })
  }).then(function (response) {
    return response.json().catch(function () { return {}; }).then(function (body) {
      if (response.ok && body.key) {
        keyText.textContent = body.key;
        status.hidden = true;
        box.hidden = false;
      } else {
        say(body.error || "We couldn't get your key right now. Refresh this page in a minute.");
      }
    });
  }).catch(function () {
    say("We couldn't reach the license server. Check your connection and refresh this page.");
  });

  copy.addEventListener('click', function () {
    navigator.clipboard.writeText(keyText.textContent).then(function () {
      copy.textContent = 'Copied';
      setTimeout(function () { copy.textContent = 'Copy key'; }, 2000);
    });
  });
})();
