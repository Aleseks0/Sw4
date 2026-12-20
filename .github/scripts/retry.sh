# Usage: source retry.sh; retry <command> [args...]
# Runs the command up to RETRY_ATTEMPTS times (default 3), waiting 30 s, then 60 s, ...
# between attempts. Returns the exit status of the last attempt.
retry() {
  local attempts="${RETRY_ATTEMPTS:-3}" delay="${RETRY_DELAY:-30}" n=1 status
  while true; do
    "$@" && return 0
    status=$?
    if [ "$n" -ge "$attempts" ]; then
      echo "::error::Příkaz selhal i po $n pokusech (kód $status): $*"
      return "$status"
    fi
    echo "::warning::Pokus $n z $attempts selhal (kód $status). Další za $((delay * n)) s."
    sleep $((delay * n))
    n=$((n + 1))
  done
}
