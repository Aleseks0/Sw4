# Usage: source retry.sh; retry <command> [args...]
# Runs the command up to RETRY_ATTEMPTS times (default 3), waiting 30 s, then 60 s, ...
# between attempts, but ONLY when its output shows a network problem (HTTP 429/5xx,
# timeouts, resets, DNS). Any other failure, such as a compile or lint error, ends at
# once with the command's own exit status. The output is shown as it is produced.
RETRY_NETWORK_PATTERN='Received status code (408|429|5[0-9][0-9])|Too Many Requests|Could not (GET|HEAD|PUT|POST) |Connection (reset|refused|timed out)|Read timed out|connect timed out|SocketTimeoutException|SocketException|UnknownHostException|Temporary failure in name resolution|Network is unreachable|Remote host terminated|SSLHandshakeException|Premature end of (Content-Length|chunk)|Failed to download|Unexpected end of (file|stream)'

retry() {
  local attempts="${RETRY_ATTEMPTS:-3}" delay="${RETRY_DELAY:-30}" n=1 status log
  log="$(mktemp)"
  while true; do
    "$@" 2>&1 | tee "$log"
    status="${PIPESTATUS[0]}"
    if [ "$status" -eq 0 ]; then rm -f "$log"; return 0; fi
    if ! grep -Eqi "$RETRY_NETWORK_PATTERN" "$log"; then
      echo "::error::Příkaz selhal (kód $status) a nejde o síťovou chybu, neopakuje se: $*"
      rm -f "$log"
      return "$status"
    fi
    if [ "$n" -ge "$attempts" ]; then
      echo "::error::Síťová chyba trvá i po $n pokusech (kód $status): $*"
      rm -f "$log"
      return "$status"
    fi
    echo "::warning::Pokus $n z $attempts selhal na síťové chybě (kód $status). Další za $((delay * n)) s."
    sleep $((delay * n))
    n=$((n + 1))
  done
}
