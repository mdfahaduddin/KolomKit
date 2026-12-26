#!/bin/bash
# Runs the device test on a simulator: ios.sh <device> <log file>
# On slow machines, Flutter's tool sometimes misses the port of an app that has started, and then waits forever
# before any test runs. Only that is tried again. A test that fails, or gets stuck itself, fails at once.
device=$1
log=$2
limit=${LIMIT:-900}
for attempt in 1 2 3; do
  perl -e 'alarm shift; exec @ARGV' "$limit" flutter test integration_test -d "$device" -v > "$log" 2>&1 && exit 0
  tail -n 5 "$log" | grep -q 'Waiting for VM Service port' || exit 1
  echo "::notice title=iOS test::Attempt $attempt did not find the app's port"
  xcrun simctl terminate "$device" com.kolomkit.kolomkitExample || true
done
exit 1
